// The alignment card's sirt call with more than 6 groups (R/invariance.R, ps_alignment). ?invariance.alignment
// documents `fixed = NULL` as "automatically chosen ... For many groups, fixed=FALSE is chosen", but sirt 4.2-133 and
// 4.3-40 take fixed = TRUE (first group's SD 1) for any number of groups, which on the package's own data.ess2005
// runs away to SDs of 45 without a warning (github.com/alexanderrobitzsch/sirt/issues/30). The card passes the
// documented choice itself: these tests hold it to sirt called directly with fixed = FALSE on 8 simulated groups,
// and keep few groups (data.inv4gr, cards/invariance.webr.test.ts) at fixed = TRUE.
// Run with WEBR_TESTS=1 npx vitest run src/rengine/alignmentSirt (add PS_NATIVE_R=1 for desktop R).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { alignmentR, alignmentScriptR, type AlignmentInput } from './invariance';
import { withR } from './runtime';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

const RUN = process.env.WEBR_TESTS === '1';

beforeAll(async () => {
  if (RUN) await startTestRuntime();
}, 600_000);
afterAll(async () => {
  if (RUN) await stopTestRuntime();
});

const ITEMS = ['y1', 'y2', 'y3', 'y4', 'y5'];

// 8 groups of 300, one factor with 5 items; group means and SDs differ, item 2's intercept and item 4's loading
// are non-invariant in two groups each.
const SIMULATE = `
set.seed(30)
G <- 8; n <- 300
lam <- c(0.8, 0.7, 0.9, 0.6, 0.75); nu <- c(0, 0.2, -0.1, 0.3, 0.1)
rows <- lapply(seq_len(G), function(g) {
  l <- lam; v <- nu
  if (g %in% c(3, 6)) v[2] <- v[2] + 0.5
  if (g %in% c(2, 7)) l[4] <- l[4] + 0.3
  eta <- rnorm(n, mean = (g - 4.5) / 8, sd = exp((g - 4.5) / 12))
  y <- outer(eta, l) + matrix(rep(v, each = n), n) + matrix(rnorm(n * 5, sd = 0.6), n)
  data.frame(group = g, y)
})
dat <- do.call(rbind, rows)
names(dat) <- c("group", ${ITEMS.map((s) => `"${s}"`).join(', ')})
`;

async function simulated(): Promise<Dataset> {
  const json = await withR(['jsonlite'], {}, async (webR) =>
    webR.evalRString(`${SIMULATE}
      as.character(jsonlite::toJSON(lapply(dat, function(x) x), digits = NA))`),
  );
  const cols = JSON.parse(json) as Record<string, number[]>;
  const names = ['group', ...ITEMS];
  return { names, cols: names.map((k) => Float64Array.from(cols[k])) };
}

const input: AlignmentInput = {
  factors: [{ name: 'F', indicators: ITEMS }],
  group: 'group',
  power: { lambda: 0.5, nu: 0.5 },
  scale: { lambda: 1, nu: 1 },
  tolerance: { lambda: 0.4, nu: 0.2 },
  weights: 'sqrtN',
  estimator: 'ML',
  missing: 'casewise',
};

describe.skipIf(!RUN)('alignment with sirt and more than 6 groups', () => {
  it('sets the scale as sirt documents it (product of SDs 1) and equals sirt called with fixed = FALSE', async () => {
    const data = await simulated();
    const r = await alignmentR(data, input);
    const f = r.factors[0];
    expect(r.groups).toHaveLength(8);
    expect(f.fixed).toBe(false);
    const ref = JSON.parse(
      await withR(['jsonlite', 'lavaan', 'sirt'], {}, async (webR) =>
        webR.evalRString(`${SIMULATE}
          suppressPackageStartupMessages({ library(lavaan); library(sirt) })
          fit <- cfa("F =~ y1 + y2 + y3 + y4 + y5", data = dat, group = "group", std.lv = TRUE, meanstructure = TRUE)
          est <- lavInspect(fit, "est"); N <- lavInspect(fit, "nobs")
          lambda <- do.call(rbind, lapply(est, function(g) g$lambda[, "F"]))
          nu <- do.call(rbind, lapply(est, function(g) g$nu[, 1]))
          wgt <- matrix(sqrt(N), length(N), ncol(nu))
          a <- invariance.alignment(lambda, nu, wgt = wgt, align.pow = c(0.5, 0.5), align.scale = c(1, 1), fixed = FALSE)
          d <- invariance.alignment(lambda, nu, wgt = wgt, align.pow = c(0.5, 0.5), align.scale = c(1, 1))
          as.character(jsonlite::toJSON(list(mean = unname(a$pars$alpha0), sd = unname(a$pars$psi0), fopt = a$fopt,
            default_fixed = d$fixed), digits = NA, auto_unbox = TRUE))`),
      ),
    ) as { mean: number[]; sd: number[]; fopt: number; default_fixed: boolean };
    ref.mean.forEach((v, g) => near(`aligned mean, group ${g + 1}`, f.mean[g], v, 1e-8));
    ref.sd.forEach((v, g) => near(`aligned SD, group ${g + 1}`, f.sd[g], v, 1e-8));
    near('loss', f.fopt, ref.fopt, 1e-8);
    near(
      'product of the SDs',
      f.sd.reduce((p, s) => p * s, 1),
      1,
      1e-6,
    );
    // sirt's own default (fixed = NULL) still takes fixed = TRUE here; when sirt follows its documentation this
    // turns false, and the card's explicit choice can be revisited.
    expect(ref.default_fixed).toBe(true);
  }, 900_000);

  it('the exported script sets fixed the same way and says why', async () => {
    const script = await alignmentScriptR(await simulated(), input);
    expect(script).toContain('fixed <- length(groups) <= 6');
    expect(script).toContain('fixed = fixed)');
    expect(script).toContain('github.com/alexanderrobitzsch/sirt/issues/30');
  }, 600_000);
});
