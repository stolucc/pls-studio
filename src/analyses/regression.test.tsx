// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { figureOf } from './figureOf';
import { DEFAULT_SETTINGS } from '../model/project';
import {
  isZeroModel,
  regressionPackages,
  regressionRequest,
  zeroOptions,
} from '../rengine/regression';
import { useStore } from '../store';
import {
  drawRegressionModel,
  FAMILIES,
  LINKS,
  parseCuts,
  regressionAnalysis,
  regressionColumns,
  regressionInput,
  regressionModel,
  type RegressionOptions,
} from './regression';
import type { AnalysisCtx } from './types';

const gg = vi.hoisted(() => ({
  file: vi.fn(async (_spec: unknown) => new Blob(['%PDF-'])),
  script: vi.fn(async () => ''),
}));
vi.mock('../figure/ggplot', () => ({ ggplotFile: gg.file, ggplotScript: gg.script }));

const data = {
  names: ['y', 'a', 'b', 'g', 'n', 'w', 'k'],
  cols: Array.from({ length: 7 }, (_, k) => Float64Array.from([k, k + 1, k === 2 ? NaN : k + 2])),
  categories: { g: ['x', 'y', 'z'] },
};
const ctx = (): AnalysisCtx => ({
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
});
const o = (p: Partial<RegressionOptions>): RegressionOptions => ({
  ...regressionAnalysis.defaults(ctx()),
  ...p,
});

describe('regression card', () => {
  it('offers every family as an Add-menu entry, validates options and names what is missing', () => {
    expect(FAMILIES.map(([id]) => id)).toEqual([
      'gaussian',
      'binomial',
      'poisson',
      'negbin',
      'gamma',
      'ordinal',
      'multinomial',
      'censored',
      'survival',
    ]);
    expect(
      regressionAnalysis.entries!.map((e) => e.options(regressionAnalysis.defaults(ctx())).family),
    ).toEqual([
      'gaussian',
      'binomial',
      'poisson',
      'negbin',
      'ordinal',
      'multinomial',
      'censored',
      'survival',
    ]);
    expect(regressionAnalysis.blocked(o({}), ctx())).toMatch(/Choose the outcome/);
    expect(regressionAnalysis.blocked(o({ outcome: 'y' }), ctx())).toMatch(
      /at least one predictor/,
    );
    expect(regressionAnalysis.blocked(o({ outcome: 'y', predictors: ['y'] }), ctx())).toMatch(
      /cannot be a predictor/,
    );
    expect(
      regressionAnalysis.blocked(o({ outcome: 'y', predictors: ['a'], se: 'cluster' }), ctx()),
    ).toMatch(/cluster column/);
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], interactions: [['a', 'nope']] }),
        ctx(),
      ),
    ).toMatch(/nope/);
    expect(
      regressionAnalysis.blocked(o({ outcome: 'y', interactions: [['a', 'b']] }), ctx()),
    ).toBeNull();
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'ordinal', se: 'HC3' }),
        ctx(),
      ),
    ).toMatch(/model-based errors/);
    expect(
      regressionAnalysis.blocked(
        o({
          outcome: 'y',
          predictors: ['a', 'g'],
          family: 'binomial',
          trials: 'n',
          weights: 'w',
          se: 'cluster',
          cluster: 'k',
        }),
        ctx(),
      ),
    ).toBeNull();
    expect(
      regressionAnalysis.parseOptions({
        family: 'logit',
        predictors: ['a', 'a'],
        interactions: [['a'], ['a', 'b'], 'x'],
        se: 'HC2',
        link: 'probit',
      }),
    ).toEqual({
      outcome: '',
      predictors: ['a'],
      categorical: [],
      interactions: [['a', 'b']],
      family: 'gaussian',
      link: 'probit',
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
      plot: '',
    });
    expect(regressionAnalysis.display).toEqual(['plot']);
    // Observed-information standard errors (SAS's Newton–Raphson): binomial models only.
    expect(
      regressionAnalysis.parseOptions({ family: 'binomial', se: 'observed', link: 'cloglog' })?.se,
    ).toBe('observed');
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'poisson', se: 'observed' }),
        ctx(),
      ),
    ).toMatch(/binomial models/);
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'binomial', link: 'cloglog', se: 'observed' }),
        ctx(),
      ),
    ).toBeNull();
    // Gamma: links and the dispersion by maximum likelihood (SAS PROC GENMOD).
    expect(LINKS.gamma.map(([id]) => id)).toEqual(['inverse', 'log', 'identity']);
    expect(regressionAnalysis.parseOptions({ family: 'gamma', dispersion: 'ml' })?.dispersion).toBe(
      'ml',
    );
    expect(regressionAnalysis.parseOptions({ family: 'gamma' })?.dispersion).toBeUndefined();
    // ... and from the deviance (SAS's SCALE=DEVIANCE; McCullagh & Nelder's worked examples)
    expect(
      regressionAnalysis.parseOptions({ family: 'gamma', dispersion: 'deviance' })?.dispersion,
    ).toBe('deviance');
    expect(
      regressionAnalysis.parseOptions({ family: 'gamma', dispersion: 'mean' })?.dispersion,
    ).toBeUndefined();
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'gaussian', dispersion: 'deviance' }),
        ctx(),
      ),
    ).toMatch(/from the deviance is offered for gamma models/);
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'poisson', dispersion: 'ml' }),
        ctx(),
      ),
    ).toMatch(/gamma models/);
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'gamma', link: 'log', dispersion: 'ml' }),
        ctx(),
      ),
    ).toBeNull();
    const gamma = o({ outcome: 'y', predictors: ['a'], family: 'gamma', link: 'log' });
    expect(regressionAnalysis.fingerprint(gamma, ctx())).not.toBe(
      regressionAnalysis.fingerprint({ ...gamma, dispersion: 'ml' }, ctx()),
    );
    expect(regressionAnalysis.fingerprint({ ...gamma, dispersion: 'deviance' }, ctx())).not.toBe(
      regressionAnalysis.fingerprint({ ...gamma, dispersion: 'ml' }, ctx()),
    );
    // Quasi-likelihood (quasipoisson, quasibinomial): Poisson and binomial, model-based SEs only.
    expect(regressionAnalysis.parseOptions({ family: 'poisson', quasi: true })?.quasi).toBe(true);
    expect(
      regressionAnalysis.parseOptions({ family: 'poisson', quasi: 'yes' })?.quasi,
    ).toBeUndefined();
    const pois = o({ outcome: 'y', predictors: ['a'], family: 'poisson', link: 'log' });
    expect(regressionAnalysis.blocked({ ...pois, quasi: true }, ctx())).toBeNull();
    expect(regressionAnalysis.blocked({ ...pois, quasi: true, se: 'HC0' }, ctx())).toMatch(
      /model-based standard errors/,
    );
    expect(
      regressionAnalysis.blocked(
        { ...pois, quasi: true, zeroModel: 'hurdle', zeroPart: 'same' },
        ctx(),
      ),
    ).toMatch(/not a zero or inflated one/);
    expect(regressionAnalysis.blocked({ ...pois, family: 'negbin', quasi: true }, ctx())).toMatch(
      /Poisson and binomial/,
    );
    expect(regressionAnalysis.fingerprint(pois, ctx())).not.toBe(
      regressionAnalysis.fingerprint({ ...pois, quasi: true }, ctx()),
    );
    expect(regressionAnalysis.cardTitle!({ ...pois, quasi: true })).toBe(
      'Poisson (quasi-likelihood): y',
    );
    // NB1 variance function (Cameron & Trivedi 2013): plain negative binomial only, model-based or HC0 SEs.
    expect(
      regressionAnalysis.parseOptions({ family: 'negbin', nbVariance: 'nb1' })?.nbVariance,
    ).toBe('nb1');
    expect(
      regressionAnalysis.parseOptions({ family: 'negbin', nbVariance: 'nb3' })?.nbVariance,
    ).toBeUndefined();
    const nb = o({ outcome: 'y', predictors: ['a'], family: 'negbin', link: 'log' });
    expect(regressionAnalysis.blocked({ ...nb, nbVariance: 'nb1' }, ctx())).toBeNull();
    expect(regressionAnalysis.blocked({ ...nb, nbVariance: 'nb1', se: 'HC0' }, ctx())).toBeNull();
    expect(regressionAnalysis.blocked({ ...nb, nbVariance: 'nb1', se: 'HC3' }, ctx())).toMatch(
      /model-based or HC0/,
    );
    expect(
      regressionAnalysis.blocked(
        { ...nb, nbVariance: 'nb1', zeroModel: 'hurdle', zeroPart: 'same' },
        ctx(),
      ),
    ).toMatch(/not a zero model/);
    expect(regressionAnalysis.blocked({ ...pois, nbVariance: 'nb1' }, ctx())).toMatch(
      /negative binomial models/,
    );
    expect(regressionAnalysis.fingerprint(nb, ctx())).not.toBe(
      regressionAnalysis.fingerprint({ ...nb, nbVariance: 'nb1' }, ctx()),
    );
    expect(regressionAnalysis.cardTitle!({ ...nb, nbVariance: 'nb1' })).toBe(
      'Negative binomial (NB1): y',
    );
    // Expected-information standard errors (SAS's cumulative models): ordinal models only.
    expect(regressionAnalysis.parseOptions({ family: 'ordinal', se: 'expected' })?.se).toBe(
      'expected',
    );
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'binomial', se: 'expected' }),
        ctx(),
      ),
    ).toMatch(/ordinal models/);
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'ordinal', link: 'probit', se: 'expected' }),
        ctx(),
      ),
    ).toBeNull();
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'ordinal', se: 'HC0' }),
        ctx(),
      ),
    ).toMatch(/model-based errors for ordinal/);
    expect(regressionAnalysis.blocked(o({ outcome: 'g', predictors: ['a'] }), ctx())).toMatch(
      /text column/,
    );
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'g', predictors: ['a'], family: 'multinomial' }),
        ctx(),
      ),
    ).toBeNull();
    expect(
      regressionColumns(
        o({
          outcome: 'y',
          predictors: ['a'],
          interactions: [['a', 'b']],
          trials: 'n',
          weights: 'w',
          se: 'model',
          cluster: 'k',
        }),
      ),
    ).toEqual(['y', 'a', 'b', 'n', 'w']);
    expect(regressionAnalysis.cardTitle!(o({ family: 'negbin', outcome: 'y' }))).toBe(
      'Negative binomial: y',
    );
    expect(
      regressionAnalysis.summary(
        o({ family: 'binomial', outcome: 'y', predictors: ['a', 'b'], se: 'HC3' }),
      ),
    ).toBe('logistic / probit · y on a, b · HC3 SEs');
    expect(regressionAnalysis.fingerprint(o({ outcome: 'y', predictors: ['a'] }), ctx())).not.toBe(
      regressionAnalysis.fingerprint(
        o({ outcome: 'y', predictors: ['a'], categorical: ['a'] }),
        ctx(),
      ),
    );
  });
  it('sends the chosen columns with the categories of text columns, missing values as null', () => {
    const r = regressionRequest(
      data,
      regressionInput(
        o({
          outcome: 'y',
          predictors: ['a', 'g'],
          interactions: [['a', 'b']],
          trials: 'n',
          cluster: 'k',
        }),
        ctx(),
      ),
    );
    expect(r.cluster).toBe(''); // (a cluster column counts only with cluster-robust errors)
    expect(r.data.names).toEqual(['y', 'a', 'b', 'g', 'n']);
    expect(r.data.cols[2]).toEqual([2, 3, null]);
    expect(r.categories).toEqual({ g: ['x', 'y', 'z'] });
    expect(r.confidence).toBe(DEFAULT_SETTINGS.confidence);
    expect(() =>
      regressionRequest(
        { names: ['a'], cols: [], moments: { S: [[1]], n: 5 } },
        regressionInput(o({}), ctx()),
      ),
    ).toThrow(/covariance matrix/);
  });
});

describe('censored, inflated, multinomial (reference level) and survival models', () => {
  it('validates their options: HC0 or model-based errors, the status column, no weights where unavailable', () => {
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'multinomial', se: 'HC0' }),
        ctx(),
      ),
    ).toBeNull();
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'multinomial', se: 'HC3' }),
        ctx(),
      ),
    ).toMatch(/model-based or HC0/);
    expect(
      regressionAnalysis.blocked(
        o({
          outcome: 'y',
          predictors: ['a'],
          family: 'poisson',
          inflated: true,
          se: 'cluster',
          cluster: 'k',
        }),
        ctx(),
      ),
    ).toMatch(/model-based or HC0/);
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'poisson', se: 'cluster', cluster: 'k' }),
        ctx(),
      ),
    ).toBeNull();
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'censored', inflated: true, weights: 'w' }),
        ctx(),
      ),
    ).toMatch(/Weights/);
    expect(
      regressionAnalysis.blocked(o({ outcome: 'y', predictors: ['a'], family: 'survival' }), ctx()),
    ).toMatch(/status column/);
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'survival', status: 'y' }),
        ctx(),
      ),
    ).toMatch(/cannot be the survival time/);
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'survival', status: 'n', se: 'HC0' }),
        ctx(),
      ),
    ).toBeNull();
    expect(
      regressionAnalysis.blocked(
        o({ outcome: 'y', predictors: ['a'], family: 'survival', status: 'nope' }),
        ctx(),
      ),
    ).toMatch(/nope/);
  });
  it('keeps the options when set, and only then (earlier projects read as before)', () => {
    const raw = {
      family: 'survival',
      outcome: 't',
      predictors: ['x'],
      status: 'tc',
      statusCensored: true,
      cuts: [3, 1, 2, 2, -1, 'x'],
      censoring: 'above',
      inflated: true,
      reference: 'last',
    };
    expect(regressionAnalysis.parseOptions(raw)).toMatchObject({
      family: 'survival',
      status: 'tc',
      statusCensored: true,
      cuts: [1, 2, 3],
      censoring: 'above',
      inflated: true,
      reference: 'last',
    });
    const plain = regressionAnalysis.parseOptions({
      family: 'censored',
      censoring: 'sideways',
      inflated: 'yes',
      reference: 'middle',
      cuts: [],
    })!;
    for (const k of [
      'censoring',
      'inflated',
      'reference',
      'status',
      'statusCensored',
      'cuts',
      'ties',
    ])
      expect(plain, k).not.toHaveProperty(k);
    expect(regressionAnalysis.parseOptions({ ...raw, ties: 'breslow' })).toMatchObject({
      ties: 'breslow',
    });
    expect(regressionAnalysis.parseOptions({ ...raw, ties: 'average' })).not.toHaveProperty('ties');
    expect(parseCuts('1:3, 5; 7.5 0 -2 x 1')).toEqual([1, 2, 3, 5, 7.5]);
    expect(parseCuts('1:5000')).toEqual([]); // (a range of more than 1000 values is ignored)
    expect(parseCuts('')).toEqual([]);
  });
  it('sends the status column and the cut points of a survival model only, and loads survival only when needed', () => {
    const r = regressionRequest(
      data,
      regressionInput(
        o({
          outcome: 'y',
          predictors: ['a'],
          family: 'survival',
          status: 'n',
          statusCensored: true,
          cuts: [1, 2],
        }),
        ctx(),
      ),
    );
    expect(r.data.names).toEqual(['y', 'a', 'n']);
    expect([r.status, r.cuts, r.statusCensored]).toEqual(['n', [1, 2], true]);
    const g = regressionRequest(
      data,
      regressionInput(o({ outcome: 'y', predictors: ['a'], status: 'n', cuts: [1] }), ctx()),
    );
    expect([g.data.names, g.status, g.cuts]).toEqual([['y', 'a'], '', []]);
    expect(
      regressionColumns(o({ outcome: 'y', predictors: ['a'], family: 'survival', status: 'n' })),
    ).toEqual(['y', 'a', 'n']);
    expect(regressionPackages({ family: 'survival' })).toBe('regressionSurvival');
    // Cox ties: Efron unless chosen; only a Cox model (no cut points) sends another choice.
    const cox = (extra: object) =>
      regressionRequest(
        data,
        regressionInput(
          o({ outcome: 'y', predictors: ['a'], family: 'survival', status: 'n', ...extra }),
          ctx(),
        ),
      ).ties;
    expect(cox({})).toBe('efron');
    expect(cox({ ties: 'breslow' })).toBe('breslow');
    expect(cox({ ties: 'exact' })).toBe('exact');
    expect(cox({ ties: 'breslow', cuts: [1] })).toBe('efron');
    const coxFp = (extra: object) =>
      regressionAnalysis.fingerprint(
        o({ outcome: 'y', predictors: ['a'], family: 'survival', status: 'n', ...extra }),
        ctx(),
      );
    expect(coxFp({ ties: 'breslow' })).not.toBe(coxFp({}));
    expect(coxFp({ ties: 'efron' })).toBe(coxFp({})); // (earlier results keep their fingerprint)
    expect(regressionPackages({ family: 'censored' })).toBe('regressionSurvival');
    expect(regressionPackages({ family: 'censored', inflated: true })).toBe('regression');
    expect(regressionPackages({ family: 'poisson', inflated: true })).toBe('regression');
    const fp = (p: Partial<RegressionOptions>) =>
      regressionAnalysis.fingerprint(o({ outcome: 'y', predictors: ['a'], ...p }), ctx());
    expect(fp({ family: 'multinomial' })).toBe(fp({ family: 'multinomial', reference: 'first' }));
    expect(fp({ family: 'multinomial' })).not.toBe(
      fp({ family: 'multinomial', reference: 'last' }),
    );
    expect(fp({ family: 'poisson' })).not.toBe(fp({ family: 'poisson', inflated: true }));
    expect(fp({ family: 'survival', status: 'n' })).not.toBe(
      fp({ family: 'survival', status: 'n', cuts: [1] }),
    );
  });
  it('shows the inflation and the baseline hazards in their own tables, and the residual variance', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const row = (term: string, part?: 'inflation' | 'baseline') => ({
      term,
      part: part ?? null,
      est: 1,
      se: 0.1,
      stat: 10,
      p: 0,
      ciLow: 0.8,
      ciHigh: 1.2,
    });
    const res = (family: string, coefficients: unknown[], fit: object = {}) => ({
      family,
      link: 'logit',
      formula: 'y ~ a',
      se: 'HC0',
      coefficients,
      thresholds: [],
      levels: null,
      fit: { n: 10, logLik: -5, aic: 14, bic: 15, npar: 3, ...fit },
      lrt: null,
      diagnostics: {},
      curves: [],
      warnings: [],
      engine: { package: 'survival', version: '3.8' },
      input: regressionInput(o({ outcome: 'y', predictors: ['a'] }), ctx()),
    });
    const html = (r: unknown) =>
      renderToStaticMarkup(
        <regressionAnalysis.View
          result={r as never}
          options={o({ outcome: 'y', predictors: ['a'] })}
          current
        />,
      );
    const cens = html(
      res('censored', [row('a'), row('a', 'inflation')], {
        residualVariance: 1.156,
        residualVarianceSe: 0.155,
        censored: 4,
      }),
    );
    expect(cens).toContain('Inflation (logistic model for the extra values)');
    expect(cens).toContain('Residual variance');
    expect(cens).toContain('1.156');
    const surv = html(res('survival', [row('a'), row('[0, 1)', 'baseline')], { events: 7 }));
    expect(surv).toContain('Baseline hazard by interval');
    expect(surv).toContain('[0, 1)');
    expect(surv).toContain('Events');
  });

  it('ordinal models: profile-likelihood intervals when chosen, the term tests and the score test of equal slopes', async () => {
    // the option: kept only for 'profile', sent as set, part of the fingerprint only then
    expect(
      regressionAnalysis.parseOptions({ family: 'ordinal', ciMethod: 'profile' })?.ciMethod,
    ).toBe('profile');
    expect(
      regressionAnalysis.parseOptions({ family: 'ordinal', ciMethod: 'x' })?.ciMethod,
    ).toBeUndefined();
    const ord = o({ outcome: 'y', predictors: ['a'], family: 'ordinal', link: 'logistic' });
    expect(regressionInput({ ...ord, ciMethod: 'profile' }, ctx()).ciMethod).toBe('profile');
    expect(regressionAnalysis.fingerprint(ord, ctx())).not.toBe(
      regressionAnalysis.fingerprint({ ...ord, ciMethod: 'profile' }, ctx()),
    );
    const lin = o({ outcome: 'y', predictors: ['a'] });
    expect(regressionAnalysis.fingerprint(lin, ctx())).toBe(
      regressionAnalysis.fingerprint({ ...lin, ciMethod: 'profile' }, ctx()),
    );
    const { renderToStaticMarkup } = await import('react-dom/server');
    const row = (term: string) => ({
      term,
      part: null,
      est: 0.3,
      se: 0.1,
      stat: 3,
      p: 0.01,
      ciLow: 0.1,
      ciHigh: 0.6,
    });
    const result = (extra: object) => ({
      family: 'ordinal',
      link: 'logistic',
      formula: 'y ~ a',
      se: 'model',
      coefficients: [row('a')],
      thresholds: [row('1|2'), row('2|3')],
      levels: null,
      fit: { n: 40, logLik: -50, aic: 109, bic: 115, npar: 5 },
      lrt: null,
      diagnostics: {},
      curves: [],
      warnings: [],
      engine: { package: 'MASS', version: '7.3' },
      input: regressionInput(ord, ctx()),
      ...extra,
    });
    const html = (r: unknown) =>
      renderToStaticMarkup(<regressionAnalysis.View result={r as never} options={ord} current />);
    const now = html(
      result({
        ciMethod: 'profile',
        termTests: [{ term: 'a', df: 1, stat: 7.7765, p: 0.0053 }],
        equalSlopes: { stat: 2.3256, df: 4, p: 0.6761 },
      }),
    );
    expect(now).toContain('Likelihood-ratio and score tests');
    expect(now).toContain('Equal slopes (proportional odds), score test');
    expect(now).toContain('2.3256');
    expect(now).toContain('Wald intervals: polr profiles the coefficients only.');
    // a result from before the tests: no table
    expect(html(result({}))).not.toContain('Likelihood-ratio and score tests');
  });
});

describe('regression view', () => {
  it('renders a result stored by the previous version (one curve) and by this one (curves)', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const base = {
      family: 'gaussian' as const,
      link: 'logit',
      formula: 'y ~ a',
      se: 'model',
      coefficients: [
        { term: '(Intercept)', est: 1, se: 0.1, stat: 10, p: 0, ciLow: 0.8, ciHigh: 1.2 },
        { term: 'a', est: 2, se: 0.2, stat: 10, p: 0, ciLow: 1.6, ciHigh: 2.4 },
      ],
      thresholds: [],
      levels: null,
      fit: { n: 10, logLik: -5, aic: 14, bic: 15, npar: 3, r2: 0.5, adjR2: 0.4 },
      lrt: { stat: 3, df: 1, p: 0.08 },
      diagnostics: {},
      warnings: [],
      engine: { package: 'stats', version: '4.6' },
      input: regressionInput(o({ outcome: 'y', predictors: ['a'] }), ctx()),
    };
    const curve = { x: 'a', grid: [0, 1], y: [1, 3], points: { x: [0, 1], y: [1, 3] } };
    const html = (r: unknown) =>
      renderToStaticMarkup(
        <regressionAnalysis.View
          result={r as never}
          options={o({ outcome: 'y', predictors: ['a'] })}
          current
        />,
      );
    expect(html({ ...base, curves: [curve] })).toContain('Partial effect of a');
    expect(html({ ...base, curve })).toContain('Partial effect of a'); // the previous shape
    expect(html({ ...base, curve: null })).not.toContain('Partial effect');
    // Binary logistic: Cox & Snell's and Nagelkerke's R² beside McFadden's, when the result has them.
    const logit = {
      ...base,
      family: 'binomial',
      fit: { ...base.fit, r2: undefined, adjR2: undefined },
    };
    const withR2 = html({
      ...logit,
      lrt: { stat: 2.71, df: 3, p: 0.44, pseudoR2: 0.134, coxSnellR2: 0.165, nagelkerkeR2: 0.223 },
    });
    expect(withR2).toContain('R² (Cox &amp; Snell)');
    expect(withR2).toContain('R² (Nagelkerke)');
    expect(withR2).toContain('Pseudo R² (McFadden)');
    expect(html({ ...logit, lrt: { stat: 2.71, df: 3, p: 0.44, pseudoR2: 0.134 } })).not.toContain(
      'Nagelkerke',
    );
    // (a curve has a panel for the chart themes; a multinomial model keys its levels inside the SVG)
    const svgOf = (h: string) => {
      const from = h.indexOf('aria-label="Fitted curve"');
      return h.slice(from, h.indexOf('</svg>', from));
    };
    const single = svgOf(html({ ...base, curves: [curve] }));
    expect(single).toContain('class="plot-panel"');
    expect(single).not.toContain('aria-label="Legend"');
    const multinomial = svgOf(
      html({
        ...base,
        family: 'multinomial',
        curves: [
          {
            x: 'a',
            grid: [0, 1],
            levels: ['low', 'mid', 'high'],
            probs: [
              [0.6, 0.2],
              [0.3, 0.3],
              [0.1, 0.5],
            ],
          },
        ],
      }),
    );
    expect(multinomial).toContain('aria-label="Legend"');
    for (const level of ['low', 'mid', 'high']) expect(multinomial).toContain(`>${level}</text>`);
    expect(html(base)).toContain('Coefficients');
    expect(html(base)).not.toContain('Durbin');
    const dw = { stat: 1.45, p: 0.011, exact: true, r1: 0.21 };
    const withDw = html({ ...base, curves: [], diagnostics: { durbinWatson: dw } });
    expect(withDw).toContain('Durbin–Watson d');
    expect(withDw).toContain('positive autocorrelation; exact (Pan)');
    expect(withDw).toContain('Lag-1 autocorrelation of the residuals');
    expect(
      html({ ...base, curves: [], diagnostics: { durbinWatson: { ...dw, exact: false } } }),
    ).toContain('normal approximation');
    // (ggplot2: the fitted line, or each level's probability under the level's name)
    const view = (r: unknown) => (
      <regressionAnalysis.View
        result={r as never}
        options={o({ outcome: 'y', predictors: ['a'] })}
        current
      />
    );
    const fitted = await figureOf(view({ ...base, curves: [curve] }), 'Fitted curve', gg.file);
    expect(fitted.layers.some((l) => l.geom === 'line' && !l.series)).toBe(true);
    expect(fitted.x.title).toBe('a');
    const levels = await figureOf(
      view({
        ...base,
        family: 'multinomial',
        curves: [
          {
            x: 'a',
            grid: [0, 1],
            levels: ['low', 'mid', 'high'],
            probs: [
              [0.6, 0.2],
              [0.3, 0.3],
              [0.1, 0.5],
            ],
          },
        ],
      }),
      'Fitted curve',
      gg.file,
    );
    expect(levels.layers.map((l) => l.series)).toEqual(['low', 'mid', 'high']);
    expect(levels.y.limits).toEqual([0, 1]);
  });
});

describe('a linear regression drawn as a path model', () => {
  it('maps the predictors to observed covariates and the outcome to a single indicator, one path each', () => {
    const m = regressionModel(
      o({ outcome: 'y', predictors: ['a', 'b'], se: 'cluster', cluster: 'k' }),
    );
    expect(typeof m).toBe('object');
    const model = m as Exclude<typeof m, string>;
    expect(model.constructs.map((c) => [c.name, c.indicators, !!c.covariate])).toEqual([
      ['a', ['a'], true],
      ['b', ['b'], true],
      ['y', ['y'], false],
    ]);
    expect(
      model.paths.map((p) => [
        model.constructs.find((c) => c.id === p.from)!.name,
        model.constructs.find((c) => c.id === p.to)!.name,
      ]),
    ).toEqual([
      ['a', 'y'],
      ['b', 'y'],
    ]);
    expect(model.cluster).toBe('k');
    expect(model.constructs.map((c) => c.y)).toEqual([-90, 90, 0]);
  });
  it('says why another specification cannot be drawn', () => {
    expect(regressionModel(o({ outcome: 'y', predictors: ['a'], family: 'binomial' }))).toMatch(
      /Only a linear regression/,
    );
    expect(
      regressionModel(o({ outcome: 'y', predictors: ['a', 'g'], categorical: ['g'] })),
    ).toMatch(/dummy variables/);
    expect(
      regressionModel(o({ outcome: 'y', predictors: ['a'], interactions: [['a', 'b']] })),
    ).toMatch(/moderation arrow/);
    expect(regressionModel(o({ outcome: 'y', predictors: ['a'], weights: 'w' }))).toMatch(
      /sampling weights/,
    );
    expect(regressionModel(o({ outcome: 'y', predictors: [] }))).toMatch(/at least one predictor/);
  });
  it('replaces the diagram, switches to CB-SEM with ML and opens the Model tab', async () => {
    const s = useStore.getState();
    s.newProject();
    useStore.setState({ toasts: [] });
    s.setData(data, { fileName: 'd.csv', rows: 3, missingCells: 1, excluded: [] });
    s.setSettings({ method: 'pls' });
    expect(await drawRegressionModel(o({ outcome: 'y', predictors: ['a', 'b'] }))).toBe(true);
    const st = useStore.getState();
    expect(st.settings).toMatchObject({ method: 'cbsem', estimator: 'ML' });
    expect(st.workspace).toBe('model');
    expect(st.model.constructs.map((c) => c.name)).toEqual(['a', 'b', 'y']);
    expect(st.model.paths.length).toBe(2);
    expect(st.toasts.at(-1)!.text).toMatch(/as a path model/);
    expect(
      await drawRegressionModel(o({ outcome: 'y', predictors: ['a'], family: 'poisson' })),
    ).toBe(false);
    expect(st.model.constructs.length).toBe(3);
  });
});

describe('regression with a random slope (one level, Mplus TYPE = RANDOM)', () => {
  it('reads the option from files only when set, says when it cannot run, keeps it out of path models and the fingerprint of others', () => {
    expect(regressionAnalysis.parseOptions({ outcome: 'y', predictors: ['a'] })).not.toHaveProperty(
      'randomSlope',
    );
    expect(
      regressionAnalysis.parseOptions({ outcome: 'y', predictors: ['a'], randomSlope: 'a' }),
    ).toMatchObject({ randomSlope: 'a' });
    const rs = o({
      outcome: 'y',
      predictors: ['a', 'b'],
      interactions: [['a', 'b']],
      randomSlope: 'a',
      se: 'HC0',
    });
    expect(regressionAnalysis.blocked(rs, ctx())).toBeNull();
    expect(regressionAnalysis.blocked({ ...rs, randomSlope: 'n' }, ctx())).toMatch(
      /must be one of the predictors/,
    );
    expect(regressionAnalysis.blocked({ ...rs, categorical: ['a'] }, ctx())).toMatch(
      /numeric predictor/,
    );
    expect(regressionAnalysis.blocked({ ...rs, weights: 'w' }, ctx())).toMatch(
      /Weights are not available/,
    );
    expect(regressionAnalysis.blocked({ ...rs, se: 'HC3' }, ctx())).toMatch(/model-based or HC0/);
    // (another family ignores it)
    expect(regressionAnalysis.blocked({ ...rs, family: 'poisson' }, ctx())).toBeNull();
    expect(regressionModel(rs)).toMatch(/random slope/);
    expect(regressionAnalysis.fingerprint(rs, ctx())).not.toBe(
      regressionAnalysis.fingerprint({ ...rs, randomSlope: undefined }, ctx()),
    );
    expect(regressionAnalysis.fingerprint(o({ outcome: 'y', predictors: ['a'] }), ctx())).toBe(
      regressionAnalysis.fingerprint(
        o({ outcome: 'y', predictors: ['a'], family: 'gaussian' }),
        ctx(),
      ),
    );
    expect(regressionAnalysis.summary(rs)).toBe(
      'linear (gaussian) · y on a, b · random slope of a · HC0 SEs',
    );
    expect(regressionRequest(data, regressionInput(rs, ctx()))).toMatchObject({ randomSlope: 'a' });
  });
  it('shows the variances and the covariance of the random slope in their own table', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const row = (term: string, part: 'random' | null = null) => ({
      term,
      part,
      est: 0.85,
      se: 0.078,
      stat: 10,
      p: 0,
      ciLow: 0.7,
      ciHigh: 1,
    });
    const rs = o({ outcome: 'y', predictors: ['a'], randomSlope: 'a' });
    const r = {
      family: 'gaussian',
      link: 'identity',
      formula: 'y ~ a',
      se: 'HC0',
      coefficients: [
        row('a'),
        row('Residual variance', 'random'),
        row('Variance of the slope of a', 'random'),
      ],
      thresholds: [],
      levels: null,
      fit: { n: 10, logLik: -5, aic: 14, bic: 15, npar: 4 },
      lrt: null,
      diagnostics: {},
      curves: [],
      warnings: [],
      engine: { package: 'stats', version: '4.6' },
      input: regressionInput(rs, ctx()),
    };
    const html = renderToStaticMarkup(
      <regressionAnalysis.View result={r as never} options={rs} current />,
    );
    expect(html).toContain('Random slope of a: variances and covariance');
    expect(html).toContain('Variance of the slope of a');
  });

  it('the bootstrap note names what was resampled', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const row = (term: string) => ({
      term,
      part: null,
      est: 1,
      se: 0.1,
      stat: 10,
      p: 0,
      ciLow: 0.8,
      ciHigh: 1.2,
    });
    const rs = o({ outcome: 'y', predictors: ['a'] });
    const boot = (residuals: boolean) => ({
      family: 'gaussian',
      link: 'identity',
      formula: 'y ~ a',
      se: 'model',
      coefficients: [row('a')],
      thresholds: [],
      levels: null,
      fit: { n: 10, logLik: -5, aic: 14, bic: 15, npar: 3 },
      lrt: null,
      diagnostics: {},
      curves: [],
      bootstrap: {
        resamples: 200,
        seed: 1,
        ...(residuals ? { residuals: true } : {}),
        rows: [
          {
            term: 'a',
            estimate: 1,
            se: 0.1,
            percLow: 0.8,
            percHigh: 1.2,
            bcaLow: 0.8,
            bcaHigh: 1.2,
          },
        ],
      },
      warnings: [],
      engine: { package: 'stats', version: '4.6' },
      input: regressionInput(rs, ctx()),
    });
    const html = (x: boolean) =>
      renderToStaticMarkup(
        <regressionAnalysis.View result={boot(x) as never} options={rs} current />,
      );
    expect(html(false)).toContain('cases resampled');
    expect(html(true)).toContain('residuals resampled onto the fitted values');
  });
});

describe('zero-inflated and hurdle count models (pscl)', () => {
  const zo = (p: Partial<RegressionOptions>) =>
    o({
      outcome: 'y',
      predictors: ['a'],
      family: 'negbin',
      zeroModel: 'zeroinfl',
      zeroPart: 'same',
      ...p,
    });
  it('applies to Poisson and negative binomial counts only, not with the zero-inflated Poisson written out', () => {
    expect(isZeroModel({ family: 'negbin', zeroModel: 'hurdle' })).toBe(true);
    expect(isZeroModel({ family: 'poisson', zeroModel: 'zeroinfl' })).toBe(true);
    expect(isZeroModel({ family: 'gaussian', zeroModel: 'zeroinfl' })).toBe(false);
    expect(isZeroModel({ family: 'poisson', zeroModel: 'zeroinfl', inflated: true })).toBe(false);
    expect(regressionPackages({ family: 'negbin', zeroModel: 'hurdle' })).toBe('pscl');
    expect(regressionPackages({ family: 'poisson', zeroModel: 'zeroinfl', inflated: true })).toBe(
      'regression',
    );
    expect(regressionPackages({ family: 'binomial', zeroModel: 'zeroinfl' })).toBe('regression');
    expect(
      regressionAnalysis
        .entries!.find((e) => /hurdle/.test(e.title))!
        .options(regressionAnalysis.defaults(ctx())),
    ).toMatchObject({ family: 'negbin', zeroModel: 'zeroinfl', zeroPart: 'same' });
  });
  it('sends the zero part (same, intercept or its own predictors) only when a zero model applies', () => {
    const r = regressionRequest(
      data,
      regressionInput(zo({ zeroPart: 'chosen', zeroPredictors: ['b', 'g'] }), ctx()),
    );
    expect(r.data.names).toEqual(['y', 'a', 'b', 'g']);
    expect([r.zeroModel, r.zeroPart, r.zeroPredictors]).toEqual(['zeroinfl', 'chosen', ['b', 'g']]);
    expect(r.categories).toEqual({ g: ['x', 'y', 'z'] });
    const same = regressionRequest(data, regressionInput(zo({ zeroPredictors: ['b'] }), ctx()));
    expect(same.data.names).toEqual(['y', 'a']);
    expect(same).not.toHaveProperty('zeroPredictors');
    const off = regressionRequest(
      data,
      regressionInput(zo({ family: 'gaussian', zeroPart: 'chosen', zeroPredictors: ['b'] }), ctx()),
    );
    for (const k of ['zeroModel', 'zeroPart', 'zeroPredictors'])
      expect(off, k).not.toHaveProperty(k);
    expect(off.data.names).toEqual(['y', 'a']);
    expect(zeroOptions({ ...regressionInput(zo({ zeroPart: undefined }), ctx()) })).toEqual({
      zeroModel: 'zeroinfl',
      zeroPart: 'same',
    });
    expect(regressionColumns(zo({ zeroPart: 'chosen', zeroPredictors: ['b'] }))).toEqual([
      'y',
      'a',
      'b',
    ]);
    expect(regressionColumns(zo({ zeroPart: 'intercept', zeroPredictors: ['b'] }))).toEqual([
      'y',
      'a',
    ]);
  });
  it('blocks weights, cluster and HC3 errors, a missing or circular zero part, and names missing zero predictors', () => {
    expect(regressionAnalysis.blocked(zo({}), ctx())).toBeNull();
    expect(regressionAnalysis.blocked(zo({ se: 'HC0' }), ctx())).toBeNull();
    expect(regressionAnalysis.blocked(zo({ se: 'HC3' }), ctx())).toMatch(/model-based or HC0/);
    expect(regressionAnalysis.blocked(zo({ se: 'cluster', cluster: 'k' }), ctx())).toMatch(
      /model-based or HC0/,
    );
    expect(regressionAnalysis.blocked(zo({ weights: 'w' }), ctx())).toMatch(/Weights/);
    expect(regressionAnalysis.blocked(zo({ zeroPart: 'chosen' }), ctx())).toMatch(
      /predictors of the zero part/,
    );
    expect(
      regressionAnalysis.blocked(zo({ zeroPart: 'chosen', zeroPredictors: ['y'] }), ctx()),
    ).toMatch(/cannot be a predictor/);
    expect(
      regressionAnalysis.blocked(zo({ zeroPart: 'chosen', zeroPredictors: ['nope'] }), ctx()),
    ).toMatch(/nope/);
    // (the zero predictors of an unused zero part are not checked)
    expect(
      regressionAnalysis.blocked(zo({ zeroPart: 'same', zeroPredictors: ['nope'] }), ctx()),
    ).toBeNull();
  });
  it('parses the zero model strictly and keeps earlier fingerprints', () => {
    expect(
      regressionAnalysis.parseOptions({
        family: 'poisson',
        zeroModel: 'hurdle',
        zeroPart: 'chosen',
        zeroPredictors: ['b', 'b', 7],
      }),
    ).toMatchObject({ zeroModel: 'hurdle', zeroPart: 'chosen', zeroPredictors: ['b'] });
    expect(
      regressionAnalysis.parseOptions({
        family: 'poisson',
        zeroModel: 'hurdle',
        zeroPart: 'other',
      }),
    ).toMatchObject({ zeroModel: 'hurdle', zeroPart: 'same' });
    const bad = regressionAnalysis.parseOptions({
      family: 'poisson',
      zeroModel: 'tobit',
      zeroPart: 'chosen',
      zeroPredictors: ['b'],
    })!;
    for (const k of ['zeroModel', 'zeroPart', 'zeroPredictors'])
      expect(bad, k).not.toHaveProperty(k);
    const fp = (p: Partial<RegressionOptions>) =>
      regressionAnalysis.fingerprint(o({ outcome: 'y', predictors: ['a'], ...p }), ctx());
    expect(fp({ family: 'gaussian' })).toBe(fp({ family: 'gaussian', zeroModel: 'zeroinfl' })); // (a zero model does not apply there)
    expect(fp({ family: 'negbin' })).not.toBe(fp({ family: 'negbin', zeroModel: 'zeroinfl' }));
    expect(fp({ family: 'negbin', zeroModel: 'zeroinfl' })).not.toBe(
      fp({ family: 'negbin', zeroModel: 'hurdle' }),
    );
    expect(fp({ family: 'negbin', zeroModel: 'zeroinfl' })).not.toBe(
      fp({ family: 'negbin', zeroModel: 'zeroinfl', zeroPart: 'intercept' }),
    );
    expect(regressionAnalysis.cardTitle!(zo({ zeroModel: 'hurdle' }))).toBe(
      'Hurdle negative binomial: y',
    );
    expect(
      regressionAnalysis.summary(zo({ zeroPart: 'chosen', zeroPredictors: ['b'], se: 'HC0' })),
    ).toBe('zero-inflated negative binomial · y on a | b · HC0 SEs');
    expect(regressionAnalysis.summary(zo({ zeroPart: 'intercept' }))).toBe(
      'zero-inflated negative binomial · y on a | 1',
    );
  });
  it('shows the count and zero parts, Vuong’s test and the predicted zeros', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const row = (term: string, part?: 'zero') => ({
      term,
      part: part ?? null,
      est: 0.5,
      se: 0.1,
      stat: 5,
      p: 0,
      ciLow: 0.3,
      ciHigh: 0.7,
      ratio: Math.exp(0.5),
    });
    const r = (zeroModel: 'zeroinfl' | 'hurdle') => ({
      family: 'negbin',
      link: 'logit',
      formula: 'y ~ a | a',
      se: 'model',
      zeroModel,
      coefficients: [row('a'), row('a', 'zero')],
      thresholds: [],
      levels: null,
      fit: {
        n: 10,
        logLik: -5,
        aic: 14,
        bic: 15,
        npar: 5,
        theta: 2.65,
        thetaSe: 0.36,
        zeros: 4,
        zerosPredicted: 4.2,
        zerosStandard: 3.1,
      },
      lrt: null,
      vuong: {
        raw: { z: 2.24, p: 0.0125 },
        aic: { z: 1.02, p: 0.155 },
        bic: { z: -1.94, p: 0.026 },
      },
      diagnostics: {},
      curves: [],
      warnings: [],
      engine: { package: 'pscl', version: '1.5.9' },
      input: regressionInput(zo({}), ctx()),
    });
    const html = (x: unknown) =>
      renderToStaticMarkup(
        <regressionAnalysis.View result={x as never} options={zo({})} current />,
      );
    const zi = html(r('zeroinfl'));
    for (const t of [
      'Count part (negative binomial, log link)',
      'Zero inflation (logit model for a structural zero)',
      'Vuong’s test against the standard negative binomial model',
      'BIC-corrected',
      'the zero-inflated model',
      'the standard negative binomial model',
      'Zeros predicted',
      '4.2',
      'θ',
      'Odds ratio',
    ])
      expect(zi, t).toContain(t);
    const h = html(r('hurdle'));
    expect(h).toContain('Count part (zero-truncated negative binomial, log link)');
    expect(h).toContain('Zero hurdle (logit model for a count above zero)');
    expect(h).toContain('the hurdle model');
  });
});
