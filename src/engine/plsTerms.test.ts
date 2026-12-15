// Interaction terms in the PLS engine: how a model with terms is assembled from its spec
// (refusals, implied lower-order terms and main effects, no duplicates), how the terms'
// effects are reported, and the binary-moderator reading. Cases the core mutation run
// (stryker.engine-core) showed no test would notice.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCsv } from './dataset';
import { binaryModeration, estimatePls } from './pls';
import { latentMoments, momentRegression } from './plscMoments';
import { sd } from './stats';
import { interactionName, type Dataset, type ModelSpec } from './types';

const fx = join(__dirname, '__fixtures__');
const mobi = (): Dataset => parseCsv(readFileSync(join(fx, 'mobi.csv'), 'utf8')).dataset;
const ITEMS: Record<string, string[]> = {
  EXPE: ['CUEX1', 'CUEX2', 'CUEX3'],
  QUAL: ['PERQ1', 'PERQ2', 'PERQ3', 'PERQ4', 'PERQ5', 'PERQ6', 'PERQ7'],
  VAL: ['PERV1', 'PERV2'],
  SAT: ['CUSA1', 'CUSA2', 'CUSA3'],
};
const K = (name: string) => ({
  name,
  mode: 'A' as const,
  type: 'factor' as const,
  indicators: ITEMS[name],
});
const paths = (...p: [string, string][]) => p.map(([from, to]) => ({ from, to }));
const moderation: ModelSpec = {
  constructs: ['EXPE', 'QUAL', 'SAT'].map(K),
  paths: paths(['EXPE', 'SAT'], ['QUAL', 'SAT']),
  moderations: [{ from: 'EXPE', moderator: 'QUAL', to: 'SAT' }],
};
const three: ModelSpec = {
  constructs: ['EXPE', 'QUAL', 'VAL', 'SAT'].map(K),
  paths: paths(['EXPE', 'SAT'], ['QUAL', 'SAT']),
  threeWay: [{ from: 'EXPE', moderator: 'QUAL', moderator2: 'VAL', to: 'SAT' }],
};
const at = (r: { constructs: string[] }, name: string) => r.constructs.indexOf(name);

describe('a model with terms refuses', () => {
  it('a moderation naming an unknown construct, wherever it names it', () => {
    for (const mo of [
      { from: 'NOPE', moderator: 'QUAL', to: 'SAT' },
      { from: 'EXPE', moderator: 'NOPE', to: 'SAT' },
      { from: 'EXPE', moderator: 'QUAL', to: 'NOPE' },
    ]) {
      expect(() => estimatePls(mobi(), { ...moderation, moderations: [mo] })).toThrow(
        `Moderation ${mo.moderator} on ${mo.from} → ${mo.to} references an unknown construct.`,
      );
    }
  });
  it('a moderation of a path the model does not have', () => {
    expect(() =>
      estimatePls(mobi(), {
        ...moderation,
        paths: paths(['QUAL', 'SAT']),
        moderations: [{ from: 'EXPE', moderator: 'QUAL', to: 'SAT' }],
      }),
    ).toThrow('QUAL moderates EXPE → SAT, but that path is not in the model.');
  });
  it('a three-way term naming an unknown construct (its main effect is the first to name it)', () => {
    expect(() =>
      estimatePls(mobi(), {
        ...three,
        constructs: three.constructs.filter((c) => c.name !== 'VAL'),
      }),
    ).toThrow('Path VAL → SAT references an unknown construct.');
  });
  it('a three-way term on a path the model does not have, naming it', () => {
    expect(() => estimatePls(mobi(), { ...three, paths: paths(['QUAL', 'SAT']) })).toThrow(
      'EXPE × QUAL × VAL acts on EXPE → SAT, but that path is not in the model.',
    );
  });
  it('an interaction method it does not know', () => {
    expect(() =>
      estimatePls(mobi(), {
        ...moderation,
        moderations: [
          { from: 'EXPE', moderator: 'QUAL', to: 'SAT', method: 'nonsense' as 'orthogonal' },
        ],
      }),
    ).toThrow('Invalid interaction method.');
  });
});

describe('sampling weights with terms or as an indicator', () => {
  const weighted = (spec: ModelSpec) => {
    const d = mobi();
    const w = Float64Array.from(d.cols[0], (_, r) => 1 + (r % 3));
    return { data: { ...d, names: [...d.names, 'W'], cols: [...d.cols, w] }, spec };
  };
  it('are refused with PLSc and an interaction or a three-way term', () => {
    for (const spec of [moderation, three]) {
      const { data } = weighted(spec);
      expect(() => estimatePls(data, { ...spec, weights: 'W' }, { consistent: true })).toThrow(
        'Interaction terms with PLSc cannot be combined with sampling weights; switch consistent PLS off.',
      );
    }
    const { data } = weighted(moderation);
    expect(estimatePls(data, { ...moderation, weights: 'W' }).converged).toBe(true);
  });
  it('are refused when the weights column is also an indicator', () => {
    const { data } = weighted(moderation);
    expect(() => estimatePls(data, { ...moderation, weights: 'CUEX1' })).toThrow(
      '“CUEX1” cannot be both the sampling weights and an indicator.',
    );
  });
  it('refuse an indicator that is constant, naming it', () => {
    const { data } = weighted(moderation);
    const k = data.names.indexOf('CUEX2');
    const cols = data.cols.map((c, i) => (i === k ? new Float64Array(c.length).fill(4) : c));
    expect(() => estimatePls({ ...data, cols }, { ...moderation, weights: 'W' })).toThrow(
      '"CUEX2" has zero (weighted) variance.',
    );
  });
  it('that are missing from the data are reported by name', () => {
    expect(() => estimatePls(mobi(), { ...moderation, weights: 'NOWT' })).toThrow(/NOWT/);
  });
  it('report scores as weighted composites of the weighted-standardised items, with or without terms', () => {
    for (const spec of [moderation, { ...moderation, moderations: [] }]) {
      const { data } = weighted(spec);
      const r = estimatePls(data, { ...spec, weights: 'W' });
      const w = data.cols[data.names.length - 1];
      const sw = w.reduce((s, v) => s + v, 0);
      // weighted mean 0 exactly; the algorithm's √w-premultiplied scores are not
      for (const y of r.scores) {
        expect(Math.abs(y.reduce((s, v, i) => s + v * w[i], 0) / sw)).toBeLessThan(1e-10);
      }
    }
  });
});

describe('a three-way term brings its lower-order terms and main effects', () => {
  it('once each, also when the model already has them (in either order)', () => {
    const own = estimatePls(mobi(), three);
    const given = estimatePls(mobi(), {
      ...three,
      paths: paths(['EXPE', 'SAT'], ['QUAL', 'SAT'], ['VAL', 'SAT']),
      moderations: [{ from: 'QUAL', moderator: 'EXPE', to: 'SAT' }],
    });
    // the reversed EXPE–QUAL term is the same term: no second one, and the same estimates
    expect(given.constructs.filter((c) => c.includes('×'))).toHaveLength(4);
    expect(own.constructs.filter((c) => c.includes('×'))).toHaveLength(4);
    const j = at(own, 'SAT');
    expect(given.rSquared[at(given, 'SAT')]).toBeCloseTo(own.rSquared[j] as number, 10);
    for (const c of ['EXPE', 'QUAL', 'VAL']) {
      expect(given.pathCoef[at(given, c)][at(given, 'SAT')], c).toBeCloseTo(
        own.pathCoef[at(own, c)][j],
        10,
      );
    }
  });
});

describe('the effects of a term', () => {
  it('report the total effect of a term per unit of the product of scores, like its path', () => {
    const r = estimatePls(mobi(), moderation);
    const t = at(r, interactionName('EXPE', 'QUAL')),
      j = at(r, 'SAT');
    expect(r.totalEffects[t][j]).toBeCloseTo(r.pathCoef[t][j], 12);
  });
  it('quadratic terms are two-stage whatever method is asked for', () => {
    const quad = (method?: 'product_indicator') => ({
      constructs: ['QUAL', 'SAT'].map(K),
      paths: paths(['QUAL', 'SAT']),
      moderations: [{ from: 'QUAL', moderator: 'QUAL', to: 'SAT', ...(method ? { method } : {}) }],
    });
    const a = estimatePls(mobi(), quad());
    const b = estimatePls(mobi(), quad('product_indicator'));
    expect(b.pathCoef).toEqual(a.pathCoef);
    expect(b.moderations[0].method).toBe('two_stage');
  });
  it('with PLSc, give f² from the R² of the equation without a predictor, on the same latent moments', () => {
    const r = estimatePls(mobi(), moderation, { consistent: true });
    const [e, q, j] = ['EXPE', 'QUAL', 'SAT'].map((c) => at(r, c));
    const t = at(r, interactionName('EXPE', 'QUAL'));
    const moment = latentMoments(
      [r.scores[e], r.scores[q], r.scores[j]],
      [e, q, j].map((k) => r.quality[k].rhoA as number),
    );
    const r2 = r.rSquared[j] as number;
    const without = (regressors: number[][]) => momentRegression(moment, 2, regressors).r2;
    const f2 = (r2Without: number) => (r2 - r2Without) / (1 - r2);
    expect(r.fSquare[t][j]).toBeCloseTo(f2(without([[0], [1]])), 8);
    expect(r.fSquare[e][j]).toBeCloseTo(f2(without([[1], [0, 1]])), 8);
    expect(r.fSquare[q][j]).toBeCloseTo(f2(without([[0], [0, 1]])), 8);
    expect(r.fSquare[e][j]).not.toBeCloseTo(r.fSquare[q][j] as number, 4);
  });
});

describe('a binary moderator', () => {
  it('reads the group difference per unit of the moderator as coded, ignoring missing values', () => {
    const d = [1, 1, 3, 3, NaN, 3];
    const b = binaryModeration(0.4, 0.2, 0.1, d)!;
    const s = sd(Float64Array.from([1, 1, 3, 3, 3]));
    expect(b.low).toBe(1);
    expect(b.high).toBe(3);
    expect(b.groupDifference).toBeCloseTo((0.2 * 2) / s, 12);
    expect(b.difference).toBeCloseTo((0.1 * 2) / s, 12);
  });
});

// Cases the core mutation hand-check (scripts/mutation/staticMutants.mjs) showed no test would notice.
describe('terms: what the mutation hand-check showed untested', () => {
  const LOY = {
    name: 'LOY',
    mode: 'A' as const,
    type: 'factor' as const,
    indicators: ['CUSL1', 'CUSL2', 'CUSL3'],
  };
  const has = (r: { constructs: string[]; pathCoef: number[][] }, from: string, to: string) =>
    at(r, from) >= 0 && r.pathCoef[at(r, from)][at(r, to)] !== 0;

  it('a term on a path the model lacks is refused although its construct has other paths', () => {
    // (EXPE → VAL exists, EXPE → SAT does not)
    expect(() =>
      estimatePls(mobi(), { ...three, paths: paths(['EXPE', 'VAL'], ['QUAL', 'SAT']) }),
    ).toThrow('EXPE × QUAL × VAL acts on EXPE → SAT, but that path is not in the model.');
    expect(() =>
      estimatePls(mobi(), { ...moderation, paths: paths(['EXPE', 'QUAL'], ['QUAL', 'SAT']) }),
    ).toThrow('QUAL moderates EXPE → SAT, but that path is not in the model.');
  });

  it('a three-way term adds a moderator’s main effect on its outcome, though the moderator has other paths', () => {
    const r = estimatePls(mobi(), {
      ...three,
      paths: paths(['EXPE', 'SAT'], ['QUAL', 'SAT'], ['VAL', 'QUAL']),
    });
    expect(has(r, 'VAL', 'SAT')).toBe(true);
  });

  it('a three-way term adds its two-way terms, unless the model has that very one', () => {
    // (a moderation of the same pair on another outcome, or one sharing a construct, is not that term)
    const r = estimatePls(mobi(), {
      constructs: [...three.constructs, LOY],
      paths: paths(
        ['EXPE', 'SAT'],
        ['QUAL', 'SAT'],
        ['VAL', 'SAT'],
        ['EXPE', 'LOY'],
        ['SAT', 'LOY'],
      ),
      moderations: [
        { from: 'VAL', moderator: 'EXPE', to: 'SAT' },
        { from: 'EXPE', moderator: 'QUAL', to: 'LOY' },
      ],
      threeWay: three.threeWay,
    });
    for (const [a, b] of [
      ['VAL', 'EXPE'],
      ['EXPE', 'QUAL'],
      ['QUAL', 'VAL'],
    ])
      expect(has(r, interactionName(a, b), 'SAT'), `${a} × ${b}`).toBe(true);
    expect(r.constructs.filter((c) => c === interactionName('VAL', 'EXPE'))).toHaveLength(1);
  });

  it('one interaction moderating paths to two outcomes is one term with a path to each', () => {
    const spec: ModelSpec = {
      constructs: [...['EXPE', 'QUAL', 'SAT'].map(K), LOY],
      paths: paths(
        ['EXPE', 'SAT'],
        ['QUAL', 'SAT'],
        ['EXPE', 'LOY'],
        ['QUAL', 'LOY'],
        ['SAT', 'LOY'],
      ),
      moderations: [
        { from: 'EXPE', moderator: 'QUAL', to: 'SAT' },
        { from: 'EXPE', moderator: 'QUAL', to: 'LOY' },
      ],
    };
    // (it failed: two constructs of one name, the first without paths, "inner proxy … has zero variance")
    for (const method of ['two_stage', 'product_indicator', 'orthogonal'] as const) {
      const r = estimatePls(mobi(), {
        ...spec,
        moderations: spec.moderations!.map((mo) => ({ ...mo, method })),
      });
      const name = interactionName('EXPE', 'QUAL');
      expect(
        r.constructs.filter((c) => c === name),
        method,
      ).toHaveLength(1);
      expect(has(r, name, 'SAT') && has(r, name, 'LOY'), method).toBe(true);
    }
    // the same term with two methods is refused
    expect(() =>
      estimatePls(mobi(), {
        ...spec,
        moderations: [
          { ...spec.moderations![0], method: 'two_stage' },
          { ...spec.moderations![1], method: 'orthogonal' },
        ],
      }),
    ).toThrow(
      `${interactionName('EXPE', 'QUAL')} is set with two different interaction methods; give it one.`,
    );
  });

  it('PLSc with a term: an exogenous construct has no R²', () => {
    const r = estimatePls(mobi(), moderation, { consistent: true });
    expect(r.rSquared[at(r, 'EXPE')]).toBeNull();
    expect(r.rSquared[at(r, 'SAT')]).toBeGreaterThan(0);
  });
});
