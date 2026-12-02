// The class enumeration Monte Carlo in R (R/mixmc.R): runs through the bridge, gives the same replications whatever
// the chunking, and (desktop R) its EM fits reach the maximum of the mixture model card's engine (R/mixture.R, checked
// against Mplus's outputs), its Imhof probabilities are CompQuadForm's, and its exported script repeats the run.
// Run with npm run test:webr.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildMixture } from '../analyses/mixtureSyntax';
import { CLASS_ENUM_DEFAULTS, summariseClassEnum, type ClassEnumDesign } from '../engine/classEnum';
import { classEnumRequest, classEnumScriptR, runClassEnum } from './classEnum';
import { mixtureRequest } from './mixture';
import { helperLibrary } from './nativeR';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const design: ClassEnumDesign = {
  ...CLASS_ENUM_DEFAULTS,
  scale: 'binary',
  shares: [0.6, 0.4],
  items: [
    [0.9, 0.1],
    [0.9, 0.2],
    [0.8, 0.1],
    [0.1, 0.9],
    [0.2, 0.9],
    [0.1, 0.8],
  ],
  variances: [1, 1, 1, 1, 1, 1],
  sampleSizes: [300],
  replications: 6,
  from: 1,
  to: 3,
  starts: 10,
  final: 3,
  blrt: true,
  seed: 11,
};

it('two well-separated classes: every replication converges, every test rejects one class, BIC picks two', async () => {
  const reps = (await runClassEnum(design)).get(300)!;
  expect(reps).toHaveLength(6);
  const s = summariseClassEnum(design, 300, reps);
  expect(s.used).toBe(6);
  expect(s.ic.bic).toEqual([0, 1, 0]);
  for (const t of ['ncs', 'lmr', 'almr', 'vuong', 'blrt'] as const) expect(s.power[t], t).toBe(1);
  // (the BLRT stops at the first non-significant test, here 3 classes against 2: 0 or 1 replications reject it)
  expect(s.pick.blrt![1] + s.pick.blrt![2]).toBe(1);
  expect(s.entropy[1]).toBeGreaterThan(0.8);
  // each replication has its own seed: the same results in other chunks
  const again = (await runClassEnum({ ...design, replications: 3 })).get(300)!;
  expect(again.map((r) => r.ll)).toEqual(reps.slice(0, 3).map((r) => r.ll));
}, 600_000);

// (desktop R: the internal functions and the exported script, in Rscript)
it.runIf(process.env.PS_NATIVE_R)(
  'the fits reach the mixture card’s maximum (latent classes, growth and factor mixtures); Imhof as CompQuadForm; the exported script repeats the run; nonnormal growth data keep their skew, kurtosis and covariances; growth variances kept positive',
  async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ps-mixmc-'));
    try {
      // a sample from each kind of population, fitted by the mixture card's engine: latent classes (binary and
      // continuous items, 3 classes), Nylund et al.'s growth mixture model (Table 4; class-specific growth factor
      // means and variances, the covariance and residual variances equal across classes) and factor mixture (Table 3)
      type Kind = 'binary' | 'continuous' | 'growth' | 'factor';
      let s = 7;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const normal = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
      const draw = (kind: Kind) => {
        const J = kind === 'growth' ? 4 : kind === 'factor' ? 8 : 6;
        const names = Array.from(
          { length: J },
          (_, j) => `${kind === 'growth' ? 'y' : 'u'}${j + 1}`,
        );
        const rows = Array.from({ length: 400 }, () => {
          const k = rnd() < (kind === 'growth' ? 0.75 : 0.6) ? 0 : 1;
          if (kind === 'growth') {
            const i = (k ? 1 : 2) + 0.5 * normal();
            const sl = (k ? 0 : 0.5) + 0.2 * normal();
            return [0.15, 0.2, 0.2, 0.35].map((v, t) => i + sl * t + Math.sqrt(v) * normal());
          }
          if (kind === 'factor') {
            const eta = Math.sqrt(3) * normal();
            return names.map((_, j) => {
              const p0 = j < 4 === (k === 0) ? 0.1 : 0.9;
              return rnd() < 1 / (1 + Math.exp(-(eta + Math.log(p0 / (1 - p0))))) ? 1 : 0;
            });
          }
          return design.items.map((row) =>
            kind === 'binary' ? (rnd() < row[k] ? 1 : 0) : 2 * row[k] + normal(),
          );
        });
        return { names, cols: names.map((_, j) => rows.map((r) => r[j])) };
      };
      const SYNTAX: Record<Kind, string> = {
        binary: 'USEVARIABLES = u1-u6; CATEGORICAL = u1-u6; CLASSES = c(3); MODEL: %OVERALL%',
        continuous: 'USEVARIABLES = u1-u6; CLASSES = c(3); MODEL: %OVERALL%',
        growth:
          'USEVARIABLES = y1-y4; CLASSES = c(2); MODEL: %OVERALL% i s | y1@0 y2@1 y3@2 y4@3; %c#1% [i s]; i s; %c#2% [i s]; i s;',
        factor:
          'USEVARIABLES = u1-u8; CATEGORICAL = u1-u8; CLASSES = c(2); ANALYSIS: ALGORITHM = INTEGRATION; MODEL: %OVERALL% f BY u1-u8; [f@0]; %c#1% [u1$1-u8$1]; [f@0]; %c#2% [u1$1-u8$1];',
      };
      const MODEL: Record<Kind, string> = {
        binary: 'list(type = "binary")',
        continuous: 'list(type = "continuous")',
        growth:
          'list(type = "growth", times = 0:3, psiVar = "varying", psiCov = "invariant", theta = "invariant")',
        factor: 'list(type = "factor")',
      };
      const cases = (['binary', 'continuous', 'growth', 'factor'] as const).map((kind) => {
        const data = draw(kind);
        const { spec } = buildMixture(`VARIABLE: ${SYNTAX[kind]}`, data as never, {
          seed: 3,
          starts: 300,
        });
        const req = mixtureRequest(data as never, { ...spec, final: 30 });
        writeFileSync(join(dir, `req-${kind}.json`), JSON.stringify(req));
        writeFileSync(
          join(dir, `x-${kind}.csv`),
          data.cols[0].map((_, r) => data.cols.map((c) => c[r]).join(',')).join('\n'),
        );
        return kind;
      });
      writeFileSync(join(dir, 'mc.json'), JSON.stringify(classEnumRequest(design, 300, 0, 2)));
      const src = join(process.cwd(), 'src/rengine/R');
      const script = [
        `for (f in c("common.R", "longitudinal.R", "mixture.R", "mixmc.R")) source(file.path("${src}", f))`,
        ...cases.flatMap((o) => [
          `X <- as.matrix(read.csv("x-${o}.csv", header = FALSE)); model <- ${MODEL[o]}`,
          `K <- ${o === 'growth' || o === 'factor' ? 2 : 3}L`,
          'set.seed(5); f <- mixmc_fit_any(model, X, K, 40L, 8L)',
          `m <- jsonlite::fromJSON(ps_mixture(paste(readLines("req-${o}.json", warn = FALSE), collapse = "")))`,
          'cat("RES", f$ll, m$logLik, mixmc_npar_any(model, ncol(X), K), m$npar, "\\n")',
        ]),
        'lam <- c(4, 1.5, -0.7, 0.3, 0.05)',
        'cat("RES", sapply(c(0.5, 3, 9), function(x) c(mixmc_imhof(x, lam), CompQuadForm::imhof(x, lam)$Qq)), "\\n")',
        'req <- paste(readLines("mc.json", warn = FALSE), collapse = "")',
        'a <- jsonlite::fromJSON(ps_mixmc(req))$reps$ll',
        'e <- new.env(); writeLines(ps_mixmc(req, export = TRUE), "x.R"); sys.source("x.R", envir = e)',
        'cat("RES", max(abs(unlist(a) - unlist(lapply(e$res, function(r) r$ll)))), "\\n")',
        // Bauer & Curran's nonnormal populations (Vale & Maurelli): each occasion's skew and kurtosis, and the
        // trajectory's means and covariances kept
        'L <- cbind(1, 0:4); mu <- drop(L %*% c(1, 0.8))',
        'S <- L %*% matrix(c(1, 0.11, 0.11, 0.2), 2) %*% t(L) + diag(1 + 0.2 * (0:4)^2 + 0.22 * (0:4))',
        'for (sk in list(c(1, 1), c(1.5, 6))) {',
        '  set.seed(9)',
        '  pop <- list(pi = 1, classes = list(list(mu = mu, Sigma = S)), skew = sk[1], kurtosis = sk[2])',
        '  X <- gmm_draw(list(type = "growth", times = 0:4), 2e6, pop); z <- scale(X)',
        '  cat("RES", colMeans(z^3), colMeans(z^4) - 3, max(abs(cov(X) / S - 1)), max(abs(colMeans(X) - mu)), "\\n")',
        '}',
        // Nylund et al.'s growth mixture population, three classes fitted: free variances go negative in this
        // sample, kept positive they stop at the boundary, with a lower log-likelihood
        'L <- cbind(1, 0:3); P <- diag(c(0.25, 0.04)); th <- c(0.15, 0.2, 0.2, 0.35)',
        'cl <- function(a) list(mu = drop(L %*% a), Sigma = L %*% P %*% t(L) + diag(th))',
        'pop <- list(pi = c(0.75, 0.25), classes = list(cl(c(2, 0.5)), cl(c(1, 0))))',
        'mf <- list(type = "growth", times = 0:3, psiVar = "varying", psiCov = "invariant", theta = "invariant")',
        'mv <- function(f) min(sapply(f$par$classes, function(c) c(diag(c$Psi), c$theta)))',
        'set.seed(2); X <- gmm_draw(mf, 200, pop)',
        'set.seed(1); u <- gmm_fit(mf, X, 3L, 20L, 5L)',
        'set.seed(1); b <- gmm_fit(c(mf, list(bounded = TRUE)), X, 3L, 20L, 5L)',
        'cat("RES", u$ll, b$ll, mv(u), mv(b), as.integer(c(u$converged, b$converged, gmm_proper(u$par))), "\\n")',
      ];
      writeFileSync(join(dir, 'check.R'), script.join('\n'));
      const libs = [helperLibrary(), process.env.R_LIBS].filter(Boolean).join(':');
      const out = execFileSync('Rscript', ['check.R'], {
        cwd: dir,
        env: { ...process.env, R_LIBS: libs },
        encoding: 'utf8',
        stdio: 'pipe',
      });
      const lines = out
        .split('\n')
        .filter((l) => l.startsWith('RES '))
        .map((l) => l.trim().split(/\s+/).slice(1).map(Number));
      for (const [i, outcome] of cases.entries()) {
        const [em, card, nparEm, nparCard] = lines[i];
        expect(nparEm, `${outcome}: parameters`).toBe(nparCard);
        // (EM and quasi-Newton stop by different rules: 2e-3 apart at most)
        expect(Math.abs(em - card), `${outcome}: log-likelihood ${em} vs ${card}`).toBeLessThan(
          2e-3,
        );
      }
      const im = lines[4];
      for (let i = 0; i < im.length; i += 2) expect(im[i]).toBeCloseTo(im[i + 1], 6);
      expect(lines[5][0]).toBeLessThan(1e-9);
      for (const [i, [skew, kurt]] of [
        [1, 1],
        [1.5, 6],
      ].entries()) {
        const v = lines[6 + i];
        // (2e6 draws: the sample kurtosis of a kurtosis-6 variable still varies by about ±.15)
        for (let t = 0; t < 5; t++) {
          expect(
            Math.abs(v[t] - skew),
            `skew ${skew}: occasion ${t + 1} skew ${v[t]}`,
          ).toBeLessThan(0.05);
          expect(
            Math.abs(v[5 + t] - kurt),
            `kurtosis ${kurt}: occasion ${t + 1} kurtosis ${v[5 + t]}`,
          ).toBeLessThan(kurt > 3 ? 0.4 : 0.1);
        }
        expect(v[10], 'covariances, largest relative error').toBeLessThan(0.02);
        expect(v[11], 'means, largest error').toBeLessThan(0.02);
      }
      const [llFree, llPositive, minFree, minPositive, convFree, convPositive, properFree] =
        lines[8];
      expect(minFree, 'free variances: one negative').toBeLessThan(0);
      expect(properFree, 'free variances: improper').toBe(0);
      expect(minPositive, 'kept positive').toBeGreaterThanOrEqual(0);
      expect(llPositive, 'the bounded maximum is no higher').toBeLessThanOrEqual(llFree + 1e-6);
      expect([convFree, convPositive]).toEqual([1, 1]);
    } finally {
      if (!process.env.MIXMC_KEEP) rmSync(dir, { recursive: true, force: true });
      else console.log('kept', dir);
    }
  },
  600_000,
);

it('exports the run as a self-contained R script', async () => {
  const script = await classEnumScriptR({ ...design, replications: 2 });
  expect(script).toContain('mixmc_replication <- function');
  expect(script).toContain('mixmc_blrt');
});
