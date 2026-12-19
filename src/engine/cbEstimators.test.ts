// The built-in CB-SEM engine against lavaan 0.7.3's estimator defaults
// (scripts/validation/cb_estimator_defaults.R): ULS with robust (normal-theory
// sandwich) standard errors and Browne's residual-based test; GLS and ULS with
// observed covariates treated as random (fixed.x = FALSE); MLM / MLMV / MLR
// with covariates (fixed.x = TRUE) using the conditional Γ; and mean
// replacement refused for CB-SEM (casewise deletion instead). Holzinger &
// Swineford (1939), 20 values of x2 missing, deleted listwise (n = 281).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  bindSample,
  estimateCb,
  freeCovariates,
  prepareCb,
  type CbEstimator,
  type CbFit,
} from './cbsem';
import { parseCsv } from './dataset';
import type { ModelSpec } from './types';

const DIR = join(__dirname, '__fixtures__', 'estimators');
const data = parseCsv(readFileSync(join(DIR, 'hs_cov.csv'), 'utf8')).dataset;
const ref = (name: string) => JSON.parse(readFileSync(join(DIR, `${name}.json`), 'utf8'));

const factor = (name: string, indicators: string[]) => ({
  name,
  mode: 'A' as const,
  type: 'factor' as const,
  indicators,
});
const covariate = (name: string) => ({ ...factor(name, [name]), covariate: true });
const base: ModelSpec = {
  constructs: [
    factor('visual', ['x1', 'x2', 'x3']),
    factor('textual', ['x4', 'x5', 'x6']),
    factor('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [
    { from: 'visual', to: 'textual' },
    { from: 'visual', to: 'speed' },
    { from: 'textual', to: 'speed' },
  ],
};
const MODELS: Record<string, ModelSpec> = {
  base,
  age: {
    constructs: [...base.constructs, covariate('ageyr')],
    paths: [...base.paths, { from: 'ageyr', to: 'visual' }],
  },
  agegrade: {
    constructs: [...base.constructs, covariate('ageyr'), covariate('grade')],
    paths: [...base.paths, { from: 'ageyr', to: 'visual' }, { from: 'grade', to: 'visual' }],
  },
  fixedcov: {
    ...base,
    covariances: [{ a: 'x4', b: 'x5', kind: 'indicator', fixed: 0.1 }],
  },
  sat: { constructs: [factor('visual', ['x1', 'x2', 'x3'])], paths: [] },
};

/** lavaan's fitMeasures names → CbFit fields. */
const FIT: Record<string, keyof CbFit> = {
  chisq: 'chisq',
  df: 'df',
  pvalue: 'pvalue',
  'baseline.chisq': 'baselineChisq',
  'baseline.df': 'baselineDf',
  cfi: 'cfi',
  tli: 'tli',
  rmsea: 'rmsea',
  'rmsea.ci.lower': 'rmseaLow',
  'rmsea.ci.upper': 'rmseaHigh',
  'rmsea.pvalue': 'rmseaP',
  srmr: 'srmr',
  'chisq.scaled': 'chisqScaled',
  'pvalue.scaled': 'pvalueScaled',
  'chisq.scaling.factor': 'scalingFactor',
  'baseline.chisq.scaled': 'baselineChisqScaled',
  'cfi.scaled': 'cfiScaled',
  'tli.scaled': 'tliScaled',
  'cfi.robust': 'cfiRobust',
  'tli.robust': 'tliRobust',
  'rmsea.scaled': 'rmseaScaled',
  'rmsea.robust': 'rmseaRobust',
};

interface LavParam {
  lhs: string;
  op: string;
  rhs: string;
  est: number;
  se: number;
  'std.all': number;
}

/** Every estimate and standard error, and every fit measure lavaan reports, to lavaan's convergence precision. */
function matchesLavaan(name: string, skipFit: string[] = []) {
  const r = ref(name);
  // (h1.information = "unstructured": the app's "test statistic as Mplus")
  const spec: ModelSpec =
    r['h1.information'] === 'unstructured'
      ? { ...MODELS[r.model], mimic: 'Mplus' }
      : MODELS[r.model];
  const res = estimateCb(data, spec, 'casewise', r.estimator as CbEstimator);
  expect(res.converged).toBe(true);
  expect(res.n).toBe(r.n);
  for (const p of r.params as LavParam[]) {
    const mine =
      res.estimates.find((e) => e.lhs === p.lhs && e.op === p.op && e.rhs === p.rhs) ??
      res.estimates.find((e) => e.lhs === p.rhs && e.op === p.op && e.rhs === p.lhs);
    const label = `${p.lhs} ${p.op} ${p.rhs}`;
    expect(mine, label).toBeDefined();
    expect(Math.abs(mine!.est - p.est), `est ${label}`).toBeLessThan(
      2e-5 * Math.max(1, Math.abs(p.est)),
    );
    if (p.se > 0) expect(Math.abs(mine!.se! - p.se) / p.se, `se ${label}`).toBeLessThan(2e-5);
    else expect(mine!.se, `fixed ${label}`).toBeNull();
    expect(Math.abs(mine!.std - p['std.all']), `std ${label}`).toBeLessThan(2e-5);
  }
  for (const [k, v] of Object.entries(r.fit as Record<string, number | null>)) {
    const f = FIT[k];
    if (!f || skipFit.includes(k)) continue;
    const got = res.fit[f] as number;
    if (v === null) {
      // not defined by lavaan (df = 0): not a number here either
      expect(got === undefined || got === null || Number.isNaN(got), `${k}: ${got}`).toBe(true);
      continue;
    }
    expect(Math.abs(got - v), `${k}: ${got} vs lavaan ${v}`).toBeLessThan(
      2e-5 * Math.max(1, Math.abs(v)),
    );
  }
  return { res, r };
}

describe('ULS as lavaan 0.7.3 (se = "robust.sem.nt", test = "browne.residual.nt")', () => {
  it('robust standard errors, Browne’s test with a p-value, and the baseline from the same test', () => {
    const { res, r } = matchesLavaan('uls_base');
    expect(r.se).toBe('robust.sem.nt');
    expect(r.test).toContain('browne.residual.nt');
    const se = (lhs: string, op: string, rhs: string) =>
      res.estimates.find((e) => e.lhs === lhs && e.op === op && e.rhs === rhs)!.se!;
    // (the values the audit read off lavaan: x3 0.1029, x9 0.3796, x6 ~~ x6 0.0529)
    expect(se('visual', '=~', 'x3')).toBeCloseTo(0.1029, 4);
    expect(se('speed', '=~', 'x9')).toBeCloseTo(0.3796, 4);
    expect(se('x6', '~~', 'x6')).toBeCloseTo(0.0529, 4);
    expect(res.fit.chisq).toBeCloseTo(72.524, 3);
    expect(res.fit.pvalue).toBeCloseTo(9.01e-7, 8);
    expect(res.fit.baselineChisq).toBeCloseTo(263.63, 2);
    expect(res.fit.cfi).toBeCloseTo(0.787, 3);
    expect(res.fit.rmsea).toBeCloseTo(0.085, 3);
    // Every z is now a Wald statistic of a sampling variance, so it is reported.
    expect(res.estimates.filter((e) => e.se !== null).every((e) => e.p !== null)).toBe(true);
    expect(res.notes?.join(' ')).toMatch(/Browne/);
  });

  it('with a covariate (fixed.x = FALSE: its variance is estimated)', () => {
    const { res, r } = matchesLavaan('uls_age');
    expect(r['fixed.x']).toBe(false);
    expect(res.estimates.find((e) => e.lhs === 'ageyr' && e.op === '~~')!.se).not.toBeNull();
  });
});

describe('a residual covariance held at a non-zero value', () => {
  // Σ is then not in the span of its derivatives, so Browne's residual statistic depends on the
  // residuals being s − σ; and the fixed row reports its standardised value.
  it('ULS: Browne’s test, estimates, SEs and the fixed row’s std as lavaan', () => {
    const { res } = matchesLavaan('uls_fixedcov');
    const fixed = res.estimates.find((e) => e.lhs === 'x4' && e.op === '~~' && e.rhs === 'x5')!;
    expect(fixed.est).toBe(0.1);
    expect(fixed.se).toBeNull();
  });
  it('ML', () => matchesLavaan('ml_fixedcov'));
});

describe('ULS: the plain statistic (N − 1)·F beside Browne’s', () => {
  it.each(['uls_base', 'uls_age', 'uls_fixedcov'])(
    'equals lavaan’s test = "standard": %s',
    (name) => {
      const r = ref(name);
      const res = estimateCb(data, MODELS[r.model], 'casewise', 'ULS');
      expect(res.notes).toContain(
        'ULS (as lavaan ≥ 0.6.17): standard errors are robust (sandwich with the normal-theory Γ, se = "robust.sem.nt"); ' +
          'χ² and the fit indices use Browne\'s residual-based test (test = "browne.residual.nt"). ' +
          `The plain ULS statistic (N − 1)·F = ${r['uls.standard.chisq'].toFixed(3)} has no reference distribution.`,
      );
    },
  );
});

describe('a saturated model (df = 0)', () => {
  it('ULS: Browne’s statistic 0, not a tiny negative number', () => {
    const { res } = matchesLavaan('uls_sat');
    expect(res.fit.chisq).toBeGreaterThanOrEqual(0);
  });
  it('MLM: estimates and SEs as lavaan; no scaled test (lavaan prints its χ² of 0 again, with no scaling factor)', () => {
    const scaled = [
      'chisq.scaled',
      'baseline.chisq.scaled',
      'cfi.scaled',
      'tli.scaled',
      'rmsea.robust',
    ];
    const { res } = matchesLavaan('mlm_sat', scaled);
    expect(res.fit.chisq).toBeGreaterThanOrEqual(0);
    expect(res.fit.scalingFactor).toBeUndefined();
    expect(res.fit.chisqScaled).toBeUndefined();
  });
});

describe('GLS with observed covariates: fixed.x = FALSE, as lavaan', () => {
  it('one covariate (χ² 107.754, not the 120.10 of holding its variance at the sample value)', () => {
    const { res } = matchesLavaan('gls_age');
    expect(res.fit.chisq).toBeCloseTo(107.754, 3);
  });
  it('two covariates: their covariance is estimated, and free in the baseline', () => {
    const { res } = matchesLavaan('gls_agegrade');
    expect(
      res.estimates.some(
        (e) =>
          e.op === '~~' &&
          e.lhs !== e.rhs &&
          e.se !== null &&
          [e.lhs, e.rhs].sort().join() === 'ageyr,grade',
      ),
    ).toBe(true);
  });
});

describe('the ML family with observed covariates (fixed.x = TRUE): lavaan 0.7.3’s conditional Γ', () => {
  it('ML: two covariates', () => matchesLavaan('ml_agegrade'));
  it('MLM: Satorra–Bentler scaling 1.0449, χ² 120.68, SE of speed ~~ speed 0.06206', () => {
    const { res } = matchesLavaan('mlm_age');
    expect(res.fit.scalingFactor).toBeCloseTo(1.0449, 4);
    expect(res.fit.chisqScaled).toBeCloseTo(120.68, 2);
    expect(
      res.estimates.find((e) => e.lhs === 'speed' && e.op === '~~' && e.rhs === 'speed')!.se,
    ).toBeCloseTo(0.06206, 5);
  });
  it('MLMV', () => matchesLavaan('mlmv_age'));
  it('MLR: Yuan–Bentler scaling 0.9896, χ² 127.43', () => {
    const { res } = matchesLavaan('mlr_age');
    expect(res.fit.scalingFactor).toBeCloseTo(0.9896, 4);
    expect(res.fit.chisqScaled).toBeCloseTo(127.43, 2);
  });
  it('MLM and MLR with two covariates', () => {
    matchesLavaan('mlm_agegrade');
    matchesLavaan('mlr_agegrade');
  });
});

describe('CB-SEM with mean replacement chosen', () => {
  it('deletes incomplete cases instead (lavaan’s listwise result) and says so', () => {
    const r = ref('mlr_age');
    const mean = estimateCb(data, MODELS.age, 'mean', 'MLR');
    const casewise = estimateCb(data, MODELS.age, 'casewise', 'MLR');
    expect(mean.n).toBe(r.n);
    expect(mean.droppedRows).toBe(20);
    expect(mean.fit.chisq).toBeCloseTo(casewise.fit.chisq, 10);
    expect(mean.fit.chisq).toBeCloseTo(r.fit.chisq, 3);
    expect(mean.warnings.join(' ')).toMatch(
      /Mean replacement is not used for CB-SEM.*20 incomplete cases/,
    );
    expect(casewise.warnings).toEqual([]);
  });
  it('says nothing when no value is missing', () => {
    const complete = {
      names: data.names,
      cols: data.cols.map((c) => c.map((v) => (Number.isNaN(v) ? 3 : v))),
    };
    expect(estimateCb(complete, base, 'mean').warnings).toEqual([]);
  });
});

describe('covariates bound to the sample (fixed.x) or freed', () => {
  const input = prepareCb(data, MODELS.agegrade, 'casewise');
  const { cm, SN } = input;
  const at = (name: string) => cm.m.constructs.indexOf(name);
  const x = [at('ageyr'), at('grade')].sort((a, b) => a - b);
  const item = (j: number) => cm.m.blocks[j][0];

  it('a covariance drawn between covariates is refused (fixed.x sets it)', () => {
    for (const cv of [
      { a: 'ageyr', b: 'grade', kind: 'construct' as const, fixed: 0.3 },
      { a: 'visual', b: 'ageyr', kind: 'construct' as const },
    ]) {
      expect(() => prepareCb(data, { ...MODELS.agegrade, covariances: [cv] }, 'casewise')).toThrow(
        `Correlation ${cv.a} ↔ ${cv.b}: covariates (fixed.x) cannot get extra covariances.`,
      );
    }
  });

  it('fixed.x: every covariate (co)variance at the sample value, once each', () => {
    const bound = bindSample(cm, SN);
    const pairs = bound.fixedPsi.filter((f) => x.includes(f.i) && x.includes(f.j));
    expect(pairs).toEqual([
      { i: x[0], j: x[0], value: SN[item(x[0])][item(x[0])] },
      { i: x[0], j: x[1], value: SN[item(x[0])][item(x[1])] },
      { i: x[1], j: x[1], value: SN[item(x[1])][item(x[1])] },
    ]);
    expect(bindSample(cm, SN).fixedPsi).toEqual(bound.fixedPsi);
  });

  it('fixed.x = FALSE: one free parameter per covariate (co)variance, none fixed; freeing twice changes nothing', () => {
    const free = freeCovariates(cm);
    expect(free.freeX).toBe(true);
    expect(free.fixedPsi.filter((f) => x.includes(f.i) && x.includes(f.j))).toEqual([]);
    const lv = free.params.filter((p) => p.kind === 'lvcov' && x.includes(p.i) && x.includes(p.j));
    expect(lv.map((p) => [p.i, p.j])).toEqual([
      [x[0], x[0]],
      [x[0], x[1]],
      [x[1], x[1]],
    ]);
    expect(freeCovariates(free)).toEqual(free);
    expect(bindSample(free, SN)).toEqual(free);
    // freeing a bound model drops the sample values it was bound to
    expect(freeCovariates(bindSample(cm, SN))).toEqual(free);
  });

  it('a model without covariates is left as it is', () => {
    const plain = prepareCb(data, MODELS.base, 'casewise').cm;
    expect(bindSample(plain, SN)).toBe(plain);
    expect(freeCovariates(plain)).toBe(plain);
  });
});

describe('MLM and MLMV as Mplus: the trace and the information at the sample moments (h1.information = "unstructured")', () => {
  it.each(['mlm_base_mplus', 'mlm_age_mplus', 'mlm_agegrade_mplus', 'mlmv_age_mplus'])(
    '%s: every estimate, standard error and fit measure as lavaan',
    (name) => {
      const { res, r } = matchesLavaan(name);
      expect(r['h1.information']).toBe('unstructured');
      // (the option changes the scaled statistic: not lavaan's default)
      const lavaanDefault = estimateCb(
        data,
        MODELS[r.model],
        'casewise',
        r.estimator as CbEstimator,
      );
      expect(Math.abs(res.fit.chisqScaled! - lavaanDefault.fit.chisqScaled!)).toBeGreaterThan(0.01);
    },
  );
});
