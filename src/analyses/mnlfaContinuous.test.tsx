// The MNLFA card for continuous items (mnlfaContinuous.tsx): its options, what blocks it, the request, the reply
// parser and the tables. The numbers themselves: examples/cards/mnlfaContinuous.webr.test.ts against Kolbe et al.
// (2024), their Mplus output and OpenMx.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type ModelState } from '../model/project';
import { mnlfacRequest, mnlfacResult, type MnlfacResult } from '../rengine/mnlfaContinuous';
import { find, mnlfacAnalysis as card, mnlfacInput, waldP } from './mnlfaContinuous';
import type { AnalysisCtx } from './types';

const names = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'male', 'age'];
const ctx: AnalysisCtx = {
  data: {
    names,
    cols: names.map((n, k) =>
      Float64Array.from({ length: 10 }, (_, i) => (n === 'male' ? i % 2 : i * (k + 1))),
    ),
  },
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
  model: {
    constructs: [
      { id: 'A', name: 'A', indicators: ['a1', 'a2', 'a3'] },
      { id: 'B', name: 'B', indicators: ['b1', 'b2', 'b3'] },
    ],
    paths: [],
    moderations: [],
  } as unknown as ModelState,
};

const o = {
  constructs: [],
  moderators: ['male', 'age'],
  procedure: 'steps' as const,
  anchors: [],
  dif: [],
  adjust: 'BH' as const,
  alpha: 0.05,
};

const fit = (logLik: number, npar: number) => ({
  logLik,
  npar,
  aic: -2 * logLik + 2 * npar,
  bic: -2 * logLik + 3 * npar,
  converged: true,
  gradient: 1e-6,
});
const items = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'];
const param = (
  kind: string,
  est: number,
  se: number,
  item?: string | null,
  factor?: unknown,
  moderator?: string,
) => ({
  kind,
  item: item ?? null,
  factor: factor ?? null,
  moderator: moderator ?? null,
  est,
  se,
});
const raw = {
  n: 10,
  items,
  factors: ['A', 'B'],
  factorOf: [1, 1, 1, 2, 2, 2],
  moderators: ['male', 'age'],
  steps: true,
  scalar: fit(-100, 30),
  configural: fit(-90, 42),
  omnibus: { chisq: 20, df: 12, p: 0.07 },
  allButOne: items.map((item, j) => ({ item, chisq: j + 1, df: 4, p: 0.5 })),
  anchors: ['a1', 'a2', 'b1', 'b2'],
  anchorsOnly: fit(-95, 38),
  anchorsPlusOne: [
    { item: 'a3', chisq: 15, df: 4, p: 0.005, bonferroni: 0.01, BH: 0.01 },
    { item: 'b3', chisq: 3, df: 4, p: 0.56, bonferroni: 1, BH: 0.56 },
  ],
  adjust: 'BH',
  alpha: 0.05,
  dif: ['a3'],
  final: {
    ...fit(-97, 34),
    parameters: [
      ...items.flatMap((it, j) => [
        param('intercept', 1 + j, 0.1, it),
        param('loading', 0.8, 0.1, it, j < 3 ? 'A' : 'B'),
        param('residual', 0.5, 0.05, it),
      ]),
      param('intercept', -0.3, 0.1, 'a3', null, 'male'),
      param('loading', 0.2, 0.1, 'a3', 'A', 'male'),
      param('mean', -0.4, 0.13, null, 'B', 'male'),
      param('variance', -0.55, 0.2, null, 'B', 'male'),
      param('correlation', 0.491, 0.141, null, ['A', 'B']),
      param('correlation', 0.04, 0.05, null, ['A', 'B'], 'age'),
    ],
  },
  warnings: [],
  engine: { package: 'stats', version: '4.6.2' },
};

describe('MNLFA card for continuous items', () => {
  it('keeps its options, uses the diagram’s factors and says what is missing', () => {
    expect(card.parseOptions(o)).toEqual(o);
    expect(card.parseOptions({})).toEqual(card.defaults(ctx));
    expect(card.parseOptions({ ...o, adjust: 'holm', alpha: 9 })).toMatchObject({
      adjust: 'BH',
      alpha: 0.2,
    });
    expect(card.blocked!(o, ctx)).toBeNull();
    expect(mnlfacInput(o, ctx).factors.map((f) => f.name)).toEqual(['A', 'B']);
    expect(card.blocked!({ ...o, moderators: [] }, ctx)).toMatch(/at least one moderator/);
    expect(card.blocked!({ ...o, moderators: ['a1'] }, ctx)).toMatch(/item of the factors/);
    expect(card.blocked!({ ...o, moderators: ['zz'] }, ctx)).not.toBeNull();
    expect(card.blocked!({ ...o, anchors: ['a1'] }, ctx)).toMatch(/at least one anchor of B/);
    expect(card.blocked!({ ...o, anchors: ['a1', 'a2', 'a3', 'b1'] }, ctx)).toMatch(
      /Every item of A/,
    );
    expect(card.blocked!({ ...o, procedure: 'model', dif: ['b1', 'b2', 'b3'] }, ctx)).toMatch(
      /one item of B without DIF/,
    );
    expect(card.blocked!({ ...o, procedure: 'model', dif: ['b1'] }, ctx)).toBeNull();
    expect(card.blocked!(o, { ...ctx, model: undefined })).toMatch(/measurement model/);
    expect(card.summary!(o)).toBe('all factors · by male, age');
  });

  it('sends only what the procedure uses', () => {
    const steps = mnlfacInput({ ...o, anchors: ['a1', 'gone'], dif: ['a3'] }, ctx);
    expect(steps.anchors).toEqual(['a1']);
    expect(steps.dif).toEqual([]);
    const model = mnlfacInput({ ...o, procedure: 'model', anchors: ['a1'], dif: ['a3'] }, ctx);
    expect(model.anchors).toEqual([]);
    expect(model.dif).toEqual(['a3']);
    const req = mnlfacRequest(ctx.data!, steps);
    expect(req.data.names).toEqual(['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'male', 'age']);
    expect(req.factors).toEqual([
      { name: 'A', items: ['a1', 'a2', 'a3'] },
      { name: 'B', items: ['b1', 'b2', 'b3'] },
    ]);
    expect(() => mnlfacRequest(ctx.data!, { ...steps, moderators: ['zz'] })).toThrow(
      /not a column/,
    );
  });

  it('reads the reply and finds the parameters', () => {
    const r = mnlfacResult(raw);
    expect(r.omnibus).toEqual({ chisq: 20, df: 12, p: 0.07 });
    expect(r.anchorsPlusOne[0]).toMatchObject({ item: 'a3', BH: 0.01 });
    expect(find(r, 'loading', { item: 'a3', moderator: 'male' })!.est).toBe(0.2);
    expect(find(r, 'correlation', { factor: 'A ↔ B', moderator: null })!.est).toBe(0.491);
    expect(find(r, 'mean', { factor: 'A', moderator: 'male' })).toBeUndefined();
    expect(waldP(1.96, 1)).toBeCloseTo(0.05, 3);
    expect(waldP(1, null)).toBeNull();
    expect(
      mnlfacResult({ ...raw, steps: false, configural: null, omnibus: null }).configural,
    ).toBeNull();
  });

  it('shows the steps, the items with DIF, the impact and the correlation', () => {
    const r: MnlfacResult = mnlfacResult(raw);
    const html = renderToStaticMarkup(<card.View result={r} options={o} current />);
    expect(html).toContain('Step 1: is there DIF at all?');
    expect(html).toContain('Step 2: choosing anchors');
    expect(html).toContain('Step 3: which items have DIF?');
    expect(html).toContain('Benjamini–Hochberg-adjusted p below 0.05');
    expect(html).toContain('Final model: DIF in a3');
    expect(html).toContain('DIF: how the moderators shift the items');
    expect(html).toContain('Impact: the factors’ means and variances');
    // exp(−0.55) = 0.577; tanh(0.491) = 0.455
    expect(html).toContain('0.577');
    expect(html).toContain('A ↔ B 0.455 for the reference person');
  });

  it('shows only the final model when asked for one model', () => {
    const r = mnlfacResult({
      ...raw,
      steps: false,
      configural: null,
      omnibus: null,
      allButOne: [],
      anchorsPlusOne: [],
      dif: [],
    });
    const html = renderToStaticMarkup(
      <card.View result={r} options={{ ...o, procedure: 'model' }} current />,
    );
    expect(html).not.toContain('Step 1');
    expect(html).not.toContain('DIF: how the moderators');
    expect(html).toContain('no item with DIF');
  });
});
