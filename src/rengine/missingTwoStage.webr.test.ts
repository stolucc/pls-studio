// CB-SEM pairwise deletion and the two-stage approach (Savalei & Bentler 2009)
// through webR against native lavaan (scripts/validation/missing_twostage.R):
// the Holzinger–Swineford CFA with 30 values per item missing.
// Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { MissingTreatment, ModelSpec } from '../engine/types';
import { chisqCdf } from '../engine/stats';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'missing', 'reference.json'),
    'utf8',
  ),
);
const names = Object.keys(ref.data);
const data = {
  names,
  cols: names.map((n) =>
    Float64Array.from(ref.data[n] as (number | null)[], (v) => (v === null ? NaN : v)),
  ),
};
const F = (name: string, inds: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: inds,
});
const spec: ModelSpec = {
  constructs: [
    F('visual', ['x1', 'x2', 'x3']),
    F('textual', ['x4', 'x5', 'x6']),
    F('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [],
  covariances: [
    { a: 'visual', b: 'textual', kind: 'construct' },
    { a: 'visual', b: 'speed', kind: 'construct' },
    { a: 'textual', b: 'speed', kind: 'construct' },
  ] as ModelSpec['covariances'],
};

describe('lavaan missing-data options', () => {
  it.each([
    ['pairwise', 'ML', 'pairwise'],
    ['twostage', 'ML', 'twostage'],
    ['robusttwostage', 'MLR', 'robusttwostage'],
  ] as const)(
    '%s (%s) equals native lavaan',
    async (missing, estimator, key) => {
      const r = await estimateCbLavaan(data, spec, missing as MissingTreatment, estimator);
      const want = ref[key];
      expect(r.fit.chisq).toBeCloseTo(want.chisq, 4);
      expect(r.fit.df).toBe(want.df);
      const loadings = r.estimates.filter((e) => e.op === '=~');
      loadings.forEach((e, i) => {
        expect(e.est, `${e.lhs} =~ ${e.rhs}`).toBeCloseTo(want.loadings[i], 4);
        if (want.se[i] > 0) expect(e.se!, `se ${e.lhs} =~ ${e.rhs}`).toBeCloseTo(want.se[i], 4);
      });
    },
    900_000,
  );

  // Savalei & Bentler (2009) computed from their equations without lavaan (scripts/validation/savalei_bentler2009.R):
  // the sandwich standard errors (Eq. 6 / 13), the scaled statistic (Eq. 9) and the residual-based statistic
  // (Eq. 8 / 14), without and with age as an auxiliary variable.
  const sb = JSON.parse(
    readFileSync(
      join(__dirname, '..', 'engine', '__fixtures__', 'missing', 'savalei2009.json'),
      'utf8',
    ),
  );
  it.each([
    ['without auxiliary variables', 'twostage'],
    ['with age as an auxiliary variable', 'aux'],
  ] as const)(
    'two-stage %s: Savalei & Bentler’s standard errors, scaled and residual-based statistics',
    async (_label, key) => {
      const want = sb[key];
      const withAge = key === 'aux';
      const d = withAge
        ? {
            names: [...data.names, 'age'],
            cols: [...data.cols, Float64Array.from(sb.age as number[])],
          }
        : data;
      const s: ModelSpec = withAge ? { ...spec, auxiliary: ['age'] } : spec;
      const r = await estimateCbLavaan(d, s, 'twostage', 'ML');
      expect(r.fit.chisq).toBeCloseTo(want.chisq, 4);
      expect(r.fit.df).toBe(want.df);
      expect(r.fit.chisqScaled!).toBeCloseTo(want.scaled, 3);
      expect(r.fit.tsResChisq!).toBeCloseTo(want.tres, 3);
      expect(r.fit.tsResP!).toBeCloseTo(1 - chisqCdf(want.tres, want.df), 8);
      const free = r.estimates.filter((e) => e.op === '=~' && e.se! > 0);
      free.forEach((e, i) => {
        expect(e.est, `${e.lhs} =~ ${e.rhs}`).toBeCloseTo(want.loadings[i], 4);
        expect(e.se!, `se ${e.lhs} =~ ${e.rhs}`).toBeCloseTo(want.se[i], 4);
      });
    },
    900_000,
  );

  it('two groups without equality constraints: the residual-based statistic is the sum of the groups’ own', async () => {
    const { callJson, withR } = await import('./runtime');
    const commonR = (await import('./R/common.R?raw')).default;
    const lavaanR = (await import('./R/lavaan.R?raw')).default;
    const r = (await withR(['jsonlite', 'lavaan'], { common: commonR, lavaan: lavaanR }, (webR) =>
      callJson(
        webR,
        `suppressPackageStartupMessages(library(lavaan))
      d <- HolzingerSwineford1939[c("school", paste0("x", 1:6))]
      set.seed(2)
      for (v in paste0("x", 1:6)) d[[v]][sample(nrow(d), 25)] <- NA
      m <- "visual =~ x1 + x2 + x3\ntextual =~ x4 + x5 + x6"
      tres <- function(fit, data) ps_cb_ts_residual(fitMeasures(fit), fit, data)[["ts.res.chisq"]]
      both <- tres(cfa(m, d, group = "school", missing = "two.stage"), d)
      one <- vapply(c("Pasteur", "Grant-White"), function(s) {
        ds <- d[d$school == s, ]
        tres(cfa(m, ds, missing = "two.stage"), ds)
      }, 0)
      ps_json(c(both, sum(one)))`,
        null,
      ),
    )) as number[];
    expect(r[0]).toBeGreaterThan(0);
    expect(r[0]).toBeCloseTo(r[1], 4);
  }, 900_000);

  it('robust two-stage: no residual-based statistic (Savalei & Bentler define it under normality)', async () => {
    const r = await estimateCbLavaan(data, spec, 'robusttwostage', 'MLR');
    expect(r.fit.tsResChisq).toBeUndefined();
  }, 900_000);

  it('the residual correlations computed for the two-stage approach equal lavResiduals (complete data)', async () => {
    const { callJson, withR } = await import('./runtime');
    const commonR = (await import('./R/common.R?raw')).default;
    const lavaanR = (await import('./R/lavaan.R?raw')).default;
    const r = (await withR(['jsonlite', 'lavaan'], { common: commonR, lavaan: lavaanR }, (webR) =>
      callJson(
        webR,
        `suppressPackageStartupMessages(library(lavaan))
      fit <- cfa("visual =~ x1 + x2 + x3\\ntextual =~ x4 + x5 + x6", data = HolzingerSwineford1939, group = "school")
      a <- ps_cor_residuals(fit); b <- lavResiduals(fit, type = "cor.bollen", summary = FALSE)
      ps_json(max(abs(a[[1]]$cov - b[[1]]$cov), abs(a[[2]]$cov - b[[2]]$cov)))`,
        null,
      ),
    )) as number;
    expect(r).toBeLessThan(1e-12);
  }, 900_000);
});
