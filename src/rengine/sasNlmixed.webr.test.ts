// SAS/STAT 14.1 User's Guide, PROC NLMIXED, "Logistic-Normal Model with Binomial Data": Beitler & Landis's (1985)
// multi-centre trial (8 clinics, cures out of patients per treatment). NLMIXED fits it by maximum likelihood with
// adaptive Gauss-Hermite quadrature (5 points chosen for its default accuracy); the GLMM card fits the same model.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import { glmmR, type GlmmInput } from './glmm';
import { withR } from './runtime';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

// clinic, treatment (1 active, 0 control), favourable cures, patients
const ROWS = [
  [1, 1, 11, 36],
  [1, 0, 10, 37],
  [2, 1, 16, 20],
  [2, 0, 22, 32],
  [3, 1, 14, 19],
  [3, 0, 7, 19],
  [4, 1, 2, 16],
  [4, 0, 1, 17],
  [5, 1, 6, 17],
  [5, 0, 0, 12],
  [6, 1, 1, 11],
  [6, 0, 0, 10],
  [7, 1, 1, 5],
  [7, 0, 1, 9],
  [8, 1, 4, 6],
  [8, 0, 6, 7],
];
const infection: Dataset = {
  names: ['clinic', 't', 'x', 'n'],
  cols: [0, 1, 2, 3].map((j) => Float64Array.from(ROWS.map((r) => r[j]))),
};
const input = (p: Partial<GlmmInput> = {}): GlmmInput => ({
  layout: 'long',
  outcome: 'x',
  trials: 'n',
  cluster: 'clinic',
  occasions: [],
  times: [],
  predictors: ['t'],
  categorical: [],
  slopes: [],
  family: 'binomial',
  ziPredictors: [],
  ziRandom: false,
  quadrature: 11,
  robust: false,
  ...p,
});

describe('SAS PROC NLMIXED: logistic-normal model with binomial data (Beitler & Landis 1985)', () => {
  it('the GLMM card, lme4’s glmer with 5 adaptive quadrature points (NLMIXED’s choice), reproduces Figures 82.9–82.10', async () => {
    cite({
      label:
        'SAS/STAT 14.1 User’s Guide, PROC NLMIXED, Logistic-Normal Model with Binomial Data (Figures 82.9–82.10)',
      url: 'https://support.sas.com/documentation/onlinedoc/stat/141/nlmixed.pdf',
    });
    const r = await glmmR(infection, input({ engine: 'glmer', glmerPoints: 5 }));
    expect(r.quadrature).toBe(5);
    expect(r.n).toBe(16);
    expect(r.clusters).toBe(8);
    near('−log-likelihood', -r.logLik, 37.0222466, 1e-5);
    near('AIC', r.aic, 80.0, 0.05);
    const b = (t: string) => r.fixed.find((c) => c.term === t)!;
    near('β0', b('Intercept').est, -1.1974, 6e-4);
    near('SE β0', b('Intercept').se, 0.5561, 6e-4);
    near('β1 (treatment)', b('t').est, 0.7385, 6e-4);
    near('SE β1', b('t').se, 0.3004, 6e-4);
    const v = r.random.find((x) => !x.b && !x.zeroA)!;
    near('σ²u', v.est, 1.9591, 6e-4);
  }, 600_000);

  it('equals glmer(nAGQ = 5) called directly, and both engines agree on the maximum with many points', async () => {
    const r = await glmmR(infection, input({ engine: 'glmer', glmerPoints: 5 }));
    const direct = JSON.parse(
      await withR(['jsonlite', 'lme4'], {}, async (webR) =>
        webR.evalRString(`
          suppressPackageStartupMessages(library(lme4))
          d <- data.frame(clinic = rep(1:8, each = 2), t = rep(c(1, 0), 8),
            x = c(${ROWS.map((q) => q[2]).join(', ')}), n = c(${ROWS.map((q) => q[3]).join(', ')}))
          g <- glmer(cbind(x, n - x) ~ t + (1 | clinic), data = d, family = binomial, nAGQ = 5,
            control = glmerControl(optimizer = "bobyqa", optCtrl = list(maxfun = 1e5, rhoend = 1e-10)))
          jsonlite::toJSON(list(ll = as.numeric(logLik(g)), b = unname(fixef(g)),
            se = unname(sqrt(diag(as.matrix(vcov(g))))), v = VarCorr(g)$clinic[1]), digits = NA, auto_unbox = TRUE)`),
      ),
    ) as { ll: number; b: number[]; se: number[]; v: number };
    near('logLik', r.logLik, direct.ll, 1e-8);
    r.fixed.forEach((c, i) => {
      near(`${c.term}`, c.est, direct.b[i], 1e-7);
      // the direct call runs in browser R; under PS_NATIVE_R the card runs in desktop R, whose SEs differ in the 7th digit
      near(`SE ${c.term}`, c.se, direct.se[i], 1e-6);
    });
    near('σ²u', r.random.find((x) => !x.b && !x.zeroA)!.est, direct.v, 1e-7);
    // the converged maximum (NLMIXED's 5 points stop 0.003 short of it): GLMMadaptive with 21 points and glmer
    // with 25 give it within 1e-5
    const ga = await glmmR(infection, input({ quadrature: 21 }));
    const g25 = await glmmR(infection, input({ engine: 'glmer', glmerPoints: 25 }));
    near('−log-likelihood at the maximum', -ga.logLik, 37.0191, 1e-4);
    near('GLMMadaptive against glmer at the maximum', ga.logLik, g25.logLik, 1e-5);
  }, 600_000);
});
