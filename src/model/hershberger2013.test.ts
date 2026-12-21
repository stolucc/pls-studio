// Hershberger & Marcoulides (2013), "The problem of equivalent structural models", in Hancock & Mueller (eds.),
// Structural Equation Modeling: A Second Course, 2nd ed., ch. 1, pp. 6–8 and Figure 1.1: three observed variables
// with the printed covariance matrix S; Model 1 is the chain V1 → V2 → V3, Models 2 (V3 → V2 → V1) and 3
// (V1 ← V2 → V3) are equivalent to it. The equivalent-models card's replacing rules (model/equivalent.ts) give both
// and no model that is not equivalent (the collider V1 → V2 ← V3 is not), and the built-in engine reproduces each
// model's printed ML estimates and the common implied matrix. The chapter states no N; the estimates do not depend
// on it with N − 1 (the Wishart likelihood, so the variances are S's own). Recorded without R (evidenceRuns.json).

import { describe, expect, it } from 'vitest';
import { estimateCb } from '../engine/cbsem';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { applyStructure, equivalentModels } from './equivalent';
import { toSpec, type ModelState } from './project';

const V = (id: string) => ({
  id,
  name: id,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: [id.toLowerCase()],
  x: 0,
  y: 0,
  side: 'left' as const,
});
const S = [
  [2.0, 0.94, 1.03],
  [0.94, 1.8, 0.65],
  [1.03, 0.65, 1.5],
];
const data: Dataset = { names: ['v1', 'v2', 'v3'], cols: [], moments: { S, n: 100 } };
const model1: ModelState = {
  constructs: ['V1', 'V2', 'V3'].map(V),
  paths: [
    { id: 'p0', from: 'V1', to: 'V2' },
    { id: 'p1', from: 'V2', to: 'V3' },
  ],
  moderations: [],
};
const fit = (m: ModelState) =>
  estimateCb(data, { ...toSpec(m), likelihood: 'wishart' }, 'casewise', 'ML');
const keyOf = (paths: [string, string][], covs: [string, string][]) =>
  [...paths.map(([a, b]) => `${a}>${b}`), ...covs.map(([a, b]) => `${a}~${b}`)].sort().join(' ');

describe('Hershberger & Marcoulides (2013): three equivalent models (Figure 1.1)', () => {
  const alternatives = equivalentModels(model1).models;
  const keys = alternatives.map((e) => keyOf(e.structure.paths, e.structure.covs));

  it('the replacing rules give Models 2 and 3 and no collider', () => {
    expect(keys).toContain('V2>V1 V3>V2'); // Model 2
    expect(keys).toContain('V2>V1 V2>V3'); // Model 3
    expect(keys).not.toContain('V1>V2 V3>V2');
  });

  const T = 0.0005 + 1e-9;
  const est = (r: ReturnType<typeof fit>, lhs: string, op: string, rhs: string) =>
    r.estimates.find((e) => e.lhs === lhs && e.op === op && e.rhs === rhs)!.est;
  const model = (key: string) => applyStructure(model1, alternatives[keys.indexOf(key)].structure);

  it('Model 1: the printed ML estimates (p. 6)', () => {
    const r = fit(model1);
    near('b V2V1', est(r, 'V2', '~', 'V1'), 0.47, T);
    near('b V3V2', est(r, 'V3', '~', 'V2'), 0.361, T);
    near('c V1', est(r, 'V1', '~~', 'V1'), 2.0, T);
    near('c E2', est(r, 'V2', '~~', 'V2'), 1.358, T);
    near('c E3', est(r, 'V3', '~~', 'V3'), 1.265, T);
  });

  it('Model 2: the printed ML estimates (p. 7)', () => {
    const r = fit(model('V2>V1 V3>V2'));
    near('b V1V2', est(r, 'V1', '~', 'V2'), 0.522, T);
    near('b V2V3', est(r, 'V2', '~', 'V3'), 0.433, T);
    near('c V3', est(r, 'V3', '~~', 'V3'), 1.5, T);
    near('c E1', est(r, 'V1', '~~', 'V1'), 1.509, T);
    near('c E2', est(r, 'V2', '~~', 'V2'), 1.518, T);
  });

  it('Model 3: the printed ML estimates (p. 7)', () => {
    const r = fit(model('V2>V1 V2>V3'));
    near('b V1V2', est(r, 'V1', '~', 'V2'), 0.522, T);
    near('b V3V2', est(r, 'V3', '~', 'V2'), 0.361, T);
    near('c V2', est(r, 'V2', '~~', 'V2'), 1.8, T);
    near('c E1', est(r, 'V1', '~~', 'V1'), 1.509, T);
    near('c E3', est(r, 'V3', '~~', 'V3'), 1.265, T);
  });

  it('every alternative has the same χ² and df as Model 1, and the implied covariance of V1 and V3 is .339', () => {
    const r1 = fit(model1);
    // Σ̂31 = b V2V1 · b V3V2 · c V1 (p. 6)
    near(
      'implied cov(V1, V3)',
      est(r1, 'V2', '~', 'V1') * est(r1, 'V3', '~', 'V2') * est(r1, 'V1', '~~', 'V1'),
      0.339,
      T,
    );
    for (const e of alternatives) {
      const r = fit(applyStructure(model1, e.structure));
      expect(r.fit.chisq).toBeCloseTo(r1.fit.chisq, 6);
      expect(r.fit.df).toBe(r1.fit.df);
    }
  });
});
