import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type ModelState } from '../model/project';
import { egaAnalysis as ega, networkAnalysis as net } from './network';
import type { AnalysisCtx } from './types';

const col = (...v: number[]) => Float64Array.from(v);
const K = (id: string, inds: string[]) => ({
  id,
  name: id,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: inds,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const model: ModelState = { constructs: [K('F', ['a', 'b', 'c'])], paths: [], moderations: [] };
const data = {
  names: ['a', 'b', 'c', 'd'],
  cols: [col(1, 2, 3), col(2, 3, 1), col(3, 1, 2), col(1, 1, 2)],
};
const ctx = (over: Partial<AnalysisCtx> = {}): AnalysisCtx => ({
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
  model,
  ...over,
});

describe('network cards', () => {
  it('start with the model’s indicators and validate options from files', () => {
    expect(net.defaults(ctx()).vars).toEqual(['a', 'b', 'c']);
    expect(
      net.parseOptions({
        vars: ['a', 'a'],
        estimator: 'magic',
        corMethod: 'kendall',
        missing: 'x',
        gamma: 3,
        stability: -1,
      }),
    ).toEqual({
      vars: ['a'],
      estimator: 'EBICglasso',
      corMethod: 'cor_auto',
      missing: 'pairwise',
      gamma: 1,
      stability: 0,
    });
    expect(ega.parseOptions({ model: 'BGGM', algorithm: 'leiden' })).toMatchObject({
      model: 'glasso',
      algorithm: 'leiden',
      corr: 'auto',
    });
  });

  it('say why they cannot run', () => {
    expect(net.blocked({ ...net.defaults(ctx()), vars: ['a', 'b'] }, ctx())).toBe(
      'Choose at least three variables.',
    );
    expect(ega.blocked({ ...ega.defaults(ctx()), vars: ['a', 'b', 'z'] }, ctx())).toBe(
      'Not in the data: z.',
    );
    expect(net.blocked(net.defaults(ctx()), ctx({ data: null }))).toContain('needs raw data');
  });

  it('take a correlation matrix with its N, without the bootstrap or several groups', () => {
    const S = [
      [1, 0.5, 0.4],
      [0.5, 1, 0.3],
      [0.4, 0.3, 1],
    ];
    const m = { names: ['a', 'b', 'c'], cols: [], moments: { S, n: 200 } };
    const o = net.defaults(ctx({ data: m }));
    expect(o.vars).toEqual(['a', 'b', 'c']);
    expect(net.blocked(o, ctx({ data: m }))).toBeNull();
    expect(net.blocked({ ...o, stability: 100 }, ctx({ data: m }))).toContain('needs the raw data');
    expect(net.blocked({ ...o, vars: ['a', 'b', 'z'] }, ctx({ data: m }))).toBe(
      'Not in the matrix: z.',
    );
    const groups = {
      ...m,
      moments: {
        S,
        n: 200,
        groups: [
          { label: 'x', S, n: 100 },
          { label: 'y', S, n: 100 },
        ],
      },
    };
    expect(net.blocked(o, ctx({ data: groups }))).toContain('several groups');
    // (a new N or matrix makes the result stale; the seed does not)
    const n2 = { ...m, moments: { S, n: 300 } };
    expect(net.fingerprint(o, ctx({ data: n2 }))).not.toBe(net.fingerprint(o, ctx({ data: m })));
    expect(net.fingerprint(o, ctx({ data: m, settings: { ...DEFAULT_SETTINGS, seed: 9 } }))).toBe(
      net.fingerprint(o, ctx({ data: m })),
    );
    // EGA takes the matrix too, with its parametric bootstrap
    const e = ega.defaults(ctx({ data: m }));
    expect(ega.blocked({ ...e, stability: 100 }, ctx({ data: m }))).toBeNull();
    expect(ega.blocked(e, ctx({ data: groups }))).toContain('several groups');
    expect(ega.fingerprint(e, ctx({ data: n2 }))).not.toBe(ega.fingerprint(e, ctx({ data: m })));
  });

  it('are stale when their columns change, or the seed when bootstrapping', () => {
    const o = net.defaults(ctx());
    expect(
      net.fingerprint(
        o,
        ctx({ data: { ...data, cols: [...data.cols.slice(0, 3), col(9, 9, 9)] } }),
      ),
    ).toBe(net.fingerprint(o, ctx()));
    expect(net.fingerprint(o, ctx({ settings: { ...DEFAULT_SETTINGS, seed: 9 } }))).toBe(
      net.fingerprint(o, ctx()),
    );
    expect(
      net.fingerprint(
        { ...o, stability: 100 },
        ctx({ settings: { ...DEFAULT_SETTINGS, seed: 9 } }),
      ),
    ).not.toBe(net.fingerprint({ ...o, stability: 100 }, ctx()));
  });
});

describe('network view labels', () => {
  it('call the edges correlations when the estimator is plain correlations', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { networkAnalysis } = await import('./network');
    const r = {
      names: ['a', 'b', 'c'],
      weights: [
        [0, 0.3, 0],
        [0.3, 0, 0.2],
        [0, 0.2, 0],
      ],
      layout: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
      n: 50,
      nComplete: 50,
      centrality: {
        strength: [0.3, 0.5, 0.2],
        expectedInfluence: [0.3, 0.5, 0.2],
        closeness: [1, 1, 1],
        betweenness: [0, 1, 0],
      },
      cs: null,
      samples: 0,
      warnings: [],
      engine: { package: 'bootnet', version: '1' },
    };
    const o = {
      ...networkAnalysis.defaults({
        data: null,
        info: null,
        settings: {} as never,
        pls: null,
        projectName: 'p',
      }),
      vars: ['a', 'b', 'c'],
    };
    expect(
      renderToStaticMarkup(
        <networkAnalysis.View result={r} options={{ ...o, estimator: 'cor' }} current />,
      ),
    ).toContain('Edge weights (correlations)');
    expect(
      renderToStaticMarkup(
        <networkAnalysis.View result={r} options={{ ...o, estimator: 'EBICglasso' }} current />,
      ),
    ).toContain('regularised (EBICglasso)');
  });
});

describe('the network plot', () => {
  const weights = [
    [0, 0.3, -0.2],
    [0.3, 0, 0.2],
    [-0.2, 0.2, 0],
  ];
  const layout = [
    [0, 0],
    [1, 0],
    [0, 1],
  ];
  const svgOf = (html: string) => {
    const from = html.indexOf('aria-label="Network"');
    return html.slice(from, html.indexOf('</svg>', from));
  };

  it('keys the edge signs inside the SVG', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const r = {
      names: ['a', 'b', 'c'],
      weights,
      layout,
      n: 50,
      nComplete: 50,
      centrality: {
        strength: [0.5, 0.5, 0.4],
        expectedInfluence: [0.1, 0.5, 0],
        closeness: [1, 1, 1],
        betweenness: [0, 1, 0],
      },
      cs: null,
      samples: 0,
      warnings: [],
      engine: { package: 'bootnet', version: '1' },
    };
    const o = { ...net.defaults(ctx()), vars: ['a', 'b', 'c'] };
    const svg = svgOf(renderToStaticMarkup(<net.View result={r} options={o} current />));
    expect(svg).toContain('aria-label="Legend"');
    expect(svg).toContain('>Positive edge</text>');
    expect(svg).toContain('>Negative edge</text>');
    expect(svg).not.toContain('Community');
  });

  it('names each community’s colour in exploratory graph analysis', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const r = {
      names: ['a', 'b', 'c'],
      dims: 2,
      membership: [1, 1, 2],
      weights,
      loadings: [
        [0.5, 0],
        [0.5, 0],
        [0, 0.5],
      ],
      loadingDims: ['1', '2'],
      layout,
      tefi: null,
      frequency: null,
      itemStability: null,
      samples: 0,
      n: 50,
      warnings: [],
      engine: { package: 'EGAnet', version: '1' },
    };
    const o = { ...ega.defaults(ctx()), vars: ['a', 'b', 'c'] };
    const svg = svgOf(renderToStaticMarkup(<ega.View result={r} options={o} current />));
    expect(svg).toContain('>Community 1</text>');
    expect(svg).toContain('>Community 2</text>');
    expect(svg).toContain('>Positive edge</text>');
  });
  // (EGAnet computes the revised loadings, whose guide is .20/.35/.50; the note once gave the original 2021
  // loadings' .15/.25/.35 for them)
  it('gives the revised network loadings’ effect sizes, as EGAnet computes them', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const r = {
      names: ['a', 'b', 'c'],
      dims: 1,
      membership: [1, 1, 1],
      weights,
      loadings: [[0.5], [0.4], [0.3]],
      loadingDims: ['1'],
      layout,
      tefi: null,
      frequency: null,
      itemStability: null,
      samples: 0,
      n: 50,
      warnings: [],
      engine: { package: 'EGAnet', version: '2.4.1' },
    };
    const o = { ...ega.defaults(ctx()), vars: ['a', 'b', 'c'] };
    const html = renderToStaticMarkup(<ega.View result={r} options={o} current />);
    expect(html).toContain('Christensen, Golino, Abad &amp; Garrido 2025');
    expect(html).toContain('about .20 small, .35 moderate, .50 large');
    expect(html).not.toContain('.15 small');
  });
  it('says when Louvain bootstrap results can differ between the engines', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const html = (algorithm: 'walktrap' | 'louvain', stability: number) =>
      renderToStaticMarkup(
        <ega.Options
          options={{ ...ega.defaults(ctx()), algorithm, stability }}
          set={() => {}}
          ctx={ctx()}
          disabled={false}
        />,
      );
    expect(html('louvain', 100)).toContain('their igraph versions');
    expect(html('louvain', 0)).not.toContain('their igraph versions');
    expect(html('walktrap', 100)).not.toContain('their igraph versions');
  });
});
