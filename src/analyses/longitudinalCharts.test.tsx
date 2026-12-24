// @vitest-environment happy-dom
// The growth charts' keys: inside each chart's SVG, so an exported figure keeps them.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { figureOf } from './figureOf';
import type { GrowthResult } from '../rengine/longitudinal';
import type { GmmModel, GmmResult } from '../rengine/mixed';
import { GmmView, growthAnalysis, Trajectories, Trajectory } from './longitudinal';

const gg = vi.hoisted(() => ({
  file: vi.fn(async (_spec: unknown) => new Blob(['%PDF-'])),
  script: vi.fn(async () => ''),
}));
vi.mock('../figure/ggplot', () => ({ ggplotFile: gg.file, ggplotScript: gg.script }));

const engine = { package: 'lavaan', version: '1' };
const svgOf = (html: string, label: string) => {
  const from = html.indexOf(`aria-label="${label}"`);
  return html.slice(from, html.indexOf('</svg>', from));
};

describe('the growth charts', () => {
  it('keys the model-implied and the observed means of a growth curve', () => {
    const r = {
      n: 100,
      fit: {},
      estimates: [],
      r2: {},
      impliedMeans: [1, 2, 3],
      observedMeans: [1.1, 1.9, 3.2],
      measures: ['y1', 'y2', 'y3'],
      times: [0, 1, 2],
      warnings: [],
      engine,
    } as GrowthResult;
    const svg = svgOf(renderToStaticMarkup(<Trajectory r={r} />), 'Mean trajectory');
    expect(svg).toContain('aria-label="Legend"');
    expect(svg).toContain('>Model-implied mean</text>');
    expect(svg).toContain('>Observed mean</text>');
    expect(svg).toContain('class="plot-panel"');
  });

  it('keys each class of a growth mixture model, keeping the labels at the lines’ ends', () => {
    const m = {
      k: 2,
      shares: [0.6, 0.4],
      trajectories: [
        [1, 2],
        [3, 2],
      ],
      observed: null,
    } as unknown as GmmModel;
    const r = { times: [0, 1], observedTimes: [], models: [m] } as unknown as GmmResult;
    const svg = svgOf(renderToStaticMarkup(<Trajectories r={r} m={m} />), 'Class trajectories');
    expect(svg).toContain('aria-label="Legend"');
    expect(svg).toContain('>Class 1 (60%)</text>');
    expect(svg).toContain('>Class 2 (40%)</text>');
    // (and the direct label at the end of each line, as before)
    expect(svg.match(/text-anchor="end" fill="#2a78d6">Class/g)).toHaveLength(1);
    expect(svg).toContain('class="plot-panel"');
  });
});

describe('the growth charts drawn by ggplot2', () => {
  it('draws the implied means as a line and the observed means as points', async () => {
    const r = {
      impliedMeans: [1, 2, 3],
      observedMeans: [1.1, 1.9, 3.2],
      measures: ['y1', 'y2', 'y3'],
      times: [0, 1, 2],
    } as GrowthResult;
    const spec = await figureOf(<Trajectory r={r} />, 'Mean trajectory', gg.file);
    expect(spec.layers).toMatchObject([
      { geom: 'line', series: 'Model-implied mean', x: [0, 1, 2], y: [1, 2, 3] },
      { geom: 'point', series: 'Observed mean', y: [1.1, 1.9, 3.2] },
    ]);
    expect(spec.x.title).toBe('Time');
  });

  it('draws each class’s trajectory and observed means under the class’s name', async () => {
    const m = {
      k: 2,
      shares: [0.6, 0.4],
      trajectories: [
        [1, 2],
        [3, 2],
      ],
      observed: [
        [1.1, null],
        [2.9, 2.1],
      ],
    } as unknown as GmmModel;
    const r = { times: [0, 1], observedTimes: [0, 1], models: [m] } as unknown as GmmResult;
    const spec = await figureOf(<Trajectories r={r} m={m} />, 'Class trajectories', gg.file);
    expect(spec.layers.map((l) => `${l.geom}:${l.series}`)).toEqual([
      'line:Class 1 (60%)',
      'point:Class 1 (60%)',
      'line:Class 2 (40%)',
      'point:Class 2 (40%)',
    ]);
    expect(spec.layers[1].y).toEqual([1.1, null]);
  });
});

describe('the growth card’s tables', () => {
  it('puts a distal outcome in its own table, not among the growth factors or the time-varying covariates', () => {
    const e = (lhs: string, op: string, rhs: string, est: number) => ({
      lhs,
      op,
      rhs,
      est,
      se: 0.1,
      z: 1,
      p: 0.3,
      std: 0.2,
    });
    const r = {
      n: 100,
      fit: {},
      estimates: [
        e('i', '~1', '', 1.44),
        e('s', '~1', '', 0.03),
        e('i', '~~', 's', -0.01),
        e('z', '~1', '', 0.77),
        e('z', '~', 'i', 0.72),
        e('z', '~', 's', 2.09),
        e('z', '~~', 'z', 0.28),
      ],
      r2: { z: 0.2034 },
      impliedMeans: [1, 2, 3],
      observedMeans: [1, 2, 3],
      measures: ['y1', 'y2', 'y3'],
      times: [0, 1, 2],
      warnings: [],
      engine,
    } as GrowthResult;
    const html = renderToStaticMarkup(
      <growthAnalysis.View result={r as never} options={{} as never} current />,
    );
    expect(html).toContain('Growth factors predicting outcomes');
    expect(html).toContain('Slope → z');
    expect(html).toContain('Intercept of z');
    expect(html).toContain('Residual variance of z');
    expect(html).toContain('R² of z: 0.203');
    expect(html).not.toContain('Time-varying covariates');
    expect(html).toContain('Growth factors: means');
    const means = html.slice(html.indexOf('Growth factors: means'), html.indexOf('variances and'));
    expect(means).not.toContain('0.770');
    expect(means).toContain('1.440');
  });
});

describe('the growth mixture card’s tables', () => {
  const one = {
    k: 1,
    logLik: -100,
    npar: 6,
    aic: 212,
    bic: 220,
    sabic: 215,
    entropy: null,
    converged: true,
    shares: [1],
    params: [],
    trajectories: [[1, 2]],
    observed: null,
  } as unknown as GmmModel;
  const base = { n: 10, observations: 30, times: [0, 1], observedTimes: [], models: [one] };
  it('lists the numbers of classes lcmm could not estimate, with its message', () => {
    const r = {
      ...base,
      failed: [{ k: 2, message: 'the leading minor of order 2 is not positive' }],
    } as unknown as GmmResult;
    const html = renderToStaticMarkup(<GmmView r={r} />);
    expect(html).toContain('Numbers of classes that could not be estimated');
    expect(html).toContain('the leading minor of order 2 is not positive');
  });
  it('shows no such table when every number of classes was estimated, or for results saved before it', () => {
    for (const r of [{ ...base, failed: [] }, base] as unknown as GmmResult[])
      expect(renderToStaticMarkup(<GmmView r={r} />)).not.toContain('could not be estimated');
  });
});

describe('the RI-CLPM card’s extensions', () => {
  it('shows the predictors’, outcomes’ and nested tests’ tables, and each row’s group', async () => {
    const { riclpmAnalysis } = await import('./longitudinal');
    const e = (lhs: string, op: string, rhs: string, group?: number) => ({
      lhs,
      op,
      rhs,
      est: 0.1,
      se: 0.01,
      z: 10,
      p: 0.001,
      std: 0.2,
      ...(group ? { group } : {}),
    });
    const input = {
      x: ['x1', 'x2', 'x3'],
      y: ['y1', 'y2', 'y3'],
      equal: false,
      predictors: ['z'],
      predictorOn: 'observed' as const,
      outcomes: ['o'],
      outcomeOn: 'within' as const,
      group: 'G',
      estimator: 'ML' as const,
      missing: 'fiml' as const,
    };
    const result = {
      n: 10,
      waves: 3,
      equal: false,
      between: 'intercepts' as const,
      fit: { chisq: 1, df: 2 },
      groups: ['1', '2'],
      groupDropped: 3,
      tests: [
        {
          key: 'predictor' as const,
          label: 'Predictor effects equal over waves',
          fit: { chisq: 2, df: 4 },
          chisqDiff: 1,
          dfDiff: 2,
          p: 0.6,
        },
      ],
      estimates: [
        e('wx2', '~', 'wx1', 2),
        e('x1', '~', 'z', 1),
        e('o', '~', 'wy3', 1),
        e('RIx', '~~', 'RIy', 2),
      ],
      warnings: [],
      engine,
      input,
    };
    const html = renderToStaticMarkup(
      <riclpmAnalysis.View result={result} options={input} current />,
    );
    expect(html).toContain('Time-invariant predictors');
    expect(html).toContain('z → x1');
    expect(html).toContain('Time-invariant outcomes');
    expect(html).toContain('y(3), within → o');
    expect(html).toContain('Nested tests');
    expect(html).toContain('Predictor effects equal over waves');
    expect(html).toContain('G = 2: x(1) → x(2), autoregressive');
    expect(html).toContain('G = 2: RIx ↔ RIy');
    expect(html).toContain('3 rows without a value of G left out');
    // No CLPM in the result: no comparison table.
    expect(html).not.toContain('traditional cross-lagged');
  });
});

describe('the multiple-indicator RI-CLPM', () => {
  it('shows every step of invariance, marks the one shown, names the indicator-specific intercepts', async () => {
    const { riclpmAnalysis } = await import('./longitudinal');
    const input = {
      x: ['x11', 'x12', 'x21', 'x22', 'x31', 'x32'],
      y: ['y11', 'y12', 'y21', 'y22', 'y31', 'y32'],
      equal: false,
      indicators: 2,
      invariance: 'weak' as const,
      estimator: 'ML' as const,
      missing: 'fiml' as const,
    };
    const step = (level: 'configural' | 'weak', label: string, d?: number) => ({
      level,
      label,
      fit: { chisq: 10, df: 20 },
      ...(d ? { chisqDiff: d, dfDiff: 2, p: 0.5 } : {}),
    });
    const result = {
      n: 10,
      waves: 3,
      equal: false,
      between: 'intercepts' as const,
      indicators: 2,
      invariance: 'weak' as const,
      fit: { chisq: 10, df: 20 },
      steps: [
        step('configural', 'Configural: loadings free over waves'),
        step('weak', 'Weak: loadings equal over waves', 1.5),
      ],
      estimates: [
        { lhs: 'RIx1', op: '~~', rhs: 'RIy2', est: 0.1, se: 0.01, z: 10, p: 0.001, std: 0.2 },
      ],
      warnings: [],
      engine,
      input,
    };
    const html = renderToStaticMarkup(
      <riclpmAnalysis.View result={result} options={input} current />,
    );
    expect(html).toContain('Measurement invariance over time');
    expect(html).toContain('Weak: loadings equal over waves (shown)');
    expect(html).not.toContain('Configural: loadings free over waves (shown)');
    expect(html).toContain('RIx, indicator 1 ↔ RIy, indicator 2');
  });
});
