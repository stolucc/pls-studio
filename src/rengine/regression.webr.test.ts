// The regression card against the packages' documented examples run natively
// (scripts/validation/regression.R): every coefficient and standard error.
// Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { pnorm, qnorm } from '../engine/stats';
import type { DataInfo } from '../model/project';
import { computeColumn } from '../data/compute';
import { PACKAGE_EXAMPLES, type PackageExample } from '../examples/packages';
import { against, example, near } from '../validation/record';
import type { RPackage } from './bridge';
import { rCall } from './bridge';
import { regressionR, regressionScriptR, type RegressionInput } from './regression';
import { screenR } from './screen';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';
import { exampleTestData, remoteTestData } from '../examples/testData';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

type Ref = {
  coefficients: { term: string; est: number; se: number }[];
  logLik: number;
  aic: number;
  theta?: number;
  zeta?: Record<string, number>;
  deviance?: number;
};
const ref = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'regression', 'reference.json'),
    'utf8',
  ),
) as Record<string, Ref>;

async function load(ex: PackageExample): Promise<Dataset> {
  let d: Dataset;
  const fromFile = exampleTestData(ex);
  if (fromFile) d = fromFile;
  else {
    const raw = await rCall<{
      names: string[];
      cols: (number | null)[][];
      levels?: Record<string, string[]>;
    }>(
      'ps_dataset',
      { package: ex.data.package, name: ex.data.name, na: [] },
      ex.data.package as RPackage,
    );
    d = {
      names: raw.names,
      cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
      ...(raw.levels && !Array.isArray(raw.levels) && Object.keys(raw.levels).length
        ? { categories: raw.levels }
        : {}),
    };
  }
  let info: DataInfo = { fileName: 'x', rows: d.cols[0].length, missingCells: 0, excluded: [] };
  for (const k of ex.computed ?? []) ({ data: d, info } = computeColumn(d, info, k.name, k.expr));
  if (ex.labels) d = { ...d, categories: { ...(d.categories ?? {}), ...ex.labels } };
  return d;
}

const CASES: [string, string][] = [
  ['stats-dobson', 'dobson'],
  ['stats-clotting', 'clotting'],
  ['datasets-infert', 'infert'],
  ['mass-menarche', 'menarche'],
  ['mass-quine', 'quine'],
  ['mass-housing', 'housing'],
  ['mass-birthwt', 'birthwt'],
  ['nnet-birthwt', 'multinom'],
  ['datasets-attitude', 'attitude'],
  ['datasets-swiss', 'swiss'],
  ['cardata-duncan', 'duncan'],
  ['cardata-prestige', 'prestige'],
  ['faraway-gala', 'gala'],
];
/** R's term names for the reference (factor levels under their labels) match ours up to the names of recoded columns. */
const same = (a: string, b: string) =>
  a
    .replace(/^log\(u\)$/, 'log_u')
    .replace(/^log2\(income\)$/, 'log2_income')
    .replace(/^ftv/, 'ftv2')
    .replace(/TRUE$/, '') === b;

it.each(CASES)(
  '%s reproduces the help page (native R)',
  async (id, key) => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === id)!;
    example(id, { title: ex.title, method: 'Regression', packages: [ex.package], definition: ex });
    against({
      label: 'the help page’s model in desktop R, scripts/validation/regression.R',
      script: 'scripts/validation/regression.R',
      level: 'native',
    });
    const data = await load(ex);
    const { kind: _k, ...opts } = ex.panel as { kind: 'regression' } & Omit<
      RegressionInput,
      'confidence'
    >;
    const input: RegressionInput = { ...opts, confidence: 0.95 };
    const r = await regressionR(data, input);
    const want = ref[key];
    const digits = key === 'multinom' ? 3 : key === 'quine' ? 4 : 5;
    for (const w of want.coefficients) {
      const mine =
        r.coefficients.find((e) => same(w.term, e.term)) ??
        r.thresholds.find((e) => same(w.term, e.term));
      expect(
        mine,
        `${id}: ${w.term} (have ${r.coefficients.map((e) => e.term).join(', ')})`,
      ).toBeTruthy();
      expect(mine!.est, w.term).toBeCloseTo(w.est, digits);
      expect(mine!.se, `SE of ${w.term}`).toBeCloseTo(w.se, digits);
    }
    expect(r.fit.logLik, 'log-likelihood').toBeCloseTo(want.logLik, digits);
    expect(r.fit.aic, 'AIC').toBeCloseTo(want.aic, digits);
    if (want.theta !== undefined)
      expect(r.fit.theta, 'θ (negative binomial)').toBeCloseTo(want.theta, 4);
    if (want.deviance !== undefined)
      expect(r.fit.deviance, 'deviance').toBeCloseTo(want.deviance, 5);
    if (want.zeta)
      for (const [k, v] of Object.entries(want.zeta))
        expect(r.thresholds.find((t) => t.term === k)!.est, k).toBeCloseTo(v, 5);
    expect(r.warnings, r.warnings.join(' | ')).toEqual([]);
    expect(r.lrt).toBeTruthy();
    if (key === 'infert') {
      expect(r.diagnostics.auc).toBeGreaterThan(0.5);
      expect(r.diagnostics.hosmerLemeshow).toBeTruthy();
      expect(r.coefficients[1].ratio).toBeCloseTo(Math.exp(r.coefficients[1].est), 10);
    }
    if (key === 'quine')
      expect(r.formula).toMatch(/Days ~ Sex \+ Sex:Age \+ Sex:Eth \+ Sex:Lrn \+ Sex:Eth:Lrn/);
    expect(r.fit.n).toBe(data.cols[0].length); // every row, for every family (polr has no residuals component)
    if (key === 'clotting') expect(r.lrt!.df).toBe(1); // Gamma: the dispersion parameter is not a tested coefficient
    if (key === 'menarche') {
      expect(r.curves[0].points?.y.length).toBe(data.cols[0].length);
      expect(Math.max(...r.curves[0].points!.y)).toBeLessThanOrEqual(1);
    }
    if (key === 'birthwt')
      expect(r.curves.map((k) => k.x)).toEqual(['age', 'lwt', 'smoke', 'ptd', 'ht', 'ui']); // one partial-effect curve per non-categorical predictor
    if (key === 'housing') expect(r.curves).toEqual([]);
    if (key === 'multinom') expect(r.curves.every((k) => k.probs && !k.points)).toBe(true);
    if (key === 'clotting') {
      expect(r.lrt!.df).toBe(1);
      const b = r.coefficients[1];
      expect(b.ciLow).toBeLessThan(b.est);
      expect(b.p).toBeGreaterThan(0);
    }
    if (key === 'housing')
      expect(r.thresholds.map((t) => t.term)).toEqual(['Low|Medium', 'Medium|High']);
    if (key === 'multinom') expect(r.levels).toEqual({ reference: '0', others: ['1'] });
    const script = await regressionScriptR(data, input);
    const LM = ['attitude', 'swiss', 'duncan', 'prestige'];
    expect(script).toContain(
      key === 'quine'
        ? 'glm.nb('
        : key === 'housing'
          ? 'polr('
          : key === 'multinom'
            ? 'multinom('
            : ['dobson', 'gala'].includes(key)
              ? 'family = poisson'
              : key === 'clotting'
                ? 'family = Gamma'
                : key === 'menarche'
                  ? 'binomial(link = "probit")'
                  : LM.includes(key)
                    ? 'fit <- lm('
                    : 'family = binomial',
    );
    if (key === 'gala') {
      against({
        label: 'Faraway, Extending the Linear Model with R: residual deviance (printed by R)',
        level: 'native',
      });
      expect(r.fit.deviance, 'residual deviance').toBeCloseTo(716.8458, 3);
      expect(r.fit.n).toBe(30);
    } // Faraway: residual deviance 716.85 on 24 df
    if (key === 'prestige') expect(r.formula).toMatch(/log2_income/);
  },
  900_000,
);

// The other links on the same help-page data (scripts/validation/regression_links.R).
const links = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'regression', 'links.json'), 'utf8'),
) as Record<string, Ref>;
async function sameAsLink(id: string, link: string, key: string) {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === id)!;
  const { kind: _k, ...opts } = ex.panel as { kind: 'regression' } & Omit<
    RegressionInput,
    'confidence'
  >;
  const r = await regressionR(await load(ex), { ...opts, link, confidence: 0.95 });
  const want = links[key];
  for (const w of want.coefficients) {
    const mine =
      r.coefficients.find((e) => same(w.term, e.term)) ??
      r.thresholds.find((e) => same(w.term, e.term));
    expect(
      mine,
      `${key}: ${w.term} (have ${r.coefficients.map((e) => e.term).join(', ')})`,
    ).toBeTruthy();
    expect(mine!.est, `${w.term} (${link})`).toBeCloseTo(w.est, 5);
    expect(mine!.se, `SE of ${w.term} (${link})`).toBeCloseTo(w.se, 5);
  }
  for (const [k, v] of Object.entries(want.zeta ?? {}))
    expect(r.thresholds.find((t) => t.term === k)!.est, `${k} (${link})`).toBeCloseTo(v, 5);
  expect(r.fit.logLik, `log-likelihood (${link})`).toBeCloseTo(want.logLik, 5);
  expect(r.fit.aic, `AIC (${link})`).toBeCloseTo(want.aic, 5);
  if (want.deviance !== undefined)
    expect(r.fit.deviance, `deviance (${link})`).toBeCloseTo(want.deviance, 5);
  return r;
}

it('binomial with the complementary log-log link (cloglog) on ?menarche equals glm(binomial("cloglog")) natively', async () => {
  const r = await sameAsLink('mass-menarche', 'cloglog', 'menarche_cloglog');
  expect(
    r.warnings.every((w) => /fitted probabilities numerically 0 or 1/.test(w)),
    r.warnings.join(' | '),
  ).toBe(true); // (as natively)
}, 900_000);

it.each([
  ['probit', 'housing_probit'],
  ['cloglog', 'housing_cloglog'],
])(
  'ordinal with the %s link on ?housing equals polr natively',
  async (link, key) => {
    const r = await sameAsLink('mass-housing', link, key);
    expect(r.warnings, r.warnings.join(' | ')).toEqual([]);
    expect(r.thresholds.map((t) => t.term)).toEqual(['Low|Medium', 'Medium|High']);
  },
  900_000,
);

type PsclRef = {
  coefficients: { term: string; est: number; se: number }[];
  logLik: number;
  aic: number;
  bic: number;
  npar: number;
  theta?: number;
  thetaSe?: number;
  vuong: Record<'raw' | 'aic' | 'bic', number>;
  zeros: number;
  zerosPredicted: number;
  zerosStandard: number;
};
const pscl = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'regression', 'pscl.json'), 'utf8'),
) as Record<string, PsclRef>;
const BIO = ['fem', 'mar', 'kid5', 'phd', 'ment'];
/** pscl's names (count_femWomen, zero_ment) as the card's part and term. */
const psclTerm = (t: string) => ({
  part: t.startsWith('zero_') ? 'zero' : null,
  term: t.replace(/^(count|zero)_/, ''),
});
const PSCL: [string, Partial<RegressionInput>][] = [
  ['zinb2', { family: 'negbin', zeroModel: 'zeroinfl', zeroPart: 'same' }],
  ['zip2', { family: 'poisson', zeroModel: 'zeroinfl', zeroPart: 'same' }],
  ['zinb', { family: 'negbin', zeroModel: 'zeroinfl', zeroPart: 'intercept' }],
  ['hnb1', { family: 'negbin', zeroModel: 'hurdle', zeroPart: 'same' }],
  ['hp1', { family: 'poisson', zeroModel: 'hurdle', zeroPart: 'same' }],
  [
    'hp_own',
    {
      family: 'poisson',
      zeroModel: 'hurdle',
      zeroPart: 'chosen',
      zeroPredictors: ['kid5', 'ment'],
      se: 'HC0',
    },
  ],
  [
    'zinb_own',
    {
      family: 'negbin',
      zeroModel: 'zeroinfl',
      zeroPart: 'chosen',
      zeroPredictors: ['kid5', 'ment'],
      se: 'HC0',
    },
  ],
];
const bioInput = (p: Partial<RegressionInput>): RegressionInput => ({
  outcome: 'art',
  predictors: BIO,
  categorical: [],
  interactions: [],
  family: 'poisson',
  link: 'logit',
  trials: '',
  weights: '',
  se: 'model',
  cluster: '',
  confidence: 0.95,
  ...p,
});

// (pscl stops ~3e-6 short of the maximum at its default tolerance, and webR's floating point differs slightly: 1e-5)
it.each(PSCL)(
  'pscl %s: the zero-inflated and hurdle models reproduce pscl natively (coefficients, SEs, theta, fit, Vuong, zeros; 1e-5)',
  async (key, p) => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'pscl-zinb')!;
    if (key === 'zinb2' || key === 'hnb1') {
      const id = key === 'zinb2' ? 'pscl-zinb' : 'pscl-hurdle',
        e = PACKAGE_EXAMPLES.find((x) => x.id === id)!;
      example(id, { title: e.title, method: 'Regression', packages: ['pscl'], definition: e });
      against({
        label:
          'the help page’s model in desktop R (pscl::zeroinfl / pscl::hurdle, pscl::vuong), scripts/validation/zeroinfl.R',
        script: 'scripts/validation/zeroinfl.R',
        level: 'native',
      });
    }
    const data = await load(ex);
    const input = bioInput(p);
    const r = await regressionR(data, input);
    const want = pscl[key];
    expect(r.coefficients.length).toBe(want.coefficients.length);
    for (const w of want.coefficients) {
      const { part, term } = psclTerm(w.term);
      const mine = r.coefficients.find((e) => (e.part ?? null) === part && term === e.term);
      expect(
        mine,
        `${key}: ${w.term} (have ${r.coefficients.map((e) => `${e.part ?? ''}:${e.term}`).join(', ')})`,
      ).toBeTruthy();
      near(w.term, mine!.est, w.est, 1e-5);
      near(`SE of ${w.term}`, mine!.se, w.se, 1e-5);
      if (term !== '(Intercept)') expect(mine!.ratio).toBeCloseTo(Math.exp(w.est), 6);
    }
    for (const k of ['logLik', 'aic', 'bic'] as const) near(k, r.fit[k], want[k], 1e-5);
    expect(r.fit.npar).toBe(want.npar);
    if (want.theta !== undefined) near('θ', r.fit.theta!, want.theta, 1e-5);
    if (want.thetaSe !== undefined) near('SE of θ', r.fit.thetaSe!, want.thetaSe, 1e-5);
    else expect(r.fit.thetaSe ?? null).toBeNull();
    for (const k of ['raw', 'aic', 'bic'] as const)
      expect(
        Math.abs(r.vuong![k].z - want.vuong[k]) / Math.max(1, Math.abs(want.vuong[k])),
        `Vuong ${k}`,
      ).toBeLessThan(1e-6);
    const v = r.vuong!.raw;
    expect(v.p).toBeCloseTo(v.z > 0 ? 1 - pnorm(v.z) : pnorm(v.z), 6);
    expect(r.fit.zeros).toBe(want.zeros);
    near('predicted zeros', r.fit.zerosPredicted!, want.zerosPredicted, 1e-5);
    near('zeros predicted by the standard model', r.fit.zerosStandard!, want.zerosStandard, 1e-5);
    expect(r.zeroModel).toBe(p.zeroModel);
    expect(r.engine.package).toBe('pscl');
    expect(r.lrt).toBeNull();
    expect(r.warnings, r.warnings.join(' | ')).toEqual([]);
    expect(r.curves.length).toBeGreaterThan(0);
    const script = await regressionScriptR(data, input);
    expect(script).toContain(
      p.zeroModel === 'hurdle'
        ? `fit <- hurdle(art ~ fem + mar + kid5 + phd + ment${p.zeroPart === 'chosen' ? ' | kid5 + ment' : ''}, data = data, dist = "${p.family}", zero.dist = "binomial")`
        : `fit <- zeroinfl(art ~ fem + mar + kid5 + phd + ment${p.zeroPart === 'intercept' ? ' | 1' : p.zeroPart === 'chosen' ? ' | kid5 + ment' : ''}, data = data, dist = "${p.family}")`,
    );
    expect(script).toContain('vuong(fit, std)');
    expect(script).toContain(p.se === 'HC0' ? 'vc <- sandwich(fit)' : 'vc <- vcov(fit)');
  },
  900_000,
);

it('the zero-inflated Poisson written out (Mplus COUNT (i)) agrees with pscl::zeroinfl on the same predictors', async () => {
  const data = await load(PACKAGE_EXAMPLES.find((e) => e.id === 'pscl-zinb')!);
  const own = await regressionR(data, bioInput({ inflated: true }));
  const zip = await regressionR(data, bioInput({ zeroModel: 'zeroinfl', zeroPart: 'same' }));
  const ref = pscl.zip2;
  expect(own.coefficients.length).toBe(zip.coefficients.length);
  // (both maximise the same likelihood: the estimates agree to the optimisers' tolerance, pscl's default reltol about 1.5e-10)
  own.coefficients.forEach((c) => {
    const z = zip.coefficients.find(
      (e) => e.term === c.term && (e.part === 'zero') === (c.part === 'inflation'),
    )!;
    expect(Math.abs(c.est - z.est), c.term).toBeLessThan(1e-5);
    expect(Math.abs(c.se - z.se), `SE of ${c.term}`).toBeLessThan(1e-5);
  });
  near('logLik', own.fit.logLik, ref.logLik, 1e-6);
  expect(own.fit.npar).toBe(ref.npar);
  near('aic', own.fit.aic, ref.aic, 1e-6);
}, 900_000);

// The robust standard errors against sandwich natively (scripts/validation/regression_robust.R; HC0 also by hand there).
const robust = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'regression', 'robust.json'),
    'utf8',
  ),
) as Record<'model' | 'HC0' | 'HC3' | 'cluster', Record<string, number>>;

it.each([
  ['HC0', 'HC0', ''],
  ['HC3', 'HC3', ''],
  ['cluster', 'cluster-robust (by stratum)', 'stratum'],
] as const)(
  '%s standard errors on ?infert equal sandwich natively (1e-6)',
  async (se, label, cluster) => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'datasets-infert')!;
    const r = await regressionR(await load(ex), {
      outcome: 'case',
      predictors: ['spontaneous', 'induced'],
      categorical: [],
      interactions: [],
      family: 'binomial',
      link: 'logit',
      trials: '',
      weights: '',
      se,
      cluster,
      confidence: 0.95,
    });
    for (const [term, want] of Object.entries(robust[se])) {
      const mine = r.coefficients.find((c) => same(term, c.term));
      expect(mine, term).toBeTruthy();
      near(`${label} SE of ${term}`, mine!.se, want, 1e-6);
    }
  },
  900_000,
);

it('robust and cluster-robust standard errors come from sandwich', async () => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'datasets-infert')!;
  const data = await load(ex);
  const base: RegressionInput = {
    outcome: 'case',
    predictors: ['spontaneous', 'induced'],
    categorical: [],
    interactions: [],
    family: 'binomial',
    link: 'logit',
    trials: '',
    weights: '',
    se: 'model',
    cluster: '',
    confidence: 0.95,
  };
  const m = await regressionR(data, base);
  const h = await regressionR(data, { ...base, se: 'HC3' });
  const k = await regressionR(data, { ...base, se: 'cluster', cluster: 'stratum' });
  expect(h.coefficients[1].est).toBeCloseTo(m.coefficients[1].est, 10);
  expect(h.coefficients[1].se).not.toBeCloseTo(m.coefficients[1].se, 4);
  expect(k.coefficients[1].se).not.toBeCloseTo(m.coefficients[1].se, 4);
  expect(await regressionScriptR(data, { ...base, se: 'cluster', cluster: 'stratum' })).toContain(
    'vcovCL(fit, cluster = ~stratum)',
  );
  // HC0 (White, as Mplus MLR): the leverage-free sandwich, never larger than HC3's leverage-inflated one.
  const h0 = await regressionR(data, { ...base, se: 'HC0' });
  expect(h0.se).toBe('HC0');
  h0.coefficients.forEach((c, i) => expect(c.se).toBeLessThan(h.coefficients[i].se));
  expect(await regressionScriptR(data, { ...base, se: 'HC0' })).toContain(
    'vcovHC(fit, type = "HC0")',
  );
  await expect(regressionR(data, { ...base, family: 'multinomial', se: 'HC3' })).rejects.toThrow(
    /model-based or HC0/,
  );
  // Term names map back to the columns' names piece by piece, even when one name is a prefix of another.
  const renamed = {
    ...data,
    names: data.names.map((n) =>
      n === 'spontaneous' ? 'Price (EUR)' : n === 'induced' ? 'Price index' : n,
    ),
  };
  const t = await regressionR(renamed, {
    ...base,
    predictors: ['Price (EUR)', 'Price index'],
    interactions: [['Price (EUR)', 'Price index']],
  });
  expect(t.coefficients.map((e) => e.term)).toEqual([
    '(Intercept)',
    'Price (EUR)',
    'Price index',
    'Price (EUR):Price index',
  ]);
  // A text outcome with two categories in a logistic model: its second level is the event.
  const txt = { ...data, categories: { ...(data.categories ?? {}), case: ['control', 'case'] } };
  const g = await regressionR(txt, base);
  expect(g.coefficients[1].est).toBeCloseTo(m.coefficients[1].est, 10);
  // (its exported script defines ps_labelled, which labels the coded column, so it runs on its own)
  expect(await regressionScriptR(txt, base)).toContain('ps_labelled <- function');
}, 900_000);

it('Gamma: with sandwich standard errors the interval uses z, as coeftest’s test; with its own, t', async () => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'stats-clotting')!;
  const data = await load(ex);
  const base: RegressionInput = {
    outcome: 'lot1',
    predictors: ['log_u'],
    categorical: [],
    interactions: [],
    family: 'gamma',
    link: 'logit',
    trials: '',
    weights: '',
    se: 'HC3',
    cluster: '',
    confidence: 0.95,
  };
  const z = qnorm(0.975);
  for (const se of ['HC3', 'HC0'] as const) {
    const r = await regressionR(data, { ...base, se });
    for (const c of r.coefficients) {
      // (coeftest on a glm: z, normal p-value; the interval on the same quantile)
      expect(c.p, `${se} ${c.term} p`).toBeCloseTo(2 * pnorm(-Math.abs(c.stat)), 12);
      expect(c.ciLow, `${se} ${c.term} lower`).toBeCloseTo(c.est - z * c.se, 12);
      expect(c.ciHigh, `${se} ${c.term} upper`).toBeCloseTo(c.est + z * c.se, 12);
    }
  }
  // its own standard errors: summary()'s t test on the residual df (9 rows, 2 coefficients: df 7), wider than z
  const m = await regressionR(data, { ...base, se: 'model' });
  const slope = m.coefficients[1];
  expect(slope.ciHigh - slope.est).toBeGreaterThan(z * slope.se * 1.1);
}, 900_000);

it('censored from above mirrors censored from below; inflated models give model-based errors too; the scripts run on their own', async () => {
  const d = remoteTestData({ kind: 'mplus', example: '3.2' });
  const neg = { ...d, cols: d.cols.map((c, k) => (d.names[k] === 'y1' ? c.map((v) => -v) : c)) };
  const opts: RegressionInput = {
    outcome: 'y1',
    predictors: ['x1', 'x3'],
    categorical: [],
    interactions: [],
    family: 'censored',
    link: 'logit',
    trials: '',
    weights: '',
    se: 'model',
    cluster: '',
    confidence: 0.95,
  };
  const below = await regressionR(d, opts);
  const above = await regressionR(neg, { ...opts, censoring: 'above' });
  // (y censored below at 0 is −y censored above at 0: the coefficients change sign, everything else is equal)
  below.coefficients.forEach((c, i) => {
    expect(above.coefficients[i].est).toBeCloseTo(-c.est, 6);
    expect(above.coefficients[i].se).toBeCloseTo(c.se, 6);
  });
  expect(above.fit.logLik).toBeCloseTo(below.fit.logLik, 6);
  expect(above.fit.censored).toBe(below.fit.censored);
  expect(above.fit.residualVariance).toBeCloseTo(below.fit.residualVariance!, 6);
  const inf = await regressionR(d, { ...opts, inflated: true });
  expect(inf.coefficients.filter((c) => c.part === 'inflation').length).toBe(3);
  expect(inf.fit.npar).toBe(7);
  expect(inf.warnings).toEqual([]);
  // The tobit is the censored-inflated model without the inflation: the inflated fit is at least as good.
  expect(inf.fit.logLik).toBeGreaterThanOrEqual(below.fit.logLik - 1e-6);
  const s = await regressionScriptR(d, { ...opts, inflated: true, se: 'HC0' });
  expect(s).toContain('ml_fit <- function');
  expect(s).toContain('fit <- ml_fit(ll, start, robust = TRUE)');
  expect(await regressionScriptR(d, opts)).toContain(
    'survreg(Surv(y1, y1 > lim, type = "left") ~ x1 + x3',
  );
}, 900_000);

// Durbin–Watson (lmtest::dwtest) in the diagnostics of a linear model:
// scripts/validation/durbin_watson.R on the help-page models and lmtest's ?growthofmoney.
const dwRef = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'regression', 'durbin_watson.json'),
    'utf8',
  ),
);

it('Durbin–Watson equals lmtest::dwtest (exact p below 100 rows, normal approximation above)', async () => {
  const cases: [string, string][] = [
    ['datasets-attitude', 'attitude'],
    ['datasets-swiss', 'swiss'],
    ['cardata-duncan', 'duncan'],
    ['cardata-prestige', 'prestige'],
  ];
  for (const [id, key] of cases) {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === id)!;
    const { kind: _k, ...opts } = ex.panel as { kind: 'regression' } & Omit<
      RegressionInput,
      'confidence'
    >;
    const r = await regressionR(await load(ex), { ...opts, confidence: 0.95 });
    const dw = r.diagnostics.durbinWatson!;
    const want = dwRef[key];
    // (d and r1 are closed forms; Pan's integral and the normal tail allow 1e-6 between webR and desktop R)
    expect(dw.stat, `${key}: Durbin–Watson d`).toBeCloseTo(want.stat, 8);
    expect(dw.p, `${key}: Durbin–Watson p`).toBeCloseTo(want.p, 6);
    expect(dw.r1, `${key}: lag-1 autocorrelation`).toBeCloseTo(want.r1, 8);
    expect(dw.exact).toBe(want.n < 100);
  }
  // lmtest's own example: ?growthofmoney, dwtest(TG1.TG0 ~ AG0.TG0, data = growthofmoney).
  const raw = await rCall<{ names: string[]; cols: number[][] }>(
    'ps_dataset',
    { package: 'lmtest', name: 'growthofmoney', na: [] },
    'regression',
  );
  const money: Dataset = { names: raw.names, cols: raw.cols.map((c) => Float64Array.from(c)) };
  const input: RegressionInput = {
    family: 'gaussian',
    link: 'identity',
    outcome: 'TG1.TG0',
    predictors: ['AG0.TG0'],
    categorical: [],
    interactions: [],
    trials: '',
    weights: '',
    se: 'model',
    cluster: '',
    confidence: 0.95,
  };
  const r = await regressionR(money, input);
  const want = dwRef.growthofmoney;
  expect(r.diagnostics.durbinWatson!.stat, 'growthofmoney: Durbin–Watson d').toBeCloseTo(
    want.stat,
    8,
  );
  expect(r.diagnostics.durbinWatson!.p, 'growthofmoney: Durbin–Watson p').toBeCloseTo(want.p, 6);
  expect(r.diagnostics.durbinWatson!.r1, 'growthofmoney: lag-1 autocorrelation').toBeCloseTo(
    want.r1,
    8,
  );
  expect(await regressionScriptR(money, input)).toContain('dwtest(fit)');
  // Not for weighted fits (dwtest would refit without the weights) nor other families.
  const w = Float64Array.from(money.cols[0], (_, i) => 1 + i);
  const withWeights: Dataset = { names: [...money.names, 'w'], cols: [...money.cols, w] };
  const weighted = await regressionR(withWeights, { ...input, weights: 'w' });
  expect(weighted.diagnostics.durbinWatson).toBeUndefined();
}, 900_000);

// The linear model's extras (scripts/validation/regression_extras.R on ?swiss): hierarchical blocks against the F test
// written out from residual sums of squares, β against lm on scale()d variables, partial and part correlations
// against ppcor, tolerance against car::vif, case diagnostics against influence.measures.
const extrasRef = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'regression', 'extras.json'),
    'utf8',
  ),
);

it('hierarchical blocks, standardised coefficients, part and partial correlations and case diagnostics equal lm, ppcor, car and influence.measures', async () => {
  const raw = await rCall<{ names: string[]; cols: number[][] }>(
    'ps_dataset',
    { package: 'datasets', name: 'swiss', na: [] },
    'regression',
  );
  const swiss: Dataset = { names: raw.names, cols: raw.cols.map((c) => Float64Array.from(c)) };
  const input: RegressionInput = {
    family: 'gaussian',
    link: 'identity',
    outcome: 'Fertility',
    predictors: ['Agriculture', 'Examination'],
    categorical: [],
    interactions: [],
    trials: '',
    weights: '',
    se: 'model',
    cluster: '',
    confidence: 0.95,
    blocks: [['Education', 'Catholic'], ['Infant.Mortality']],
    caseDiagnostics: true,
  };
  const r = await regressionR(swiss, input);
  const h = extrasRef.hierarchical;
  // (closed forms of one lm fit: 1e-8; F tail probabilities: 1e-10 absolute)
  r.blocks!.forEach((b, i) => {
    expect(b.r2, `block ${i + 1}: R²`).toBeCloseTo(h.r2[i], 8);
    expect(b.r2_change, `block ${i + 1}: ΔR²`).toBeCloseTo(h.r2_change[i], 8);
    expect(b.f_change, `block ${i + 1}: F change`).toBeCloseTo(h.f_change[i], 6);
    expect(b.df1).toBe(h.df1[i]);
    expect(b.df2).toBe(h.df2[i]);
    expect(b.p_change, `block ${i + 1}: p of the change`).toBeCloseTo(h.p_change[i], 10);
  });
  const t = extrasRef.terms;
  expect(r.details!.map((d) => d.term)).toEqual(t.term);
  r.details!.forEach((d, i) => {
    expect(d.beta, `${d.term}: β`).toBeCloseTo(t.beta[i], 8);
    expect(d.zero_order, `${d.term}: zero-order r`).toBeCloseTo(t.zero_order[i], 8);
    expect(d.partial, `${d.term}: partial r (ppcor)`).toBeCloseTo(t.partial[i], 8);
    expect(d.part, `${d.term}: part r (ppcor)`).toBeCloseTo(t.part[i], 8);
    expect(d.tolerance, `${d.term}: tolerance (car::vif)`).toBeCloseTo(t.tolerance[i], 8);
  });
  const k = extrasRef.cases;
  const cs = r.cases!;
  expect(cs.row).toEqual(Array.from({ length: 47 }, (_, i) => i + 1));
  for (const [key, got] of [
    ['standardized', cs.standardized],
    ['studentized', cs.studentized],
    ['leverage', cs.leverage],
    ['cooks', cs.cooks],
  ] as const)
    got.forEach((v, i) => expect(v, `case ${i + 1}: ${key}`).toBeCloseTo(k[key][i], 8));
  cs.dfbetas.forEach((d, j) =>
    d.values.forEach((v, i) =>
      expect(v, `case ${i + 1}: DFBETAS ${d.term}`).toBeCloseTo(k.dfbetas[j][i], 8),
    ),
  );
  const script = await regressionScriptR(swiss, input);
  expect(script).toContain(
    'lm(Fertility ~ Agriculture + Examination + Education + Catholic, data = data)',
  );
  expect(script).toContain('case_dfbetas <- dfbetas(fit)');
  // Rows with a missing value are left out: their row numbers say where the cases belong.
  const holes: Dataset = {
    names: swiss.names,
    cols: swiss.cols.map((c, j) =>
      j === 0 ? Float64Array.from(c, (v, i) => (i === 2 ? NaN : v)) : c,
    ),
  };
  const withHoles = await regressionR(holes, { ...input, blocks: [] });
  expect(withHoles.cases!.row.length).toBe(46);
  expect(withHoles.cases!.row.slice(0, 3)).toEqual([1, 2, 4]);
  expect(withHoles.blocks).toBeUndefined();
  // Not for weighted fits (no standardised details) nor other families.
  const weighted = await regressionR(swiss, { ...input, weights: 'Catholic', blocks: [] });
  expect(weighted.details).toBeUndefined();
  const logit = await regressionR(swiss, {
    ...input,
    family: 'poisson',
    blocks: [['Education']],
    caseDiagnostics: true,
  });
  expect(logit.blocks).toBeUndefined();
  expect(logit.cases).toBeUndefined();
}, 900_000);

it('columns named as R reserved words (TRUE, NULL, if, Inf) are fitted as predictors under the user’s names', async () => {
  // (a column TRUE used to reach the code as lm(y ~ TRUE): an intercept-only model, silently)
  const rows = 80;
  let seed = 11;
  const unif = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const predictors = ['TRUE', 'NULL', 'if', 'Inf'];
  const slopes = [2, -1, 0.5, 1.5];
  const xs = predictors.map(() => Float64Array.from({ length: rows }, () => unif() * 4 - 2));
  const y = Float64Array.from(
    { length: rows },
    (_v, k) => 1 + slopes.reduce((s, b, j) => s + b * xs[j][k], 0) + (unif() - 0.5) * 0.2,
  );
  const data: Dataset = { names: ['y', ...predictors], cols: [y, ...xs] };
  const r = await regressionR(data, {
    outcome: 'y',
    predictors,
    categorical: [],
    interactions: [],
    family: 'gaussian',
    link: 'identity',
    trials: '',
    weights: '',
    se: 'model',
    cluster: '',
    confidence: 0.95,
  });
  for (const [j, name] of predictors.entries()) {
    const c = r.coefficients.find((e) => e.term === name);
    expect(c, `${name} (have ${r.coefficients.map((e) => e.term).join(', ')})`).toBeTruthy();
    expect(c!.est, name).toBeCloseTo(slopes[j], 1);
  }
}, 300_000);

// Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., sections 5.7.2 and 5.7.3: the home-screen
// example tabachnick-ch5-regression (the book's regress.sav, its transforms as computed columns), against the SPSS
// REGRESSION output printed in Tables 5.17 (standard) and 5.20 (sequential: lphyheal, then sstress, then menheal).
it('Tabachnick & Fidell ch. 5: standard and sequential regression of visits to health professionals (Tables 5.17, 5.20)', async () => {
  const id = 'tabachnick-ch5-regression';
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === id)!;
  example(id, { title: ex.title, method: 'Regression', packages: ['stats'], definition: ex });
  against({
    label:
      'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Tables 5.17 and 5.20: the SPSS REGRESSION output printed in the book',
    url: 'https://www.pearson.com/en-gb/subject-catalog/p/using-multivariate-statistics-pearson-new-international-edition/P200000005532/9781292034546',
    level: 'published',
  });
  const data = await load(ex);
  const { kind: _k, ...opts } = ex.panel as { kind: 'regression' } & Omit<
    RegressionInput,
    'confidence'
  >;
  const r = await regressionR(data, { ...opts, confidence: 0.95 });
  const p3 = 0.0005 + 1e-9;
  expect(r.fit.n).toBe(465);
  near('R²', r.fit.r2!, 0.377, p3);
  near('adjusted R²', r.fit.adjR2!, 0.373, p3);
  near('SE of the estimate', r.fit.sigma!, 0.3289, 0.00005 + 1e-9);
  // Table 5.17: B, SE, t, 95% CI; β, zero-order, partial and part correlations
  const B: [string, number, number, number, number, number][] = [
    ['(Intercept)', -0.155, 0.058, -2.661, -0.27, -0.041],
    ['lphyheal', 1.04, 0.087, 11.928, 0.869, 1.211],
    ['menheal', 0.002, 0.004, 0.428, -0.007, 0.011],
    ['sstress', 0.016, 0.003, 4.671, 0.009, 0.022],
  ];
  for (const [term, b, se, t, lo, hi] of B) {
    const c = r.coefficients.find((e) => e.term === term)!;
    near(`B ${term}`, c.est, b, p3);
    near(`SE ${term}`, c.se, se, p3);
    near(`t ${term}`, c.est / c.se, t, p3);
    near(`CI lower ${term}`, c.ciLow, lo, p3);
    near(`CI upper ${term}`, c.ciHigh, hi, p3);
  }
  const D: [string, number, number, number, number][] = [
    ['lphyheal', 0.516, 0.586, 0.486, 0.439],
    ['menheal', 0.019, 0.355, 0.02, 0.016],
    ['sstress', 0.188, 0.359, 0.213, 0.172],
  ];
  for (const [term, beta, zero, partial, part] of D) {
    const d = r.details!.find((e) => e.term === term)!;
    near(`β ${term}`, d.beta, beta, p3);
    near(`zero-order ${term}`, d.zero_order, zero, p3);
    near(`partial ${term}`, d.partial, partial, p3);
    near(`part ${term}`, d.part, part, p3);
  }
  // Table 5.20: R², R² change, F change and its df per block
  const blocks: [number, number, number, number, number][] = [
    [0.343, 0.343, 241.826, 1, 463],
    [0.377, 0.033, 24.772, 1, 462],
    [0.377, 0.0, 0.183, 1, 461],
  ];
  blocks.forEach(([r2, change, f, df1, df2], k) => {
    const b = r.blocks![k];
    near(`R² block ${k + 1}`, b.r2, r2, p3);
    near(`R² change block ${k + 1}`, b.r2_change, change, p3);
    near(`F change block ${k + 1}`, b.f_change, f, p3);
    expect([b.df1, b.df2]).toEqual([df1, df2]);
  });
}, 600_000);

// Tabachnick & Fidell (2013), section 5.6.1.3, Tables 5.10 and 5.11: commonality analysis of the small example
// (Table 5.1, six cases: COMPR on MOTIV, QUAL and GRADE). Table 5.10 prints the R² of every subset; Table 5.11 gives
// the equations of the unique and common parts but substitutes R for R² (.838 − .786 = .052 for MOTIV, where
// R² gives .702 − .618 = .084). Checked: the card's R² of every subset against Table 5.10 (through its parts), and
// each part against Table 5.11's equations evaluated with the printed R² values.
it('commonality analysis: the small example of Tabachnick & Fidell, Tables 5.10 and 5.11 (equations with R²)', async () => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'tabachnick-ch5-commonality')!;
  example(ex.id, { title: ex.title, method: 'Regression', packages: ['stats'], definition: ex });
  against({
    label:
      'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Table 5.1 (data), Table 5.10 (R² of every subset, SPSS) and Table 5.11 (the equations of commonality analysis)',
    level: 'published',
  });
  const data = await load(ex);
  const { kind: _k, ...opts } = ex.panel as { kind: 'regression' } & Omit<
    RegressionInput,
    'confidence'
  >;
  expect(opts.commonality).toBe(true);
  const r = await regressionR(data, { ...opts, confidence: 0.95 });
  // Table 5.10: R² of each subset (M, Q, G = MOTIV, QUAL, GRADE)
  const R2 = { M: 0.344, Q: 0.537, G: 0.563, MQ: 0.641, MG: 0.671, QG: 0.618, MQG: 0.702 };
  // Table 5.11's equations, with R²
  const want: [string[], number][] = [
    [['MOTIV'], R2.MQG - R2.QG],
    [['QUAL'], R2.MQG - R2.MG],
    [['GRADE'], R2.MQG - R2.MQ],
    [['MOTIV', 'QUAL'], R2.MG + R2.QG - R2.G - R2.MQG],
    [['MOTIV', 'GRADE'], R2.MQ + R2.QG - R2.Q - R2.MQG],
    [['QUAL', 'GRADE'], R2.MQ + R2.MG - R2.M - R2.MQG],
    [['MOTIV', 'QUAL', 'GRADE'], R2.M + R2.Q + R2.G - R2.MQ - R2.MG - R2.QG + R2.MQG],
  ];
  const rows = r.commonality!;
  expect(rows.length).toBe(7);
  for (const [set, value] of want) {
    const row = rows.find((x) => x.set.join(',') === set.join(','))!;
    expect(row, set.join(' & ')).toBeTruthy();
    // (each printed R² is rounded to .0005; a part combines 2, 4 or 7 of them)
    near(
      `commonality ${set.join(' & ')}`,
      row.coefficient,
      value,
      0.0005 * [2, 4, 7][set.length - 1] + 1e-9,
    );
  }
  near(
    'parts add up to R²',
    rows.reduce((s, x) => s + x.coefficient, 0),
    R2.MQG,
    0.0005 + 1e-9,
  );
  near('% of R², MOTIV', rows[0].percent, (100 * rows[0].coefficient) / r.fit.r2!, 1e-9);
}, 600_000);

// Tabachnick & Fidell (2013), section 4.2.1, Table 4.8: SPSS REGRESSION of the case number on five variables, run
// for its collinearity diagnostics (COLLIN) and the cases' Mahalanobis distances (OUTLIERS(MAHAL)). The data as the
// book screens them: two univariate outliers deleted, one missing value replaced by the mean (463 women). The
// distances are checked on the Screening card, which computes them for the same variables. (The book's case numbers
// are SPSS's, which keep the filtered cases' numbering; subject numbers identify the two outliers, 137 and 262.)
it('collinearity diagnostics and Mahalanobis distances: Tabachnick & Fidell, Table 4.8 (SPSS REGRESSION)', async () => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'tabachnick-ch4-collinearity')!;
  example(ex.id, { title: ex.title, method: 'Regression', packages: ['stats'], definition: ex });
  against({
    label:
      'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., section 4.2.1, Table 4.8: the SPSS REGRESSION output printed in the book',
    level: 'published',
  });
  const data = await load(ex);
  const { kind: _k, ...opts } = ex.panel as { kind: 'regression' } & Omit<
    RegressionInput,
    'confidence'
  >;
  expect(opts.collinearity).toBe(true);
  const r = await regressionR(data, { ...opts, confidence: 0.95 });
  near('N', r.fit.n!, 463, 0);
  const cd = r.collinearity!;
  expect(cd.terms.length).toBe(6);
  // Eigenvalue, condition index (3 decimals) and the variance proportions (2 decimals), constant first.
  const BOOK: [number, number, number[]][] = [
    [5.656, 1.0, [0.0, 0.0, 0.0, 0.0, 0.0, 0.01]],
    [0.21, 5.193, [0.0, 0.0, 0.0, 0.01, 0.02, 0.92]],
    [0.06, 9.688, [0.0, 0.0, 0.01, 0.29, 0.66, 0.01]],
    [0.043, 11.508, [0.0, 0.03, 0.29, 0.46, 0.16, 0.06]],
    [0.025, 15.113, [0.0, 0.53, 0.41, 0.06, 0.04, 0.0]],
    [0.007, 28.872, [0.99, 0.43, 0.29, 0.18, 0.12, 0.0]],
  ];
  BOOK.forEach(([eig, ci, props], i) => {
    near(`eigenvalue ${i + 1}`, cd.dimensions[i].eigenvalue, eig, 0.0005 + 1e-9);
    near(`condition index ${i + 1}`, cd.dimensions[i].condition, ci, 0.0005 + 1e-9);
    props.forEach((p, j) =>
      near(`proportion ${i + 1}, ${cd.terms[j]}`, cd.dimensions[i].proportions[j], p, 0.005 + 1e-9),
    );
  });
  // Outlier statistics: the ten largest Mahalanobis distances (3 decimals).
  const scr = await screenR(data, opts.predictors, 0.001);
  const d2 = [...scr.cases.d2].sort((a, b) => b - a).slice(0, 10);
  const TOP = [21.837, 20.65, 19.968, 18.499, 18.469, 17.518, 17.373, 17.172, 16.942, 16.723];
  TOP.forEach((v, i) => near(`Mahalanobis ${i + 1}`, d2[i], v, 0.0005 + 1e-9));
  const subno = data.cols[data.names.indexOf('subno')];
  const top2 = [...scr.cases.rows]
    .map((row, i) => ({ row, d: scr.cases.d2[i] }))
    .sort((a, b) => b.d - a.d)
    .slice(0, 2)
    .map((x) => subno[x.row - 1]);
  expect(top2).toEqual([137, 262]);
}, 600_000);

// SAS/STAT User's Guide, PROC LOGISTIC, Example 39.11 (“Complementary Log-Log Model for Interval-Censored Survival
// Times”; Prentice & Gloeckler 1978, Allison 1982): flour beetles at four concentrations by sex, the day each one died
// (14: alive after 13 days), one row per beetle and day at risk, as frequencies. SAS fits LINK=CLOGLOG by
// Newton–Raphson, whose standard errors are the observed information's; glm's are the expected information's.
it('cloglog with observed-information standard errors reproduces SAS PROC LOGISTIC Example 39.11', async () => {
  const deaths = [
    [3, 0, 7, 1, 5, 0, 4, 2],
    [11, 2, 10, 5, 8, 4, 10, 7],
    [10, 4, 11, 11, 11, 6, 8, 15],
    [7, 8, 16, 10, 15, 6, 14, 9],
    [4, 9, 3, 5, 4, 3, 8, 3],
    [3, 3, 2, 1, 2, 1, 2, 4],
    [2, 0, 1, 0, 1, 1, 1, 1],
    [1, 0, 0, 1, 1, 4, 0, 1],
    [0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 1, 1],
    [0, 0, 0, 0, 1, 1, 0, 0],
    [1, 0, 0, 0, 0, 1, 0, 0],
    [1, 0, 0, 0, 0, 1, 0, 0],
    [101, 126, 19, 47, 7, 17, 2, 4],
  ];
  const sexOf = [1, 2, 1, 2, 1, 2, 1, 2];
  const concOf = [0.2, 0.2, 0.32, 0.32, 0.5, 0.5, 0.8, 0.8];
  // frequency of each (group, day, died) row: beetles dying on day t are at risk on days 1..t and die on day t
  const freq = new Map<string, number>();
  const add = (g: number, day: number, y: number, k: number) => {
    const key = `${g},${day},${y}`;
    freq.set(key, (freq.get(key) ?? 0) + k);
  };
  deaths.forEach((row, t) =>
    row.forEach((k, g) => {
      if (!k) return;
      const last = Math.min(t + 1, 13);
      for (let day = 1; day <= last; day++) add(g, day, day === t + 1 ? 1 : 0, k);
    }),
  );
  const rows = [...freq.entries()].map(([key, k]) => [...key.split(',').map(Number), k]);
  const data: Dataset = {
    names: ['died', 'day', 'sex', 'conc', 'freq'],
    cols: [
      Float64Array.from(rows.map((r) => r[2])),
      Float64Array.from(rows.map((r) => r[1])),
      Float64Array.from(rows.map((r) => sexOf[r[0]])),
      Float64Array.from(rows.map((r) => concOf[r[0]])),
      Float64Array.from(rows.map((r) => r[3])),
    ],
  };
  const input: RegressionInput = {
    outcome: 'died',
    predictors: ['day', 'sex', 'conc'],
    categorical: ['day'],
    interactions: [],
    family: 'binomial',
    link: 'cloglog',
    trials: '',
    weights: 'freq',
    se: 'observed',
    cluster: '',
    confidence: 0.95,
  };
  const r = await regressionR(data, input);
  const coef = (t: string) => r.coefficients.find((c) => c.term === t)!;
  // SAS (no intercept, one parameter per day): day1 −3.9314 (.2934), sex −.5651 (.1141), conc 3.0918 (.2288).
  // Here day 1 is the reference level, so the intercept is SAS's day1.
  near('day1 (intercept)', coef('(Intercept)').est, -3.9314, 0.00005);
  near('day1 SE', coef('(Intercept)').se, 0.2934, 0.00005);
  near('sex', coef('sex').est, -0.5651, 0.00005);
  near('sex SE', coef('sex').se, 0.1141, 0.00005);
  near('conc', coef('conc').est, 3.0918, 0.00005);
  near('conc SE', coef('conc').se, 0.2288, 0.00005);
  // The other days: SAS's estimate of day k is the intercept plus day k's contrast.
  const sas = [
    -2.8751, -2.3985, -1.9953, -2.492, -3.106, -3.9704, -3.7917, -5.154, -5.135, -5.1131, -5.1029,
    -5.0951,
  ];
  const int = coef('(Intercept)').est;
  const days = r.coefficients.filter((c) => c.term.startsWith('day'));
  expect(days).toHaveLength(12);
  // (days 11 and 12 differ from SAS in the fourth decimal: SAS's convergence)
  days.forEach((c, i) => near(`day${i + 2}`, int + c.est, sas[i], i >= 9 ? 0.00015 : 0.00005));
  // glm's own (expected-information) errors differ for cloglog: conc .2312.
  const model = await regressionR(data, { ...input, se: 'model' });
  near(
    'expected-information conc SE',
    model.coefficients.find((c) => c.term === 'conc')!.se,
    0.2312,
    0.00005,
  );
  expect(model.coefficients.find((c) => c.term === 'conc')!.est).toBeCloseTo(3.0918, 4);
  // The exported script carries the observed-information lines.
  expect(await regressionScriptR(data, input)).toContain('d2mu <- dmu * (1 - exp(eta))');
}, 900_000);
