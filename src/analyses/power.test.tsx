// The power analysis card (semPower): options from files, what it needs, the bridge input it builds from the
// options and the canvas model, and its views (numbers from scripts/validation/sempower.R).

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CbResult } from '../engine/cbsem';
import { DEFAULT_SETTINGS, type ModelState } from '../model/project';
import type { PowerResult } from '../rengine/power';
import { powerAnalysis as t, powerInput, powerParams, type PowerOptions } from './power';
import type { AnalysisCtx } from './types';

const F = (name: string, indicators: string[]) => ({
  id: name,
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const model: ModelState = {
  constructs: [F('A', ['a1', 'a2', 'a3']), F('B', ['b1', 'b2', 'b3'])],
  paths: [],
  moderations: [],
  correlations: [{ id: 'k', kind: 'construct', a: 'A', b: 'B' }],
};
const names = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'];
const data = {
  names,
  cols: names.map((_, k) =>
    Float64Array.from({ length: 50 }, (_, i) => Math.sin(i * (k + 1.3)) + (i % (k + 2))),
  ),
};
const est = (lhs: string, op: '=~' | '~~', rhs: string, se: number | null, label?: string) => ({
  kind: 'loading',
  lhs,
  op,
  rhs,
  est: 0.5,
  se,
  z: null,
  p: null,
  std: 0.5,
  ...(label ? { label } : {}),
});
const cb = {
  n: 50,
  fit: { df: 8 },
  estimates: [
    est('A', '=~', 'a1', null),
    est('A', '=~', 'a2', 0.1),
    est('A', '~~', 'B', 0.05),
    est('B', '=~', 'b2', 0.1, 'l1'),
    { ...est('a1', '~~', 'a1', 0.1), op: '~1' },
  ],
} as unknown as CbResult;
const ctx = (over: Partial<AnalysisCtx> = {}): AnalysisCtx => ({
  data,
  info: null,
  settings: { ...DEFAULT_SETTINGS, method: 'cbsem' },
  pls: null,
  cb,
  projectName: 'p',
  model,
  ...over,
});
const o = (p: Partial<PowerOptions> = {}): PowerOptions => ({
  ...t.defaults(ctx({ cb: null })),
  ...p,
});
const engine = { package: 'semPower', version: '2.2.0' } as PowerResult['engine'];

describe('power analysis card', () => {
  it('starts with the model’s df when the model has results; options from a file are bounded', () => {
    expect(t.defaults(ctx()).dfSource).toBe('model');
    expect(t.defaults(ctx({ cb: null })).dfSource).toBe('manual');
    const p = t.parseOptions({
      analysis: 'parameter',
      measure: 'GFI',
      effect: 5,
      alpha: 0.9,
      power: '0.9',
      n: 1.5,
      param: { lhs: 'A', op: '~~', rhs: 'B' },
      df: '12',
    })!;
    expect(p).toMatchObject({
      analysis: 'parameter',
      measure: 'GFI',
      effect: 0.9999,
      alpha: 0.5,
      power: 0.9,
      n: 2,
      df: 12,
      param: { lhs: 'A', op: '~~', rhs: 'B' },
    });
    expect(
      t.parseOptions({ param: { lhs: 'A', op: 'system(', rhs: 'B' }, analysis: 'nope' }),
    ).toMatchObject({ param: null, analysis: 'apriori' });
    expect(t.parseOptions(null)).toBeNull();
  });

  it('lists free, unlabelled loadings, regressions and covariances as testable parameters', () => {
    expect(powerParams(ctx())).toEqual([
      { lhs: 'A', op: '=~', rhs: 'a2' },
      { lhs: 'A', op: '~~', rhs: 'B' },
    ]);
    expect(powerParams(ctx({ cb: null }))).toEqual([]);
  });

  it('builds the bridge input: the model’s df and observed variables, or the entered ones', () => {
    expect(powerInput(o({ dfSource: 'model', analysis: 'apriori', power: 0.9 }), ctx())).toEqual({
      analysis: 'apriori',
      alpha: 0.05,
      measure: 'RMSEA',
      effect: 0.05,
      df: 8,
      power: 0.9,
    });
    expect(
      powerInput(
        o({ dfSource: 'model', measure: 'AGFI', effect: 0.9, analysis: 'posthoc', n: 300 }),
        ctx(),
      ),
    ).toEqual({
      analysis: 'posthoc',
      alpha: 0.05,
      measure: 'AGFI',
      effect: 0.9,
      df: 8,
      p: 6,
      n: 300,
    });
    expect(
      powerInput(o({ analysis: 'compromise', df: 200, abratio: 2, n: 250 }), ctx()),
    ).toMatchObject({ analysis: 'compromise', df: 200, n: 250, abratio: 2 });
    expect(() => powerInput(o({ dfSource: 'model' }), ctx({ cb: null }))).toThrow(
      /degrees of freedom/,
    );
    expect(
      powerInput(
        o({
          analysis: 'parameter',
          param: { lhs: 'A', op: '~~', rhs: 'B' },
          value: 0.1,
          paramType: 'posthoc',
          n: 80,
        }),
        ctx(),
      ),
    ).toEqual({
      analysis: 'parameter',
      alpha: 0.05,
      type: 'posthoc',
      param: { lhs: 'A', op: '~~', rhs: 'B', value: 0.1 },
      n: 80,
    });
    expect(
      powerInput(
        o({ analysis: 'equivalence', equivSource: 'manual', chisq: 85.3, edf: 24, en: 301 }),
        ctx(),
      ),
    ).toEqual({
      analysis: 'equivalence',
      alpha: 0.05,
      source: 'manual',
      chisq: 85.3,
      df: 24,
      n: 301,
    });
  });

  it('fits the model only when the analysis reads it, and says what it needs', () => {
    expect(
      t.fitsModel instanceof Function &&
        t.fitsModel(o({ analysis: 'apriori', dfSource: 'manual' })),
    ).toBe(false);
    expect(t.fitsModel instanceof Function && t.fitsModel(o({ analysis: 'parameter' }))).toBe(true);
    expect(
      t.fitsModel instanceof Function &&
        t.fitsModel(o({ analysis: 'equivalence', equivSource: 'model' })),
    ).toBe(true);
    expect(
      t.blocked(
        o({ analysis: 'apriori', dfSource: 'manual' }),
        ctx({ data: null, model: undefined }),
      ),
    ).toBeNull();
    expect(t.blocked(o({ analysis: 'parameter' }), ctx())).toMatch(/Choose the parameter/);
    expect(
      t.blocked(
        o({ analysis: 'parameter', param: { lhs: 'A', op: '~~', rhs: 'B' } }),
        ctx({ settings: { ...DEFAULT_SETTINGS, method: 'pls' } }),
      ),
    ).toMatch(/CB-SEM/);
    expect(t.fingerprint(o({ dfSource: 'manual' }), ctx())).toBe(
      t.fingerprint(o({ dfSource: 'manual' }), ctx({ data: null })),
    );
    expect(t.fingerprint(o({ dfSource: 'model' }), ctx())).not.toBe(
      t.fingerprint(o({ dfSource: 'model' }), ctx({ cb: { ...cb, fit: { ...cb.fit, df: 9 } } })),
    );
  });

  it('shows the N needed with its power curve, the parameter’s power, and the equivalence test against adjusted cutoffs', () => {
    const curve = { n: [10, 100, 154, 300], power: [0.1, 0.7, 0.951, 0.999] };
    const a: PowerResult = {
      analysis: 'apriori',
      type: 'apriori',
      alpha: 0.05,
      beta: 0.049,
      power: 0.951,
      n: 154,
      df: 200,
      ncp: 76.5,
      chiCrit: 233.99,
      fmin: 0.5,
      rmsea: 0.05,
      mc: 0.7788,
      curve,
      warnings: [],
      engine,
    };
    const h = renderToStaticMarkup(
      <t.View result={a} options={o({ df: 200, power: 0.95 })} current />,
    );
    expect(h).toContain('N needed: 154');
    expect(h).toContain('aria-label="Power curve"');
    // The curve's key, inside its SVG: the curve, the dot at N = 154 and the .80 line.
    const svg = h.match(/<svg[^>]*aria-label="Power curve"[\s\S]*?<\/svg>/)![0];
    expect(svg).toContain('aria-label="Legend"');
    expect(svg).toContain('class="plot-panel"');
    for (const k of ['>Power</text>', '>N = 154: power 0.951</text>', '>Power .80</text>'])
      expect(svg).toContain(k);
    const p: PowerResult = {
      analysis: 'parameter',
      type: 'apriori',
      alpha: 0.05,
      power: 0.805,
      n: 59,
      df: 1,
      ncp: 7.94,
      fmin: 0.13697,
      estimate: 0.408,
      sampleN: 301,
      param: { lhs: 'visual', op: '~~', rhs: 'textual', value: 0 },
      curve,
      warnings: [],
      engine,
    };
    expect(
      renderToStaticMarkup(<t.View result={p} options={o({ analysis: 'parameter' })} current />),
    ).toContain('N needed to detect visual ~~ textual: 59');
    const e: PowerResult = {
      analysis: 'equivalence',
      chisq: 85.31,
      df: 24,
      n: 301,
      rmsea: 0.092,
      rmseaT: 0.1137,
      ncpT: 81,
      cutoffs: [0.048, 0.075, 0.103, 0.122],
      verdict: 'mediocre',
      warnings: [],
      engine,
    };
    const eh = renderToStaticMarkup(
      <t.View result={e} options={o({ analysis: 'equivalence' })} current />,
    );
    expect(eh).toContain('RMSEA equivalence test: mediocre fit');
    expect(eh).toContain('0.103 – 0.122');
    // (the sample-size convention: N, as dynamic::equivTest; the paper's n = N − 1 said)
    expect(eh).toContain('Yuan et al. write their formulas with n = N − 1');
  });

  it('builds the RMSEA fit-test and n_max inputs, blocks εa on the wrong side, and reads them from files', () => {
    expect(powerInput(o({ analysis: 'rmseafit', df: 10 }), ctx())).toEqual({
      analysis: 'rmseafit',
      alpha: 0.05,
      test: 'notclose',
      e0: 0.05,
      ea: 0.01,
      df: 10,
      type: 'apriori',
      power: 0.8,
    });
    expect(
      powerInput(o({ analysis: 'rmseafit', dfSource: 'model', fitType: 'posthoc', n: 400 }), ctx()),
    ).toMatchObject({ df: 8, type: 'posthoc', n: 400 });
    expect(powerInput(o({ analysis: 'nmax' }), ctx())).toEqual({
      analysis: 'nmax',
      alpha: 0.05,
      power: 0.8,
      gamma: 0.3,
      rho: 0.7,
    });
    expect(t.blocked(o({ analysis: 'rmseafit', test: 'close', ea: 0.03 }), ctx())).toMatch(
      /εa above ε0/,
    );
    expect(t.blocked(o({ analysis: 'nmax', power: 0.05, alpha: 0.05 }), ctx())).toMatch(
      /must be above α/,
    );
    expect(t.blocked(o({ analysis: 'nmax', power: 0.051, alpha: 0.05 }), ctx())).toBeNull();
    expect(t.blocked(o({ analysis: 'rmseafit', test: 'notclose', ea: 0.08 }), ctx())).toMatch(
      /εa below ε0/,
    );
    expect(t.blocked(o({ analysis: 'nmax' }), ctx({ cb: null }))).toBeNull();
    expect((t.fitsModel as (o: PowerOptions) => boolean)(o({ analysis: 'nmax' }))).toBe(false);
    const p = t.parseOptions({ analysis: 'rmseafit', test: 'close', e0: 2, gamma: -1, rho: 0.5 })!;
    expect(p.analysis).toBe('rmseafit');
    expect(p.test).toBe('close');
    expect(p.ea).toBe(0.08);
    expect(p.e0).toBe(0.999);
    expect(p.gamma).toBe(0.0001);
    expect(p.rho).toBe(0.5);
    expect(t.summary!(o({ analysis: 'nmax' }))).toBe('n_max · γ 0.3 · |ρ| ≤ 0.7 · power 0.8');
  });

  it('shows the test of not-close fit with its curve, and n_max with its Table 2 row', () => {
    const stats = { package: 'stats', version: '4.6.2' } as PowerResult['engine'];
    const f: PowerResult = {
      analysis: 'rmseafit',
      test: 'notclose',
      type: 'apriori',
      alpha: 0.05,
      power: 0.80008,
      n: 750,
      df: 10,
      chiCrit: 14.4457,
      e0: 0.05,
      ea: 0.01,
      ncp0: 18.725,
      ncpa: 0.749,
      curve: { n: [10, 750, 2000], power: [0.05, 0.8, 0.99] },
      warnings: [],
      engine: stats,
    };
    const h = renderToStaticMarkup(
      <t.View result={f} options={o({ analysis: 'rmseafit' })} current />,
    );
    expect(h).toContain('N needed for the test of not-close fit: 750 (power 0.800)');
    expect(h).toContain('RMSEA ≥ 0.050');
    // (the noncentralities with their decimals; only df and N are whole numbers)
    expect(h).toContain('18.7250');
    expect(h).toContain('0.7490');
    expect(h).toContain('Hancock &amp; Freeman (2001)');
    expect(h).toContain('aria-label="Power curve"');
    const n: PowerResult = {
      analysis: 'nmax',
      alpha: 0.05,
      power: 0.8,
      gamma: 0.3,
      rho: 0.7,
      lambda: 7.8488605,
      nExact: 168.044,
      n: 169,
      grid: { rho: [0.9, 0.7, 0], n: [457, 169, 85] },
      warnings: [],
      engine: stats,
    };
    const nh = renderToStaticMarkup(
      <t.View result={n} options={o({ analysis: 'nmax' })} current />,
    );
    expect(nh).toContain('n_max: 169');
    expect(nh).toContain('Hancock &amp; Feng (2026');
    for (const k of ['|ρ| ≤ 0.9', 'ρ = 0', '>457<', '>85<']) expect(nh).toContain(k);
  });
});

// The value cell next to a row's label in a rendered two-column table: its class and its text.
const valueCell = (html: string, label: string) => {
  const m = html.match(new RegExp(`<td[^>]*>${label}</td><td class="([^"]*)"[^>]*>([^<]*)</td>`));
  return m ? { cls: m[1].trim(), text: m[2] } : null;
};
// The controls of the options form by their labels (the form is a plain function of its props, so its element tree
// can be walked without rendering it).
type El = { props?: { label?: string; children?: unknown; [k: string]: unknown } };
const controls = (node: unknown, out: Record<string, El['props']> = {}) => {
  if (Array.isArray(node)) node.forEach((n) => controls(n, out));
  else if (node && typeof node === 'object' && 'props' in node) {
    const p = (node as El).props!;
    if (typeof p.label === 'string') out[p.label] = p;
    controls(p.children, out);
  }
  return out;
};
const form = (opts: PowerOptions) => {
  const set = vi.fn();
  const Form = t.Options as unknown as (p: object) => unknown;
  const tree = Form({ options: opts, set, ctx: ctx(), disabled: false });
  return {
    set,
    c: controls(tree),
    html: renderToStaticMarkup(<t.Options options={opts} set={set} ctx={ctx()} disabled={false} />),
  };
};

describe('power analysis card: RMSEA fit tests and n_max', () => {
  it('shows the test of close fit post hoc: H0 with ≤, power at N, α as a p-value, whole df and N, and leaves out what R did not send', () => {
    const f: PowerResult = {
      analysis: 'rmseafit',
      test: 'close',
      type: 'posthoc',
      alpha: 0.05,
      power: 0.4567,
      n: 200,
      df: 12,
      e0: 0.05,
      ea: 0.08,
      ncp0: 5.97,
      ncpa: 15.2832,
      curve: { n: [10, 200, 1000], power: [0.05, 0.4567, 0.99] },
      warnings: [],
      engine,
    };
    const h = renderToStaticMarkup(
      <t.View result={f} options={o({ analysis: 'rmseafit', test: 'close' })} current />,
    );
    expect(h).toContain('Power of the test of close fit at N = 200: 0.457');
    expect(h).not.toContain('N needed');
    expect(h).toContain('<th></th><th>Value</th>');
    expect(valueCell(h, 'H0')!.text).toBe('RMSEA ≤ 0.050');
    expect(valueCell(h, 'RMSEA under the alternative \\(εa\\)')!.text).toBe('0.0800');
    // (df and N whole; the power and the noncentralities with four decimals; α as a p-value)
    expect(valueCell(h, 'df')!.text).toBe('12');
    expect(valueCell(h, 'N')!.text).toBe('200');
    expect(valueCell(h, 'Power')!.text).toBe('0.4567');
    expect(valueCell(h, 'α')).toEqual({ cls: 'dim', text: '0.050 ' });
    expect(valueCell(h, 'Noncentrality under H0, \\(N − 1\\)·df·ε0²')!.text).toBe('5.9700');
    expect(valueCell(h, 'Noncentrality under the alternative, \\(N − 1\\)·df·εa²')!.text).toBe(
      '15.2832',
    );
    // (no critical χ² in the reply: no row for it)
    expect(h).not.toContain('Critical χ²');
    expect(h).toContain('The test of close fit rejects H0 when χ² exceeds');
    expect(h).not.toContain('N: the smallest N');
    expect(h).toContain('Test of close fit, ε0 = 0.050, εa = 0.080');
    expect(h).toContain('aria-label="Power curve"');
  });

  it('shows the N needed as a whole number, the critical χ² with decimals, and no curve when R sent none', () => {
    const f: PowerResult = {
      analysis: 'rmseafit',
      test: 'notclose',
      type: 'apriori',
      alpha: 0.01,
      power: 0.8,
      n: 1234,
      chiCrit: 3.25,
      e0: 0.05,
      ea: 0.01,
      warnings: [],
      engine,
    };
    const h = renderToStaticMarkup(
      <t.View result={f} options={o({ analysis: 'rmseafit' })} current />,
    );
    expect(h).toContain('N needed for the test of not-close fit: 1234 (power 0.800)');
    expect(valueCell(h, 'N needed')!.text).toBe('1234');
    expect(h).toContain('N: the smallest N with at least the power asked for.');
    expect(valueCell(h, 'Critical χ²')!.text).toBe('3.2500');
    expect(valueCell(h, 'α')).toEqual({ cls: 'good', text: '0.010 *' });
    expect(h).not.toContain('>df<');
    expect(h).not.toContain('aria-label="Power curve"');
  });

  it('shows n_max’s row in its columns and the grid by bound, and dashes for values R did not send', () => {
    const n: PowerResult = {
      analysis: 'nmax',
      alpha: 0.05,
      power: 0.8,
      gamma: 0.3,
      rho: 0.7,
      lambda: 7.8488605,
      nExact: 168.044,
      n: 169,
      grid: { rho: [0.7, 0], n: [169, 85] },
      warnings: [],
      engine,
    };
    const h = renderToStaticMarkup(<t.View result={n} options={o({ analysis: 'nmax' })} current />);
    expect(h).toContain(
      '<th>γ</th><th>|ρ| bound</th><th>α</th><th>Power</th><th>λ</th><th>n_max (exact)</th><th>n_max</th>',
    );
    const row = h.match(/<tbody><tr>([\s\S]*?)<\/tr>/)![1];
    expect([...row.matchAll(/>([^<]*)<\/td>/g)].map((m) => m[1])).toEqual([
      '0.300',
      '0.700',
      '0.050',
      '0.800',
      '7.8489',
      '168.04',
      '169',
    ]);
    expect(h).toContain('n_max for γ = 0.300 by collinearity bound');
    expect(h).toContain('<th>|ρ| ≤ 0.7</th><th>ρ = 0</th>');
    const bare = renderToStaticMarkup(
      <t.View result={{ analysis: 'nmax', warnings: [], engine }} options={o()} current />,
    );
    const bareRow = bare.match(/<tbody><tr>([\s\S]*?)<\/tr>/)![1];
    expect([...bareRow.matchAll(/>([^<]*)<\/td>/g)].map((m) => m[1])).toEqual(Array(7).fill('—'));
    // (no grid: an empty table rather than a made-up bound)
    expect(bare).toContain('n_max for γ = 0.000 by collinearity bound');
    expect(bare).not.toContain('NaN');
    expect(bare).not.toContain('|ρ| ≤');
    expect(bare).toContain('<tbody><tr></tr></tbody>');
  });

  it('blocks εa on the wrong side of ε0 (equal included) only for the matching RMSEA fit test', () => {
    const fit = (p: Partial<PowerOptions>) =>
      t.blocked(o({ analysis: 'rmseafit', dfSource: 'manual', ...p }), ctx());
    expect(fit({ test: 'close', e0: 0.05, ea: 0.05 })).toMatch(/close fit needs εa above ε0/);
    expect(fit({ test: 'close', e0: 0.05, ea: 0.0501 })).toBeNull();
    expect(fit({ test: 'notclose', e0: 0.05, ea: 0.05 })).toMatch(
      /not-close fit needs εa below ε0/,
    );
    expect(fit({ test: 'notclose', e0: 0.05, ea: 0.0499 })).toBeNull();
    // (the other analyses keep the fit-test options from before but do not use them)
    for (const test of ['close', 'notclose'] as const)
      for (const ea of [0.01, 0.05, 0.08])
        expect(t.blocked(o({ analysis: 'apriori', test, e0: 0.05, ea }), ctx())).toBeNull();
  });

  it('reads the fit test’s defaults from files without them, and the post hoc choice when given', () => {
    expect(t.parseOptions({})).toMatchObject({
      test: 'notclose',
      e0: 0.05,
      ea: 0.01,
      fitType: 'apriori',
      gamma: 0.3,
      rho: 0.7,
    });
    expect(t.parseOptions({ test: 'notclose', fitType: 'posthoc', ea: 0.02 })).toMatchObject({
      test: 'notclose',
      fitType: 'posthoc',
      ea: 0.02,
    });
    expect(t.parseOptions({ rho: 1, gamma: 1 })).toMatchObject({ rho: 0.9999, gamma: 0.9999 });
    expect(t.defaults(ctx({ cb: null }))).toMatchObject({
      test: 'notclose',
      e0: 0.05,
      ea: 0.01,
      fitType: 'apriori',
      gamma: 0.3,
      rho: 0.7,
    });
  });

  it('summarises the RMSEA fit test by test, target and df, and n_max only for n_max', () => {
    expect(t.summary!(o({ analysis: 'rmseafit', test: 'close', ea: 0.08, df: 12 }))).toBe(
      'Test of close fit · ε0 0.05, εa 0.08 · df 12 · power 0.8',
    );
    expect(
      t.summary!(o({ analysis: 'rmseafit', fitType: 'posthoc', n: 400, dfSource: 'model' })),
    ).toBe('Test of not-close fit · ε0 0.05, εa 0.01 · df of the model · N 400');
    expect(t.summary!(o({ analysis: 'apriori', df: 12 }))).toBe(
      'A priori (N) · RMSEA 0.05 · df 12',
    );
  });

  it('asks for the RMSEA fit test’s ε0, εa and target, with the hint for the test chosen, and resets εa with the test', () => {
    const close = form(o({ analysis: 'rmseafit', test: 'close', ea: 0.08 }));
    expect(close.html).toContain('Close fit (H0: RMSEA ≤ ε0)');
    expect(close.html).toContain('Not-close fit (H0: RMSEA ≥ ε0)');
    expect(close.html).toContain('Rejecting it says the model fits badly.');
    expect(close.html).toContain('The N needed');
    expect(close.html).toContain('The power at N');
    expect(close.c['Test']!.hint).toMatch(
      /^MacCallum, Browne & Sugawara \(1996\): the power to reject close fit/,
    );
    expect(close.c['Test']!.options).toEqual([
      ['close', 'Close fit (H0: RMSEA ≤ ε0)'],
      ['notclose', 'Not-close fit (H0: RMSEA ≥ ε0)'],
    ]);
    expect(close.c['Find']!.options).toEqual([
      ['apriori', 'The N needed'],
      ['posthoc', 'The power at N'],
    ]);
    expect(close.c['RMSEA under H0 (ε0)']).toMatchObject({ lo: 0, hi: 0.999, fallback: 0.05 });
    expect(close.c['RMSEA under the alternative (εa)']).toMatchObject({ fallback: 0.08 });
    (close.c['Test']!.onChange as (v: string) => void)('notclose');
    expect(close.set).toHaveBeenLastCalledWith(
      expect.objectContaining({ test: 'notclose', ea: 0.01, e0: 0.05 }),
    );
    (close.c['RMSEA under H0 (ε0)']!.onChange as (v: number) => void)(0.06);
    expect(close.set).toHaveBeenLastCalledWith(expect.objectContaining({ e0: 0.06, ea: 0.08 }));
    (close.c['RMSEA under the alternative (εa)']!.onChange as (v: number) => void)(0.1);
    expect(close.set).toHaveBeenLastCalledWith(expect.objectContaining({ ea: 0.1, e0: 0.05 }));
    (close.c['Find']!.onChange as (v: string) => void)('posthoc');
    expect(close.set).toHaveBeenLastCalledWith(expect.objectContaining({ fitType: 'posthoc' }));

    const notclose = form(o({ analysis: 'rmseafit' }));
    expect(notclose.c['Test']!.hint).toMatch(/Hancock & Freeman \(2001\)/);
    expect(notclose.c['RMSEA under the alternative (εa)']).toMatchObject({ fallback: 0.01 });
    (notclose.c['Test']!.onChange as (v: string) => void)('close');
    expect(notclose.set).toHaveBeenLastCalledWith(
      expect.objectContaining({ test: 'close', ea: 0.08 }),
    );

    // (the other analyses do not ask for them)
    expect(form(o({ analysis: 'apriori' })).c['Test']).toBeUndefined();
  });

  it('asks n_max for the slope and the collinearity bound, within their ranges', () => {
    const n = form(o({ analysis: 'nmax' }));
    expect(n.html).toContain('Hancock &amp; Feng (2026)');
    expect(n.c['Smallest slope of interest (γ)']).toMatchObject({
      value: 0.3,
      lo: 0.0001,
      hi: 0.9999,
      fallback: 0.3,
    });
    expect(n.c['Collinearity bound |ρ|']).toMatchObject({
      value: 0.7,
      lo: 0,
      hi: 0.9999,
      fallback: 0.7,
    });
    (n.c['Smallest slope of interest (γ)']!.onChange as (v: number) => void)(0.2);
    expect(n.set).toHaveBeenLastCalledWith(expect.objectContaining({ gamma: 0.2, rho: 0.7 }));
    (n.c['Collinearity bound |ρ|']!.onChange as (v: number) => void)(0.5);
    expect(n.set).toHaveBeenLastCalledWith(expect.objectContaining({ rho: 0.5, gamma: 0.3 }));
    const other = form(o({ analysis: 'apriori' }));
    expect(other.c['Smallest slope of interest (γ)']).toBeUndefined();
    expect(other.html).not.toContain('Hancock &amp; Feng');
  });
});
