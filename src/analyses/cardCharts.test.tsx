// @vitest-environment happy-dom
// The result charts of the cards that otherwise show only tables (cardCharts.tsx, resultCharts.tsx): each draws the
// numbers of its result (a mark per estimate, with its tooltip), keys its colours inside the SVG, and draws
// nothing when the result holds nothing to draw.
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { MaihdaResult } from '../rengine/maihda';
import type { TwinResult } from '../rengine/twin';
import {
  ArimaCharts,
  CancorrCharts,
  DiscrimCharts,
  DominanceCharts,
  GlmmCharts,
  HypMeansCharts,
  MaihdaCharts,
  MAX_CHART_ROWS,
  MissingDataCharts,
  MtmmCharts,
  mtmmShown,
  NcaDifferenceCharts,
  NcaPowerCharts,
  TwinCharts,
  TwoLevelEfaCharts,
} from './cardCharts';

let host: HTMLDivElement;
afterEach(() => host?.remove());

function render(el: ReactNode) {
  host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(el));
  return () => act(() => root.unmount());
}
const svg = (label: string) => host.querySelector(`svg[aria-label="${label}"]`)!;
const tips = (s: Element) => [...s.querySelectorAll('title')].map((t) => t.textContent);
const keys = (s: Element) =>
  [...s.querySelectorAll('.chart-legend text')].map((t) => t.textContent);

describe('card result charts', () => {
  it('ARIMA: ACF, PACF and residual ACF bars with bounds, and the forecast band', () => {
    const r = {
      series: 'sales',
      level: 0.95,
      fit: { n: 100, sigma2: 1 },
      correlogram: [
        { lag: 1, acf: 0.6, se: 0.1, pacf: 0.6, pse: 0.1 },
        { lag: 2, acf: 0.1, se: 0.13, pacf: -0.3, pse: 0.1 },
      ],
      residualAcf: [0.05, -0.02],
      ljung: { q: 1, df: 2, p: 0.6 },
      forecasts: [
        { step: 1, forecast: 10, se: 1, lower: 8, upper: 12 },
        { step: 2, forecast: 11, se: 1.5, lower: 8, upper: 14 },
      ],
    } as never;
    const done = render(<ArimaCharts r={r} />);
    const acf = svg('Autocorrelation function');
    expect(tips(acf)).toEqual(['Lag 1: 0.600 (bound ±0.196)', 'Lag 2: 0.100 (bound ±0.255)']);
    // (beyond its bound: red; inside: blue)
    const bars = [...acf.querySelectorAll('rect[fill]')].filter((b) => b.querySelector('title'));
    expect(bars.map((b) => b.getAttribute('fill'))).toEqual(['#e34948', '#2a78d6']);
    expect(tips(svg('Partial autocorrelation function'))[1]).toBe('Lag 2: -0.300 (bound ±0.196)');
    expect(svg('Autocorrelation of the residuals')).toBeTruthy();
    const f = svg('Forecasts');
    expect(f.querySelector('polygon')).toBeTruthy();
    expect(tips(f)[0]).toMatch(
      /Forecast \(95% interval\), Steps ahead 1(\.00)?: 10\.000 \[8\.000, 12\.000\]/,
    );
    done();
  });

  it('MAIHDA: the strata from lowest to highest, back on the probability scale for a binary outcome', () => {
    const stratum = (levels: string[], total: number) => ({
      levels,
      n: 40,
      observed: 0,
      null: { total, lo: total - 1, hi: total + 1 },
      main: { xb: total, u: 0, uSd: 0.1, total, lo: total - 0.5, hi: total + 0.5 },
    });
    const r = {
      outcome: 'obese',
      family: 'binomial',
      levels: [
        ['0', '1'],
        ['0', '1'],
      ],
      labels: [
        ['male', 'female'],
        ['young', 'old'],
      ],
      strataRows: [stratum(['1', '1'], 1), stratum(['0', '0'], -1), stratum(['0', '1'], 0)],
    } as unknown as MaihdaResult;
    const done = render(<MaihdaCharts r={r} />);
    const s = svg('Predicted value by stratum');
    const t = tips(s);
    expect(t[0]).toBe('male · young (n 40): 0.269 [0.182, 0.378]');
    expect(t[2]).toMatch(/^female · old \(n 40\): 0\.731/);
    done();
  });

  it('MAIHDA: at most MAX_CHART_ROWS strata, the highest, and the caption says so', () => {
    const rows = Array.from({ length: MAX_CHART_ROWS + 5 }, (_, i) => ({
      levels: [String(i), '0'],
      n: 10,
      observed: 0,
      null: { total: i, lo: i, hi: i },
      main: { xb: i, u: 0, uSd: 0, total: i, lo: i, hi: i },
    }));
    const done = render(
      <MaihdaCharts
        r={{ outcome: 'y', family: 'gaussian', levels: [[], []], strataRows: rows } as never}
      />,
    );
    expect(tips(svg('Predicted value by stratum')).length).toBe(MAX_CHART_ROWS);
    expect(host.textContent).toContain(
      `The ${MAX_CHART_ROWS} highest of ${MAX_CHART_ROWS + 5} strata.`,
    );
    done();
  });

  it('GLMM: fixed effects as ratios with Wald intervals, the intercept left out', () => {
    const done = render(
      <GlmmCharts
        r={
          {
            family: 'poisson',
            fixed: [
              { term: '(Intercept)', est: 1, se: 0.1, z: 1, p: 0.1 },
              { term: 'trt', est: Math.log(2), se: 0.1, z: 1, p: 0.1 },
            ],
          } as never
        }
      />,
    );
    const t = tips(svg('Fixed effects'));
    expect(t).toEqual(['trt: 2.000 [1.644, 2.433]']);
    expect(host.textContent).toContain('Rate ratio');
    done();
  });

  it('twin: each trait’s A, C and E shares stacked, keyed in the SVG', () => {
    const est = (component: string, v: number) => ({
      kind: 'proportion',
      component,
      traits: ['bmi', 'bmi'],
      est: v,
      lower: null,
      upper: null,
    });
    const r = {
      model: 'ACE',
      traits: ['bmi'],
      estimates: [est('A', 0.6), est('C', 0.1), est('E', 0.3)],
    } as unknown as TwinResult;
    const done = render(<TwinCharts r={r} />);
    const s = svg('Shares of the variance');
    expect(keys(s)).toEqual([
      'A (additive genetic)',
      'C (shared environment)',
      'E (unique environment)',
    ]);
    expect(tips(s)).toEqual([
      'bmi, A (additive genetic): 60.0%',
      'bmi, C (shared environment): 10.0%',
      'bmi, E (unique environment): 30.0%',
    ]);
    done();
  });

  it('MTMM: trait, method and error shares of the preferred proper model', () => {
    const ind = { item: 'a1', trait: 'T1', method: 'M1', trait_loading: 0.8, method_loading: 0.3 };
    const models = [
      {
        id: 'CTCM',
        model: 'CT-CM',
        proper: false,
        indicators: [{ ...ind, trait_share: 0.1, method_share: 0.1, error_share: 0.8 }],
      },
      {
        id: 'CTCU',
        model: 'CT-CU',
        proper: true,
        indicators: [{ ...ind, trait_share: 0.64, method_share: 0.09, error_share: 0.27 }],
      },
    ];
    const m = mtmmShown({ models } as never);
    expect(m?.id).toBe('CTCU');
    const done = render(<MtmmCharts m={m} />);
    expect(tips(svg('Trait, method and error variance (CT-CU)'))).toEqual([
      'a1 (T1, M1), Trait: 64.0%',
      'a1 (T1, M1), Method: 9.0%',
      'a1 (T1, M1), Error: 27.0%',
    ]);
    done();
  });

  it('discriminant centroids (two functions: points; one: bars) and canonical loadings', () => {
    let done = render(
      <DiscrimCharts
        r={
          {
            groups: ['a', 'b', 'c'],
            centroids: [
              [1, 0],
              [-1, 0.5],
              [0, -0.5],
            ],
          } as never
        }
      />,
    );
    expect(tips(svg('Group centroids'))).toEqual([
      'a: (1.000, 0.000)',
      'b: (-1.000, 0.500)',
      'c: (0.000, -0.500)',
    ]);
    done();
    done = render(<DiscrimCharts r={{ groups: ['a', 'b'], centroids: [[1], [-1]] } as never} />);
    expect(tips(svg('Group centroids'))).toEqual(['a: 1.000', 'b: -1.000']);
    done();
    done = render(
      <CancorrCharts
        r={
          {
            set1: ['x1', 'x2'],
            set2: ['y1'],
            loadings1: [[0.9], [-0.4]],
            loadings2: [[1]],
            correlations: [{ r: 0.5, se: 0.1 }],
          } as never
        }
      />,
    );
    const s = svg('Loadings on the first canonical variates');
    expect(tips(s)).toEqual(['x1 → U1: 0.900', 'x2 → U1: -0.400', 'y1 → V1: 1.000']);
    // (a negative loading red, positive blue)
    expect(
      [...s.querySelectorAll('rect[fill]')]
        .filter((b) => b.querySelector('title'))
        .map((b) => b.getAttribute('fill')),
    ).toEqual(['#2a78d6', '#e34948', '#2a78d6']);
    done();
  });

  it('dominance weights largest first; group means with 95% intervals', () => {
    let done = render(
      <DominanceCharts r={{ predictors: ['a', 'b'], general: [0.05, 0.2], r2: 0.25 } as never} />,
    );
    expect(tips(svg('General dominance'))).toEqual(['b: 0.200', 'a: 0.050']);
    done();
    done = render(
      <HypMeansCharts
        r={
          {
            estimates: [
              { label: 'm1', what: 'group 1', est: 10, se: 1 },
              { label: 'm2', what: '', est: null, se: null },
            ],
          } as never
        }
      />,
    );
    expect(tips(svg('Group means'))).toEqual(['m1 (group 1): 10.000 [8.040, 11.960]']);
    done();
  });

  it('missing-data patterns most frequent first, and the coverage matrix', () => {
    const done = render(
      <MissingDataCharts
        r={
          {
            variables: ['a', 'b'],
            n: 10,
            patterns: [
              { observed: [true, false], n: 2 },
              { observed: [true, true], n: 8 },
            ],
            coverage: [
              [1, 0.8],
              [0.8, 0.8],
            ],
          } as never
        }
      />,
    );
    const p = svg('Missing-data patterns');
    expect(tips(p)).toEqual([
      'Pattern 1, a: Observed',
      'Pattern 1, b: Observed',
      'Pattern 2, a: Observed',
      'Pattern 2, b: Missing',
    ]);
    expect(p.textContent).toContain('n 8 (80.0%)');
    expect(keys(p)).toEqual(['Observed', 'Missing']);
    expect(tips(svg('Covariance coverage'))[1]).toBe('a, b: 0.80');
    done();
  });

  it('NCA: effect sizes of both groups, and the power curve with the .80 line', () => {
    let done = render(
      <NcaDifferenceCharts
        r={
          {
            ceilings: [{ ceiling: 'ce_fdh', d1: 0.3, d2: 0.1, difference: -0.2, p: 0.04 }],
          } as never
        }
      />,
    );
    const d = svg('Effect sizes by group');
    expect(tips(d)).toEqual(['ce_fdh, group 1: 0.300', 'ce_fdh, group 2: 0.100']);
    expect(keys(d)).toEqual(['Group 1', 'Group 2']);
    expect(host.textContent).toContain('ce_fdh p = 0.040');
    done();
    done = render(
      <NcaPowerCharts
        r={
          {
            replications: 100,
            permutations: 200,
            threshold: 0.05,
            rows: [
              { n: 20, effect: 0.1, slope: 1, intercept: 0, ceiling: 'ce_fdh', power: 0.3 },
              { n: 50, effect: 0.1, slope: 1, intercept: 0, ceiling: 'ce_fdh', power: 0.7 },
              { n: 100, effect: 0.1, slope: 1, intercept: 0, ceiling: 'ce_fdh', power: 0.95 },
            ],
          } as never
        }
      />,
    );
    const pw = svg('Power by sample size');
    expect(tips(pw).length).toBe(3);
    expect(keys(pw)).toEqual(['ce_fdh, d = 0.1', 'Power .80']);
    done();
  });

  it('two-level EFA: loading tiles at each level', () => {
    const level = (factors: string[], est: number[][]) => ({
      factors,
      loadings: ['u1', 'u2'].map((item, i) => ({ item, est: est[i], se: est[i].map(() => 0.1) })),
      correlations: [],
      residuals: [],
      criterion: null,
    });
    const done = render(
      <TwoLevelEfaCharts
        r={
          {
            items: ['u1', 'u2'],
            solutions: [
              {
                within: 2,
                between: 1,
                converged: true,
                withinLevel: level(
                  ['F1', 'F2'],
                  [
                    [0.8, 0.1],
                    [-0.2, 0.7],
                  ],
                ),
                betweenLevel: level(['F1'], [[0.9], [0.95]]),
              },
            ],
          } as never
        }
      />,
    );
    expect(tips(svg('Within-cluster loadings (2 within, 1 between)'))).toEqual([
      'u1, F1: 0.80',
      'u1, F2: 0.10',
      'u2, F1: -0.20',
      'u2, F2: 0.70',
    ]);
    expect(svg('Between-cluster loadings (2 within, 1 between)')).toBeTruthy();
    done();
  });

  it('draws nothing when there is nothing to draw', () => {
    const done = render(
      <>
        <MaihdaCharts r={{ strataRows: [] } as never} />
        <TwinCharts r={{ model: 'ACE', traits: ['x'], estimates: [] } as never} />
        <MtmmCharts m={undefined} />
        <MissingDataCharts r={{ patterns: [] } as never} />
        <NcaPowerCharts r={{ rows: [] } as never} />
        <TwoLevelEfaCharts r={{ solutions: [] } as never} />
      </>,
    );
    expect(host.querySelector('svg')).toBeNull();
    done();
  });
});
