// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { IccTestTable, lmmAnalysis as t, lmmLayout, lmmRequestOptions, LmmView } from './lmm';
import { lmmColumns, lmmRequest, type LmmInput, type LmmResult } from '../rengine/mixed';
import type { AnalysisCtx } from './types';

const col = (...v: number[]) => Float64Array.from(v);
const data = {
  names: ['y', 'g', 'x', 'w'],
  cols: [col(1, 2, 3, 4), col(1, 1, 2, 2), col(0, 1, 0, 1), col(3, 3, 3, 3)],
};
const ctx = (over: Partial<AnalysisCtx> = {}): AnalysisCtx => ({
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
  ...over,
});
const o = { ...t.defaults(ctx()), outcome: 'y', cluster: 'g', predictors: ['x'], slopes: ['x'] };

describe('multilevel regression card', () => {
  it('validates options from files: random slopes only for predictors', () => {
    expect(
      t.parseOptions({
        outcome: 'y',
        cluster: 'g',
        predictors: ['x'],
        slopes: ['x', 'w'],
        center: 'group',
        estimation: 'ML',
      }),
    ).toEqual({
      outcome: 'y',
      cluster: 'g',
      predictors: ['x'],
      slopes: ['x'],
      center: 'none',
      estimation: 'ML',
    });
    expect(t.parseOptions(null)).toBeNull();
  });

  it('says why it cannot run', () => {
    expect(t.blocked(o, ctx())).toBeNull();
    expect(t.blocked({ ...o, cluster: '' }, ctx())).toBe(
      'Choose the outcome and the cluster column.',
    );
    expect(t.blocked({ ...o, predictors: ['g'] }, ctx())).toContain('must be different');
    expect(t.blocked({ ...o, predictors: ['q'] }, ctx())).toBe('Not in the data: q.');
    expect(t.blocked(o, ctx({ data: null }))).toContain('needs raw data');
  });

  it('is stale when its columns change, not others', () => {
    const f = t.fingerprint(o, ctx());
    expect(
      t.fingerprint(
        o,
        ctx({ data: { ...data, cols: [...data.cols.slice(0, 3), col(9, 9, 9, 9)] } }),
      ),
    ).toBe(f);
    expect(
      t.fingerprint(
        o,
        ctx({ data: { ...data, cols: [data.cols[0], col(1, 2, 2, 2), ...data.cols.slice(2)] } }),
      ),
    ).not.toBe(f);
  });

  it('keeps older saved options unchanged: no further options appear, and the request is the old one', () => {
    const old = {
      outcome: 'y',
      cluster: 'g',
      predictors: ['x'],
      slopes: ['x'],
      center: 'none',
      estimation: 'REML',
    };
    expect(t.parseOptions(old)).toEqual(old);
    expect(lmmRequestOptions(t.parseOptions(old)!)).toEqual(old);
    expect(Object.keys(lmmRequest(data, t.parseOptions(old)!)).sort()).toEqual([
      'center',
      'cluster',
      'data',
      'estimation',
      'outcome',
      'predictors',
      'slopes',
    ]);
    expect(lmmRequest(data, o).data.names).toEqual(['y', 'g', 'x']);
    // (empty further options are left out of the request too)
    expect(
      lmmRequestOptions({ ...o, interactions: [], levels: [], independent: [], outcomes: [] }),
    ).toEqual(o);
  });

  it('reads the further options from files: wide data, levels, outcomes, interactions, uncorrelated slopes, MLR', () => {
    const wide = t.parseOptions({
      outcome: 'y',
      cluster: '',
      predictors: ['time', 'a', 'x'],
      slopes: ['time', 'a', 'zz'],
      center: 'none',
      estimation: 'ML',
      interactions: [['time', 'x'], ['a'], 'bad'],
      independent: ['a'],
      residuals: 'occasion',
      se: 'robust',
      levels: [{ cluster: 'g', slopes: ['time', 'q'], occasions: true }, 'bad'],
      repeated: {
        measures: ['y1', 'y2'],
        times: [0, 'x', 1],
        time: 'time',
        varying: [{ name: 'a', columns: ['a1', 'a2'] }],
      },
    })!;
    expect(wide).toEqual({
      outcome: 'y',
      cluster: '',
      predictors: ['time', 'a', 'x'],
      slopes: ['time', 'a'],
      center: 'none',
      estimation: 'ML',
      interactions: [['time', 'x']],
      independent: ['a'],
      levels: [{ cluster: 'g', slopes: ['time'], occasions: true }],
      repeated: {
        measures: ['y1', 'y2'],
        times: [0, 1],
        time: 'time',
        varying: [{ name: 'a', columns: ['a1', 'a2'] }],
      },
      residuals: 'occasion',
      se: 'robust',
    });
    expect(lmmLayout(wide)).toBe('wide');
    // (the data columns: the measures and the covariates' columns, not the names the long data create)
    expect(lmmColumns(wide)).toEqual(['y1', 'y2', 'a1', 'a2', 'x', 'g']);
    expect(t.parseOptions({ ...o, residuals: 'sometimes', se: 'sandwich' })).toEqual(o);
    const two = t.parseOptions({
      ...o,
      outcomes: [{ outcome: 'w', predictors: ['x'], slopes: ['x', 'q'] }],
    })!;
    expect(two.outcomes).toEqual([{ outcome: 'w', predictors: ['x'], slopes: ['x'] }]);
    expect(lmmLayout(two)).toBe('stacked');
    expect(lmmColumns(two)).toEqual(['y', 'x', 'w', 'g']);
  });

  it('fills the time scores 0, 1, 2, … when none are given', () => {
    const wide: LmmInput = {
      ...o,
      cluster: '',
      predictors: ['time'],
      slopes: [],
      repeated: { measures: ['y', 'w', 'x'], times: [], time: 'time', varying: [] },
      outcome: 'z',
    };
    expect(lmmRequestOptions(wide).repeated!.times).toEqual([0, 1, 2]);
  });

  it('says why the further options cannot run', () => {
    expect(t.blocked({ ...o, se: 'robust' }, ctx())).toBe(
      'Robust standard errors (Mplus’s MLR) go with ML estimation.',
    );
    expect(t.blocked({ ...o, se: 'robust', estimation: 'ML' }, ctx())).toBeNull();
    expect(t.blocked({ ...o, residuals: 'occasion' }, ctx())).toBe(
      'A residual variance per occasion needs repeated measures in columns.',
    );
    expect(t.blocked({ ...o, levels: [{ cluster: '', slopes: [] }] }, ctx())).toBe(
      'Choose the cluster column of every level.',
    );
    expect(t.blocked({ ...o, levels: [{ cluster: 'g', slopes: [] }] }, ctx())).toBe(
      'Each level needs its own cluster column.',
    );
    expect(t.blocked({ ...o, levels: [{ cluster: 'w', slopes: [] }] }, ctx())).toBeNull();
    expect(
      t.blocked({ ...o, center: 'cluster', levels: [{ cluster: 'w', slopes: [] }] }, ctx()),
    ).toContain('Centring is available');
    expect(t.blocked({ ...o, interactions: [['x', 'q']] }, ctx())).toBe(
      'An interaction term needs two or more of the predictors.',
    );
    const wide: LmmInput = {
      ...o,
      outcome: 'z',
      cluster: '',
      predictors: ['time', 'a'],
      slopes: ['time'],
      repeated: {
        measures: ['y', 'w'],
        times: [0, 1],
        time: 'time',
        varying: [{ name: 'a', columns: ['x', 'g'] }],
      },
    };
    expect(t.blocked(wide, ctx())).toBeNull();
    expect(t.blocked({ ...wide, cluster: 'g' }, ctx())).toContain('each row is a person');
    expect(t.blocked({ ...wide, repeated: { ...wide.repeated!, times: [0] } }, ctx())).toBe(
      'Give one time score per occasion (2).',
    );
    expect(
      t.blocked(
        { ...wide, repeated: { ...wide.repeated!, varying: [{ name: 'a', columns: ['x'] }] } },
        ctx(),
      ),
    ).toBe('The time-varying covariate a needs one column per occasion (2).');
    expect(t.blocked({ ...wide, predictors: [], slopes: [], outcome: 'time' }, ctx())).toBe(
      'The outcome, the time and the time-varying covariates need different names.',
    );
    expect(t.blocked({ ...wide, outcome: 'x' }, ctx())).toBe(
      'The outcome, the time and the time-varying covariates need names that are not columns in the model.',
    );
    expect(t.blocked({ ...wide, outcome: '' }, ctx())).toBe('Name the outcome.');
    expect(t.blocked({ ...wide, levels: [{ cluster: 'q', slopes: [] }] }, ctx())).toBe(
      'Not in the data: q.',
    );
    const two: LmmInput = { ...o, outcomes: [{ outcome: '', predictors: [], slopes: [] }] };
    expect(t.blocked(two, ctx())).toBe('Choose outcome 2.');
    expect(
      t.blocked({ ...two, outcomes: [{ outcome: 'y', predictors: [], slopes: [] }] }, ctx()),
    ).toBe('Each outcome must be a different column.');
    expect(
      t.blocked({ ...two, outcomes: [{ outcome: 'w', predictors: ['x'], slopes: [] }] }, ctx()),
    ).toBeNull();
    expect(
      t.blocked(
        {
          ...two,
          outcomes: [{ outcome: 'w', predictors: ['x'], slopes: [] }],
          levels: [{ cluster: 'w', slopes: [] }],
        },
        ctx(),
      ),
    ).toContain('one cluster level');
    expect(
      t.blocked({ ...wide, outcomes: [{ outcome: 'w', predictors: [], slopes: [] }] }, ctx()),
    ).toBe('Repeated measures in columns and several outcomes are alternatives.');
  });

  it('summarises the levels, outcomes and MLR', () => {
    expect(t.summary!(o)).toBe('x → y | g (random slope) · REML');
    expect(
      t.summary!({
        ...o,
        estimation: 'ML',
        se: 'robust',
        levels: [{ cluster: 'w', slopes: ['x'] }],
      }),
    ).toBe('x → y | g in w (random slopes) · ML, MLR');
    expect(t.summary!({ ...o, outcomes: [{ outcome: 'w', predictors: [], slopes: [] }] })).toBe(
      'x → y, w | g (random slope) · REML',
    );
  });

  it('shows the levels, robust standard errors of the variance components, residual variances per occasion and the free parameters', () => {
    const fixed = {
      term: 'Intercept',
      est: 0.46,
      se: 0.051,
      df: null,
      t: 9,
      p: 0,
      ciLow: 0.36,
      ciHigh: 0.56,
    };
    const r: LmmResult = {
      n: 2000,
      clusters: 500,
      reml: false,
      icc: null,
      fixed: [fixed],
      random: [
        { group: 'Person', a: 'Intercept', b: null, variance: 0.87, sd: 0.93, se: 0.082 },
        { group: 'Person', a: 'Intercept', b: 'a1', variance: 0.025, sd: 0.06, se: 0.032 },
        { group: 'Residual', a: 'y1', b: null, variance: 0.468, sd: 0.68, se: 0.064 },
      ],
      r2: null,
      logLik: -3166.918,
      aic: 6361.835,
      bic: 6420.84,
      singular: false,
      slopeTest: null,
      lines: null,
      warnings: [],
      engine: { package: 'nlme', version: '3.1' },
      levels: [{ name: 'Person', units: 500 }],
      npar: 14,
      cases: 500,
      robust: true,
    };
    const html = renderToStaticMarkup(createElement(LmmView, { r }));
    expect(html).toContain('Units: Person');
    expect(html).toContain('Robust standard errors as Mplus’s MLR');
    expect(html).toContain('Residual (y1)');
    expect(html).toContain('Intercept ↔ a1 (across Person)');
    expect(html).toContain('Std. error');
    expect(html).toContain('0.082');
    expect(html).toContain('Free parameters');
    expect(html).toContain('BIC with the number of cases (500)');
    expect(html).not.toContain('ICC');
    // (an older result: Satterthwaite tests, no standard errors of the variances)
    const old = renderToStaticMarkup(
      createElement(LmmView, {
        r: {
          ...r,
          fixed: [{ ...fixed, df: 17 }],
          random: r.random.map(({ se: _s, ...x }) => x),
          icc: 0.5,
          r2: { marginal: 0.2, conditional: 0.7 },
          robust: undefined,
          levels: undefined,
          npar: undefined,
          cases: undefined,
          engine: { package: 'lme4', version: '2' },
        },
      }),
    );
    expect(old).toContain('Satterthwaite');
    expect(old).toContain('<th>SD / correlation</th></tr>');
    expect(old).toContain('ICC (empty model)');
  });

  it('Wald tests of the variances: read from files, ML only, in the request, summary and table', () => {
    const ml = { ...o, estimation: 'ML' as const };
    // (only true is kept; absent in older files, which run as before)
    expect(t.parseOptions({ ...ml, varianceTests: true })).toMatchObject({ varianceTests: true });
    expect(t.parseOptions({ ...ml, varianceTests: 'yes' })).not.toHaveProperty('varianceTests');
    expect(t.parseOptions(ml)).not.toHaveProperty('varianceTests');
    expect(t.blocked!({ ...o, varianceTests: true }, ctx())).toBe(
      'Wald tests of the variances go with ML estimation.',
    );
    expect(t.blocked!({ ...ml, varianceTests: true }, ctx())).toBeNull();
    expect(lmmRequest(data, { ...ml, varianceTests: true })).toMatchObject({ varianceTests: true });
    expect(t.summary!({ ...ml, varianceTests: true })).toBe(
      'x → y | g (random slope) · ML, Wald tests of variances',
    );
    const r: LmmResult = {
      n: 747,
      clusters: 50,
      reml: false,
      icc: null,
      fixed: [
        { term: 'Intercept', est: 1.26, se: 0.16, df: 25, t: 8, p: 0, ciLow: 0.9, ciHigh: 1.6 },
      ],
      random: [
        {
          group: 'HOUSE',
          a: 'Intercept',
          b: null,
          variance: 0.4114774,
          sd: 0.64,
          se: 0.1789685,
          z: 2.299,
          p: 0.0215,
          ciLow: 0.1754378,
          ciHigh: 0.9650918,
        },
        { group: 'Residual', a: null, b: null, variance: 1.12, sd: 1.06, se: 0.06, z: 18.68, p: 0 },
      ],
      r2: null,
      logLik: -1153.882,
      aic: 2315.764,
      bic: 2334.228,
      singular: false,
      slopeTest: null,
      lines: null,
      warnings: [],
      engine: { package: 'lme4', version: '2' },
      levels: [
        { name: 'SUBNO', units: 50 },
        { name: 'HOUSE', units: 24 },
      ],
      npar: 4,
      cases: 747,
    };
    const html = renderToStaticMarkup(createElement(LmmView, { r }));
    expect(html).toContain('<th>Wald z</th>');
    expect(html).toContain('2.299');
    expect(html).toContain('0.965');
    expect(html).toContain('Wald tests as SPSS MIXED');
    expect(html).toContain('on the log scale');
  });

  it('reads the tolerable design effect (1.1 when absent, so older requests are unchanged) and shows the ICC’s negligible-effect test', () => {
    expect(t.parseOptions({ outcome: 'y', cluster: 'g' })!.deff).toBeUndefined();
    expect(t.parseOptions({ outcome: 'y', cluster: 'g', deff: 1.1 })!.deff).toBeUndefined();
    expect(t.parseOptions({ outcome: 'y', cluster: 'g', deff: 1.25 })!.deff).toBe(1.25);
    expect(t.parseOptions({ outcome: 'y', cluster: 'g', deff: 0.5 })!.deff).toBe(1.0001);
    const base = {
      n: 2500,
      clusters: 200,
      reml: true,
      icc: 0,
      fixed: [],
      random: [],
      r2: null,
      logLik: 0,
      aic: 0,
      bic: 0,
      singular: true,
      slopeTest: null,
      lines: null,
      warnings: [],
      engine: { package: 'lme4', version: '2' },
    } as LmmResult;
    const iccTest = {
      msb: 0.9102,
      msw: 0.989,
      f: 0.9203,
      df1: 199,
      df2: 2300,
      n0: 12.487,
      fLower: 0.8357,
      upper: 0.00804,
      deff: 1.1,
      bound: 0.008705,
    };
    const yes = renderToStaticMarkup(createElement(LmmView, { r: { ...base, iccTest } }));
    expect(yes).toContain('Is a multilevel model needed? No: the clustering is negligible');
    expect(yes).toContain('Lee &amp; Hancock 2026');
    expect(yes).toContain('199, 2300');
    const no = renderToStaticMarkup(
      createElement(LmmView, { r: { ...base, iccTest: { ...iccTest, upper: 0.207 } } }),
    );
    expect(no).toContain('Yes: negligible clustering is not shown');
    expect(no).toContain('Keep the multilevel model.');
    expect(renderToStaticMarkup(createElement(LmmView, { r: base }))).not.toContain(
      'Is a multilevel model needed?',
    );
  });

  it('the ICC test: negligible only when the upper limit is below the bound; its row, columns and point estimate', () => {
    const iccTest = {
      msb: 0.9102,
      msw: 0.989,
      f: 0.9203,
      df1: 199,
      df2: 2300,
      n0: 12.487,
      fLower: 0.8357,
      upper: 0.00804,
      deff: 1.1,
      bound: 0.008705,
    };
    const html = (t: typeof iccTest, icc: number | null) =>
      renderToStaticMarkup(createElement(IccTestTable, { t, icc }));
    const yes = html(iccTest, 0.004);
    expect(yes).toContain(
      '<tr><th>F (MSB / MSW)</th><th>df</th><th>n0</th><th>F lower 5%</th><th>ICC upper 90%</th><th>Bound</th><th>Negligible</th></tr>',
    );
    expect(yes).toContain(
      '<td class="num ">0.920</td><td class="">199, 2300</td><td class="num ">12.49</td><td class="num ">0.836</td><td class="num ">0.008</td><td class="num ">0.009</td><td class="good">yes</td>',
    );
    expect(yes).toContain('design effect 1.100');
    expect(yes).toContain('The point estimate (0.004, empty model) alone does not decide it.');
    expect(yes).toContain('Single-level analyses lose little here.');
    // (no point estimate: nothing said of it)
    expect(html(iccTest, null)).not.toContain('The point estimate');
    expect(html(iccTest, null)).toContain('(Kish’s 1 + (n0 − 1)·ICC). Single-level analyses');
    // (an upper limit at the bound does not reject H0: the ICC is at least the bound)
    const at = html({ ...iccTest, upper: iccTest.bound }, 0.004);
    expect(at).toContain('Is a multilevel model needed? Yes: negligible clustering is not shown');
    expect(at).toContain('<td class="warn">no</td>');
    expect(at).toContain('Keep the multilevel model.');
    expect(at).not.toContain('Single-level analyses');
  });

  it('the form offers the tolerable design effect for the basic model only, storing it only when not 1.1', () => {
    const form = (opts: LmmInput) =>
      renderToStaticMarkup(
        createElement(t.Options, { options: opts, set: () => {}, ctx: ctx(), disabled: false }),
      );
    const field = /aria-label="Tolerable design effect"[^>]*value="([^"]*)"/;
    expect(form(o)).toContain('Lee &amp; Hancock’s (2026) test that the ICC is');
    expect(form(o).match(field)?.[1]).toBe('1.1');
    expect(form({ ...o, deff: 1.5 }).match(field)?.[1]).toBe('1.5');
    expect(form({ ...o, levels: [{ cluster: 'w', slopes: [] }] })).not.toContain(
      'Tolerable design effect',
    );

    const enter = (opts: LmmInput, text: string) => {
      let saved: LmmInput | null = null;
      const host = document.createElement('div');
      const root = createRoot(host);
      act(() =>
        root.render(
          createElement(t.Options, {
            options: opts,
            set: (next: LmmInput) => (saved = next),
            ctx: ctx(),
            disabled: false,
          }),
        ),
      );
      const input = host.querySelector(
        'input[aria-label="Tolerable design effect"]',
      ) as HTMLInputElement;
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
          input,
          text,
        );
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      act(() => root.unmount());
      return saved as LmmInput | null;
    };
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    expect(enter(o, '1.5')).toEqual({ ...o, deff: 1.5 });
    const back = enter({ ...o, deff: 1.5 }, '1.1')!;
    expect(back).toEqual(o);
    expect('deff' in back).toBe(false);
  });

  it('takes categorical predictors with interaction terms and further levels, not with the nlme or sandwich options', () => {
    const ok = {
      ...o,
      predictors: ['x', 'w'],
      slopes: [],
      factors: ['x'],
      interactions: [['x', 'w']],
    };
    expect(t.blocked(ok, ctx())).toBeNull();
    expect(t.blocked({ ...ok, se: 'robust' as const, estimation: 'ML' as const }, ctx())).toContain(
      'without uncorrelated slopes, robust standard errors or Wald tests',
    );
    expect(t.blocked({ ...ok, independent: ['w'] }, ctx())).toContain(
      'without uncorrelated slopes',
    );
    expect(t.blocked({ ...ok, center: 'grand' as const }, ctx())).toContain('choose no centring');
    expect(t.blocked({ ...ok, interactions: [], center: 'grand' as const }, ctx())).toBeNull();
    expect(lmmRequest(data, ok).factors).toEqual(['x']);
  });
});
