import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import type { NcaResult } from '../rengine/nca';
import { ncaAnalysis as t, ncaExtra, NcaView, numberList, parseExclude, parseSteps } from './nca';
import type { AnalysisCtx } from './types';

const data = {
  names: ['x', 'y', 'z'],
  cols: [Float64Array.from([1, 2, 3]), Float64Array.from([2, 3, 5]), Float64Array.from([0, 0, 1])],
};
const ctx = (over: Partial<AnalysisCtx> = {}): AnalysisCtx => ({
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
  ...over,
});
// (the card's settings beyond the variables: as new cards get them)
const NEW = {
  ceilings: ['ce_fdh', 'cr_fdh'] as ('ce_fdh' | 'cr_fdh' | 'c_lp')[],
  scope: null,
  bottleneckX: 'percentage.range' as const,
  bottleneckY: 'percentage.range' as const,
  steps: '10',
  exclude: '',
  outlierPairs: false,
  condensed: true,
};
const o = {
  source: 'data' as const,
  x: ['x'],
  y: 'y',
  permutations: 100,
  outliers: false,
  ...NEW,
};

describe('NCA card', () => {
  it('validates options from files', () => {
    expect(t.parseOptions(null)).toBeNull();
    expect(t.parseOptions({ source: 'evil', x: ['a', 'a', 3], y: 'b', permutations: 1e9 })).toEqual(
      { source: 'data', x: ['a'], y: 'b', permutations: 20000, outliers: false, ...NEW },
    );
    expect(t.parseOptions({ source: 'scores', x: 'no', y: 4, outliers: 'yes' })).toEqual({
      source: 'scores',
      x: [],
      y: '',
      permutations: 1000,
      outliers: false,
      ...NEW,
    });
    expect(t.parseOptions({ ...o, outliers: true })?.outliers).toBe(true);
    // The ceilings, scope, bottleneck units and steps and rows left out: bounded; anything else their defaults.
    expect(
      t.parseOptions({
        ...o,
        ceilings: ['c_lp', 'evil', 'ce_fdh'],
        scope: [6, 91, 0, 258],
        bottleneckX: 'actual',
        bottleneckY: 'percentile',
        steps: '0, 90',
        exclude: '14',
      }),
    ).toMatchObject({
      ceilings: ['ce_fdh', 'c_lp'],
      scope: [6, 91, 0, 258],
      bottleneckX: 'actual',
      bottleneckY: 'percentile',
      steps: '0, 90',
      exclude: '14',
    });
    expect(
      t.parseOptions({ ...o, ceilings: [], scope: [1, 2, 'x', 4], bottleneckX: 'evil' }),
    ).toMatchObject({
      ceilings: ['ce_fdh', 'cr_fdh'],
      scope: null,
      bottleneckX: 'percentage.range',
    });
    expect(t.defaults(ctx()).outliers).toBe(true);
  });

  it('says why it cannot run', () => {
    expect(t.blocked(o, ctx())).toBeNull();
    expect(t.blocked({ ...o, y: '' }, ctx())).toBe('Choose the outcome (Y).');
    expect(t.blocked({ ...o, x: [] }, ctx())).toBe('Choose at least one condition (X).');
    expect(t.blocked({ ...o, x: ['q'] }, ctx())).toBe('Not in the data: q.');
    expect(t.blocked(o, ctx({ data: null }))).toContain('needs raw data');
    expect(t.blocked({ ...o, ceilings: [] }, ctx())).toBe('Choose at least one ceiling line.');
    expect(t.blocked({ ...o, scope: [5, 1, 0, 1] }, ctx())).toMatch(/X min < X max/);
    expect(t.blocked({ ...o, steps: '2.5' }, ctx())).toMatch(/Bottleneck steps/);
    expect(t.blocked({ ...o, steps: '0, x' }, ctx())).toMatch(/Bottleneck steps/);
    expect(t.blocked({ ...o, exclude: '0' }, ctx())).toMatch(/Rows to leave out/);
    expect(t.blocked({ ...o, steps: '0, 90', exclude: '3, 1' }, ctx())).toBeNull();
    expect(
      t.blocked(
        o,
        ctx({
          data: {
            names: ['x', 'y'],
            cols: [],
            moments: {
              S: [
                [1, 0],
                [0, 1],
              ],
              n: 10,
            },
          },
        }),
      ),
    ).toContain('needs raw data');
    expect(t.blocked({ ...o, source: 'scores' }, ctx())).toContain(
      'Calculate a PLS-SEM model first',
    );
  });

  it('summarises the robustness checks', () => {
    expect(t.summary(o)).toBe('x → y · 100 permutations');
    expect(t.summary({ ...o, outliers: true })).toBe(
      'x → y · 100 permutations · robustness checks',
    );
    expect(t.summary({ ...o, outliers: true, outlierPairs: true })).toBe(
      'x → y · 100 permutations · robustness checks with pairs (condensed)',
    );
    expect(t.summary({ ...o, outliers: true, outlierPairs: true, condensed: false })).toBe(
      'x → y · 100 permutations · robustness checks with pairs',
    );
  });

  it('reads and sends the outlier pairs (k = 2) and condensed list', () => {
    // (cards saved before pairs: single cases only; condensed unless switched off)
    expect(t.parseOptions({ ...o, outlierPairs: 'yes', condensed: 0 })).toMatchObject({
      outlierPairs: false,
      condensed: true,
    });
    expect(t.parseOptions({ ...o, outlierPairs: true, condensed: false })).toMatchObject({
      outlierPairs: true,
      condensed: false,
    });
    // (pairs only with the robustness checks on)
    expect(ncaExtra({ ...o, outlierPairs: true }).outlierPairs).toBe(false);
    expect(ncaExtra({ ...o, outliers: true, outlierPairs: true })).toMatchObject({
      outlierPairs: true,
      condensed: true,
    });
  });

  it('fingerprints only the columns it uses', () => {
    const f = t.fingerprint(o, ctx());
    expect(f).toBeTruthy();
    expect(
      t.fingerprint(
        o,
        ctx({
          data: { ...data, cols: [data.cols[0], data.cols[1], Float64Array.from([9, 9, 9])] },
        }),
      ),
    ).toBe(f);
    expect(
      t.fingerprint(
        o,
        ctx({
          data: { ...data, cols: [Float64Array.from([1, 2, 4]), data.cols[1], data.cols[2]] },
        }),
      ),
    ).not.toBe(f);
    expect(t.fingerprint({ ...o, source: 'scores' }, ctx())).toBeNull();
  });

  it('shows the robustness tables only when the checks ran', () => {
    const condition = {
      x: 'x',
      n: 3,
      scope: [1, 3, 1, 3] as [number, number, number, number],
      ceFdh: 0.25,
      crFdh: 0.2,
      intercept: null,
      slope: null,
      accuracy: null,
      p: { ce_fdh: 0.04, cr_fdh: 0.2 },
      peers: { x: [1], y: [1] },
      points: { x: [1], y: [1] },
      bottleneck: [{ y: 0, ceFdh: null, crFdh: null }],
    };
    const r: NcaResult = {
      y: 'y',
      permutations: 100,
      warnings: [],
      engine: { package: 'R', version: '4' },
      conditions: [condition],
    };
    expect(renderToStaticMarkup(<NcaView r={r} />)).not.toContain('Potential outliers');
    // (the ceiling plot's legend and plot panel, inside its SVG; no CR-FDH line here, so no CR-FDH entry)
    const plain = renderToStaticMarkup(<NcaView r={r} />);
    const chart = plain.slice(plain.indexOf('aria-label="Ceiling lines for x"'));
    const svg = chart.slice(0, chart.indexOf('</svg>'));
    expect(svg).toContain('aria-label="Legend"');
    expect(svg).toContain('>Observations</text>');
    expect(svg).toContain('>CE-FDH ceiling</text>');
    expect(svg).not.toContain('CR-FDH ceiling');
    expect(svg).toContain('class="plot-panel"');
    expect(plain).not.toContain('Purple:');
    const robustness = {
      outliers: {
        ceFdh: [{ case: 7, d: 0.4, change: 0.15, percent: 60, ceiling: true, scope: false }],
        crFdh: [{ case: 2, d: null, change: 0, percent: null, ceiling: false, scope: true }],
      },
      without: [{ case: 7, n: 2, ceFdh: 0.4, crFdh: 0.3, p: { ce_fdh: 0.01, cr_fdh: 0.5 } }],
    };
    const html = renderToStaticMarkup(
      <NcaView r={{ ...r, conditions: [{ ...condition, robustness }] }} />,
    );
    expect(html).toContain('Robustness: ceiling technique and outliers');
    expect(html).toContain('without case 7');
    expect(html).toContain('60.0%');
    expect(html).toContain('∞');
    expect(html).toContain('Potential outliers (CR-FDH)');
    expect(html).not.toContain('k = 2');
    // Pairs: both cases named, removed together in the robustness table, entries beyond 25 counted.
    const pairs = {
      outliers: {
        ceFdh: [
          {
            case: 14,
            cases: [14, 7],
            d: 0.5,
            change: 0.2,
            percent: 65.6,
            ceiling: true,
            scope: true,
          },
          { case: 14, d: 0.44, change: 0.13, percent: 44, ceiling: true, scope: false },
        ],
        crFdh: [],
      },
      hidden: { ceFdh: 3, crFdh: 0, cLp: 0 },
      without: [{ case: 14, cases: [14, 7], n: 26, ceFdh: 0.5, crFdh: 0.4, p: null }],
    };
    const both = renderToStaticMarkup(
      <NcaView
        r={{
          ...r,
          outlierPairs: true,
          condensed: true,
          conditions: [{ ...condition, robustness: pairs }],
        }}
      />,
    );
    expect(both).toContain('14 – 7');
    expect(both).toContain('without cases 14 and 7');
    expect(both).toContain('k = 2');
    expect(both).toContain('condensed (Dul 2027)');
    expect(both).toContain('3 more entries not shown.');
  });

  it('reads steps and rows typed, and sends them with the scope and units to R', () => {
    expect(numberList('0, 90;  100')).toEqual([0, 90, 100]);
    expect(numberList('1, x')).toBeNull();
    expect(parseSteps('10')).toBe(10);
    expect(parseSteps('0 90')).toEqual([0, 90]);
    expect(parseSteps('0')).toBeNull();
    expect(parseExclude('14, 9, 14')).toEqual([14, 9]);
    expect(parseExclude('')).toEqual([]);
    expect(
      ncaExtra({
        ...o,
        scope: [6, 91, 0, 258],
        bottleneckX: 'percentile',
        bottleneckY: 'actual',
        steps: '1.2, 10, 214.4',
        exclude: '14',
      }),
    ).toEqual({
      scope: [6, 91, 0, 258],
      bottleneckX: 'percentile',
      bottleneckY: 'actual',
      steps: [1.2, 10, 214.4],
      exclude: [14],
      outlierPairs: false,
      condensed: true,
    });
    expect(t.summary!({ ...o, ceilings: ['c_lp'], scope: [0, 1, 0, 1], exclude: '14' })).toMatch(
      /C-LP · 100 permutations · theoretical scope · without rows 14/,
    );
  });

  it('shows the C-LP ceiling, its line, and bottlenecks in the units chosen', () => {
    const k = {
      x: 'x',
      n: 27,
      scope: [18, 91, 1.2, 214.4] as [number, number, number, number],
      ceFdh: 0.42,
      crFdh: 0.31,
      cLp: 0.327,
      intercept: 1,
      slope: 2,
      lpIntercept: -10.02,
      lpSlope: 2.907,
      accuracy: 96,
      p: { ce_fdh: 0.01, cr_fdh: 0.02, c_lp: 0.034 },
      peers: { x: [18, 40, 91], y: [10, 100, 214.4] },
      points: { x: [18, 40, 91], y: [10, 100, 214.4] },
      bottleneck: [
        {
          y: 1.2,
          ceFdh: 'NN' as const,
          crFdh: 'NN' as const,
          cLp: 'NN' as const,
          cases: { c_lp: 0 },
        },
        { y: 43.84, ceFdh: 7.4, crFdh: 3, cLp: 3.7, cases: { c_lp: 1 } },
        { y: 214.4, ceFdh: 'NA' as const, crFdh: 'NA' as const, cLp: 74.1, cases: { c_lp: 20 } },
      ],
    };
    const r: NcaResult = {
      y: 'y',
      permutations: 10000,
      warnings: [],
      engine: { package: 'R', version: '4' },
      bottleneckX: 'percentile',
      bottleneckY: 'actual',
      theoretical: true,
      excluded: [14],
      conditions: [k],
    };
    const html = renderToStaticMarkup(<NcaView r={r} ceilings={['c_lp']} />);
    expect(html).toContain('d (C-LP)');
    expect(html).not.toContain('d (CE-FDH)');
    expect(html).toContain('Bottleneck table (C-LP)');
    expect(html).not.toContain('Bottleneck table (CR-FDH)');
    expect(html).toContain('y (actual values)');
    expect(html).toContain('x needed (percentiles)');
    expect(html).toContain('>43.84<');
    expect(html).toContain('>3.7 (1)<');
    expect(html).toContain('>NN (0)<');
    expect(html).toContain('Slope (C-LP)');
    expect(html).toContain('>C-LP ceiling</text>');
    expect(html).toContain('Rows left out: 14.');
    expect(html).toContain('Theoretical scope');
    // A result from before C-LP shows CE-FDH and CR-FDH even if C-LP is chosen now.
    const old = renderToStaticMarkup(
      <NcaView
        r={{ ...r, conditions: [{ ...k, cLp: undefined }] }}
        ceilings={['c_lp', 'ce_fdh']}
      />,
    );
    expect(old).not.toContain('C-LP)');
  });
});
