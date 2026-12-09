// HTTP handlers. Each endpoint runs through `withAuth` (auth.go): Host pin,
// origin allowlist and, except for /health and /pair, the bearer token.

package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

type server struct {
	HTTP   *http.Server
	cfg    *config
	logger *log.Logger
	pair   *pairStore
	jobs   *jobRegistry
	pool   *rPool
	// gpu runs PLS bootstraps on accelerators (accel.go); nil in tests without one.
	gpu *accelPool
	// connect approves one-click connections (connect.go).
	connect *connectGate
	// limiter caps the request rate (a parallel bootstrap sends one call
	// per chunk, so the burst is generous); the R pool caps concurrency.
	limiter *callLimiter
	// exampleLimiter caps example-data downloads (exampledata.go): an example takes two files.
	exampleLimiter *callLimiter
	// batchMaxBytes is the /batch body cap (batchMaxBodyBytes; lowered by tests).
	batchMaxBytes int64
	// restart shuts the helper down and starts the binary at path (set by main; nil in tests).
	restart func(path string)
}

const callRateBurst = 200
const callRatePerMin = 1200

// callMaxBodyBytes caps a /call request: the data set travels with it.
const callMaxBodyBytes = 256 << 20

func newServer(cfg *config, logger *log.Logger, pool *rPool) *server {
	s := &server{cfg: cfg, logger: logger, pair: newPairStore(), jobs: newJobRegistry(), pool: pool, connect: &connectGate{},
		limiter: newCallLimiter(callRateBurst, callRatePerMin), exampleLimiter: newCallLimiter(30, 60),
		batchMaxBytes: batchMaxBodyBytes}
	mux := http.NewServeMux()
	mux.HandleFunc("/health", withAuth(cfg, false, s.handleHealth))
	mux.HandleFunc("/pair", withAuth(cfg, false, s.handlePair))
	mux.HandleFunc("/connect", withAuth(cfg, false, s.handleConnect))
	mux.HandleFunc("/version", withAuth(cfg, true, s.handleVersion))
	mux.HandleFunc("/update", withAuth(cfg, true, s.handleUpdate))
	mux.HandleFunc("/packages", withAuth(cfg, true, s.handlePackages))
	mux.HandleFunc("/call", withAuth(cfg, true, s.handleCall))
	mux.HandleFunc("/batch", withAuth(cfg, true, s.handleBatch))
	mux.HandleFunc("/cancel/", withAuth(cfg, true, s.handleCancel))
	mux.HandleFunc("/gpu/bootstrap", withAuth(cfg, true, s.handleGPUBootstrap))
	mux.HandleFunc(examplePrefix, withAuth(cfg, true, s.handleExampleData))
	// Bind to 127.0.0.1 ONLY (see main.go: the listener is created there).
	s.HTTP = &http.Server{
		Addr:              net.JoinHostPort("127.0.0.1", strconv.Itoa(cfg.listenPort())),
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       5 * time.Minute, // large data sets
		WriteTimeout:      0,               // calculations can run for hours (simulations)
		IdleTimeout:       60 * time.Second,
	}
	go func() { // pairing-window poller (the `pair` subcommand writes a lock file)
		t := time.NewTicker(time.Second)
		defer t.Stop()
		for range t.C {
			s.pair.loadFromFile()
		}
	}()
	return s
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}

// /health — unauthenticated liveness probe; deliberately says nothing else.
func (s *server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	_, _ = io.WriteString(w, `{"ok":true}`)
}

// /pair — unauthenticated POST {"code":"NNNNNN"}: with the code of an open
// pairing window, rotates the bearer token and returns it (so a previously
// paired browser stops working).
func (s *server) handlePair(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 256)
	var body struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Code == "" {
		http.Error(w, `code required (POST body {"code":"NNNNNN"})`, http.StatusBadRequest)
		return
	}
	if !s.pair.consume(body.Code) {
		http.Error(w, "no pairing window open, or wrong code", http.StatusForbidden)
		return
	}
	token, err := s.rotateToken()
	if err != nil {
		s.logger.Printf("save config after pair: %v", err)
		http.Error(w, "failed to persist new token", http.StatusInternalServerError)
		return
	}
	writeJSON(w, map[string]string{"token": token})
}

// rotateToken replaces the bearer token (in memory and in the config file,
// keeping edits made on disk meanwhile) and returns the new one.
func (s *server) rotateToken() (string, error) {
	token := generateToken()
	err := s.cfg.update(func(f *configFile) {
		f.BearerToken = token
	})
	if err != nil {
		return "", err
	}
	return token, nil
}

// /connect — unauthenticated POST from a trusted origin: asks the person at
// this computer (native dialog) and, when allowed, rotates the bearer token
// and returns it. Blocks while the dialog is open.
func (s *server) handleConnect(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	switch err := s.connect.request(r.Header.Get("Origin")); {
	case errors.Is(err, errNoApprover):
		http.Error(w, err.Error(), http.StatusConflict)
		return
	case errors.Is(err, errWaiting):
		http.Error(w, err.Error(), http.StatusTooManyRequests)
		return
	case err != nil:
		http.Error(w, err.Error(), http.StatusForbidden)
		return
	}
	token, err := s.rotateToken()
	if err != nil {
		s.logger.Printf("save config after connect: %v", err)
		http.Error(w, "failed to persist new token", http.StatusInternalServerError)
		return
	}
	writeJSON(w, map[string]string{"token": token})
}

// /version — the helper's build, R, worker count and the hash of its R
// bridge (the browser uses the helper only when it matches its own).
func (s *server) handleVersion(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	rv, workers, err := s.pool.status()
	resp := map[string]any{
		"helper_version": helperVersion, "helper_build_sha": helperBuildSHA,
		"bridge": bridgeHash(), "r": rv, "workers": workers,
	}
	if err != nil {
		resp["r_error"] = err.Error()
	}
	if s.gpu != nil {
		resp["gpu"] = s.gpu.status()
	}
	writeJSON(w, resp)
}

// /update — GET: is a newer release available (updateInfo)? POST: install it
// (verified, update.go), answer, then restart into it. The paired page can
// start an update, but only of this helper to the latest release of its own
// repository: nothing in the request chooses what is installed.
func (s *server) handleUpdate(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		info, _, err := checkUpdate(r.Context())
		if err != nil {
			writeJSON(w, map[string]any{"current": helperVersion, "available": false, "error": err.Error()})
			return
		}
		writeJSON(w, info)
	case http.MethodPost:
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
		defer cancel()
		info, path, err := performUpdate(ctx)
		if err != nil {
			w.WriteHeader(http.StatusBadGateway)
			writeJSON(w, map[string]any{"current": helperVersion, "error": err.Error()})
			return
		}
		if !info.Available {
			w.WriteHeader(http.StatusConflict)
			writeJSON(w, info)
			return
		}
		s.logger.Printf("updated from %s to %s; restarting", info.Current, info.Latest)
		writeJSON(w, map[string]any{"updated": true, "from": info.Current, "to": info.Latest})
		if f, ok := w.(http.Flusher); ok {
			f.Flush()
		}
		if s.restart != nil {
			go func() { time.Sleep(300 * time.Millisecond); s.restart(path) }()
		}
	default:
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}

// /packages — POST {"packages":[...]}: installed versions (null if missing).
func (s *server) handlePackages(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var body struct {
		Packages []string `json:"packages"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "bad request body", http.StatusBadRequest)
		return
	}
	req := &callRequest{ID: "packages-" + strconv.FormatInt(time.Now().UnixNano(), 36), Fn: "ps_helper_packages", Req: "{}", Packages: body.Packages}
	if len(req.Packages) > 64 {
		http.Error(w, "too many packages", http.StatusBadRequest)
		return
	}
	for _, p := range req.Packages {
		if !packagePattern.MatchString(p) {
			http.Error(w, "invalid package name", http.StatusBadRequest)
			return
		}
	}
	rep, err := s.pool.call(r.Context(), req)
	if err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}
	writeJSON(w, map[string]any{"versions": rep.Versions})
}

// /call — POST callRequest: runs one bridge function in R and returns its
// reply. Blocks until R answers; POST /cancel/<id> stops it.
func (s *server) handleCall(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if wait, ok := s.limiter.allow(); !ok {
		secs := int((wait + time.Second - 1) / time.Second)
		if secs < 1 {
			secs = 1
		}
		w.Header().Set("Retry-After", strconv.Itoa(secs))
		http.Error(w, "rate limit exceeded", http.StatusTooManyRequests)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, callMaxBodyBytes)
	var req callRequest
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		http.Error(w, "bad request body", http.StatusBadRequest)
		return
	}
	// ps_helper_packages is internal (/packages).
	if err := req.validate(); err != nil || strings.HasPrefix(req.Fn, "ps_helper") {
		msg := "invalid request"
		if err != nil {
			msg = err.Error()
		}
		http.Error(w, msg, http.StatusBadRequest)
		return
	}
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	job, ok := s.jobs.register(req.ID, cancel)
	if !ok {
		http.Error(w, "duplicate id", http.StatusConflict)
		return
	}
	defer s.jobs.deregister(req.ID, job)
	rep, err := s.pool.call(ctx, &req)
	switch {
	case errors.Is(err, errCancelled):
		writeJSON(w, callReply{ID: req.ID, OK: false, Kind: "cancelled", Message: "Cancelled."})
	case errors.Is(err, errBusy):
		w.Header().Set("Retry-After", "5")
		http.Error(w, err.Error(), http.StatusTooManyRequests)
	case err != nil:
		writeJSON(w, callReply{ID: req.ID, OK: false, Kind: "helper_error", Message: err.Error()})
	default:
		writeJSON(w, rep)
	}
}

// maxBatchCalls bounds one /batch request (a 20,000-sample bootstrap is 200 chunks).
const maxBatchCalls = 4096

// batchMaxBodyBytes caps a /batch request, which is read into memory whole
// (the JSON decoder buffers the value, and the decoded strings are a second
// copy: up to about twice this while it is parsed). It was 1 GiB: two
// concurrent batches of a paired page could take gigabytes. It is now the
// cap on a single /call, so one batch never needs more memory than one call
// may. Every call carries the data set, so a long bootstrap (chunks of 100
// samples, src/rengine/compute.ts CHUNK_SAMPLES; up to 1,000 calls) of a
// large data set is far bigger than this: the app splits such runs into
// batches of at most 200 MiB sent one after another (src/rengine/helper.ts
// HELPER_BATCH_MAX_BYTES). A larger body is refused with 413.
const batchMaxBodyBytes = callMaxBodyBytes

// /batch — POST {"calls": [callRequest, ...]}: runs the calls on the R pool
// (as many at once as there are workers) and streams one reply per line
// (NDJSON) as each finishes. One HTTP request for many calls: browsers open
// at most six connections to a host, which would leave workers idle.
// POST /cancel/<id> stops a single call; closing the request stops all.
func (s *server) handleBatch(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if wait, ok := s.limiter.allow(); !ok {
		w.Header().Set("Retry-After", strconv.Itoa(max(1, int((wait+time.Second-1)/time.Second))))
		http.Error(w, "rate limit exceeded", http.StatusTooManyRequests)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, s.batchMaxBytes)
	var body struct {
		Calls []callRequest `json:"calls"`
	}
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	err := dec.Decode(&body)
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		http.Error(w, "batch too large", http.StatusRequestEntityTooLarge)
		return
	}
	if err != nil || len(body.Calls) == 0 || len(body.Calls) > maxBatchCalls {
		http.Error(w, "bad request body", http.StatusBadRequest)
		return
	}
	seen := map[string]bool{}
	for i := range body.Calls {
		c := &body.Calls[i]
		if err := c.validate(); err != nil || strings.HasPrefix(c.Fn, "ps_helper") || seen[c.ID] {
			http.Error(w, "invalid call in the batch", http.StatusBadRequest)
			return
		}
		seen[c.ID] = true
	}
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}
	cancels := make([]context.CancelFunc, len(body.Calls))
	ctxs := make([]context.Context, len(body.Calls))
	jobs := make([]*job, len(body.Calls))
	for i := range body.Calls {
		ctxs[i], cancels[i] = context.WithCancel(r.Context())
		var ok bool
		if jobs[i], ok = s.jobs.register(body.Calls[i].ID, cancels[i]); !ok {
			for j := 0; j <= i; j++ {
				cancels[j]()
				if j < i {
					s.jobs.deregister(body.Calls[j].ID, jobs[j])
				}
			}
			http.Error(w, "duplicate id", http.StatusConflict)
			return
		}
	}
	w.Header().Set("Content-Type", "application/x-ndjson")
	w.Header().Set("Cache-Control", "no-cache")
	w.WriteHeader(http.StatusOK)
	flusher.Flush()
	var mu sync.Mutex
	var wg sync.WaitGroup
	slots := make(chan struct{}, max(1, s.pool.size)) // at most one waiting call per worker
	enc := json.NewEncoder(w)
	for i := range body.Calls {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			defer s.jobs.deregister(body.Calls[i].ID, jobs[i])
			defer cancels[i]()
			c := &body.Calls[i]
			var rep *callReply
			select {
			case slots <- struct{}{}:
				var err error
				rep, err = s.pool.call(ctxs[i], c)
				<-slots
				if err != nil {
					rep = errorReply(c.ID, err)
				}
			case <-ctxs[i].Done():
				rep = errorReply(c.ID, errCancelled)
			}
			mu.Lock()
			_ = enc.Encode(rep)
			flusher.Flush()
			mu.Unlock()
		}(i)
	}
	wg.Wait()
}

// errorReply turns a pool error into the reply the browser understands.
func errorReply(id string, err error) *callReply {
	switch {
	case errors.Is(err, errCancelled):
		return &callReply{ID: id, Kind: "cancelled", Message: "Cancelled."}
	default:
		return &callReply{ID: id, Kind: "helper_error", Message: err.Error()}
	}
}

// /cancel/<id> — stops a running (or waiting) calculation.
func (s *server) handleCancel(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	id := strings.TrimPrefix(r.URL.Path, "/cancel/")
	if !idPattern.MatchString(id) || !s.jobs.cancel(id) {
		http.Error(w, "no such calculation", http.StatusNotFound)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// jobRegistry — call id → the running call (its cancel func).
type jobRegistry struct {
	mu   sync.Mutex
	jobs map[string]*job
}

// job is one registered call. Its address identifies the registration: /cancel frees the id at once, so a new
// call may register the same id while the cancelled one unwinds, and that one's deregister must leave it alone.
type job struct {
	cancel context.CancelFunc
}

func newJobRegistry() *jobRegistry { return &jobRegistry{jobs: map[string]*job{}} }

// register lists a call under id; false if a call with that id runs. The job returned is what deregister takes.
func (j *jobRegistry) register(id string, c context.CancelFunc) (*job, bool) {
	j.mu.Lock()
	defer j.mu.Unlock()
	if _, dup := j.jobs[id]; dup {
		return nil, false
	}
	jb := &job{cancel: c}
	j.jobs[id] = jb
	return jb, true
}

// deregister removes the call's own registration (not a later call's that reuses the id).
func (j *jobRegistry) deregister(id string, jb *job) {
	j.mu.Lock()
	defer j.mu.Unlock()
	if j.jobs[id] == jb {
		delete(j.jobs, id)
	}
}

func (j *jobRegistry) cancel(id string) bool {
	j.mu.Lock()
	defer j.mu.Unlock()
	jb, ok := j.jobs[id]
	if ok {
		jb.cancel()
		delete(j.jobs, id)
	}
	return ok
}

// callLimiter: a token bucket capping the request rate.
type callLimiter struct {
	mu         sync.Mutex
	tokens     float64
	burst      float64
	ratePerMin float64
	refilledAt time.Time
}

func newCallLimiter(burst, ratePerMin int) *callLimiter {
	return &callLimiter{tokens: float64(burst), burst: float64(burst), ratePerMin: float64(ratePerMin), refilledAt: time.Now()}
}

// allow takes a token if one is available; otherwise it says how long to wait.
func (c *callLimiter) allow() (time.Duration, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := time.Now()
	c.tokens += now.Sub(c.refilledAt).Seconds() * c.ratePerMin / 60.0
	if c.tokens > c.burst {
		c.tokens = c.burst
	}
	c.refilledAt = now
	if c.tokens >= 1 {
		c.tokens--
		return 0, true
	}
	return time.Duration((1.0 - c.tokens) * 60.0 / c.ratePerMin * float64(time.Second)), false
}
