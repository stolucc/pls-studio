// Bowen & Guo (2012), Structural Equation Modeling (Oxford, Pocket Guides to Social Work Research Methods),
// companion website handout "Running a Non-Recursive Model with the General SEM" (Guo, General_SEM2.doc): Bagozzi's
// (1980) performance and job satisfaction of 122 salespeople, fitted in AMOS from the correlations and SDs of the
// LISREL 8 reference guide (the app's eqs-bagozzi example holds the same matrix). Verbal intelligence (x5) and
// performance (y1) are single indicators with a reliability of .85 (error variances 1.998 and .655). Step 1 is the
// measurement model; steps 2–4 test the competing hypotheses about performance (n1) and satisfaction (n2); step 6
// is the reciprocal (nonrecursive) model without the two paths that step 4 found not significant.
//
// AMOS fits the matrix as given with N − 1 (the app's Wishart convention). The handout prints p-values to three
// decimals; two differ from lavaan's in the third decimal (step 4, k2 → n2: .975 printed, .980; step 6, n2 → n1:
// .668 printed, .665), so those two are checked within .006.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset, ModelSpec, PathSpec } from '../engine/types';
import { BAGOZZI_NAMES, BAGOZZI_S } from '../examples/eqs';
import { near } from '../validation/record';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const DATA: Dataset = {
  names: BAGOZZI_NAMES,
  cols: [],
  moments: { S: BAGOZZI_S.map((r) => [...r]), n: 122 },
};

const factor = (name: string, indicators: string[], reliability?: number) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
  ...(reliability === undefined ? {} : { reliability }),
});

// k1 achievement motivation (x1, x2), k2 task-specific self-esteem (x3, x4), k3 verbal intelligence (x5),
// n1 performance (y1), n2 job satisfaction (y2, y3).
const CONSTRUCTS = [
  factor('k1', ['achieve1', 'achieve2']),
  factor('k2', ['esteem1', 'esteem2']),
  factor('k3', ['verbalIQ'], 0.85),
  factor('n1', ['perform'], 0.85),
  factor('n2', ['satisf1', 'satisf2']),
];

const p = (from: string, to: string): PathSpec => ({ from, to });

function model(paths: PathSpec[], disturbances = false): ModelSpec {
  return {
    constructs: CONSTRUCTS,
    paths,
    ...(disturbances ? { covariances: [{ a: 'n1', b: 'n2', kind: 'construct' as const }] } : {}),
    likelihood: 'wishart',
  };
}

async function fit(spec: ModelSpec) {
  const r = await estimateCbLavaan(DATA, spec, 'casewise', 'ML');
  expect(r.converged).toBe(true);
  return r;
}

function pValue(
  r: Awaited<ReturnType<typeof estimateCbLavaan>>,
  lhs: string,
  op: string,
  rhs: string,
): number {
  const e = r.estimates.find(
    (x) =>
      x.op === op &&
      ((x.lhs === lhs && x.rhs === rhs) || (op === '~~' && x.lhs === rhs && x.rhs === lhs)),
  );
  expect(e, `${lhs} ${op} ${rhs}`).toBeDefined();
  return e?.p ?? NaN;
}

const exogenous = ['k1', 'k2', 'k3'];

describe('Bowen & Guo (2012) handout: Bagozzi’s nonrecursive model of performance and satisfaction', () => {
  it('step 1: the measurement model’s R² of x1 and x2 and the n1–n2 correlation', async () => {
    const r = await fit(model([]));
    const r2 = (name: string) =>
      r.r2Indicators[r.indicators.findIndex((i: { name?: string }) => i.name === name)];
    near('R² achieve1 (x1)', r2('achieve1') ?? NaN, 0.335, 0.0005);
    near('R² achieve2 (x2)', r2('achieve2') ?? NaN, 0.398, 0.0005);
    const a = r.constructs.indexOf('n1');
    const b = r.constructs.indexOf('n2');
    near('correlation of n1 and n2', r.lvCor[a][b], 0.553, 0.0005);
  }, 600_000);

  it('step 2 (H1, a spurious correlation): the disturbances’ covariance is significant, p = .026', async () => {
    const r = await fit(
      model(
        exogenous.flatMap((k) => [p(k, 'n1'), p(k, 'n2')]),
        true,
      ),
    );
    near('p (ζ1 with ζ2)', pValue(r, 'n1', '~~', 'n2'), 0.026, 0.0005);
  }, 600_000);

  it('step 3 (H2): n2 → n1, p = .017', async () => {
    const r = await fit(
      model([...exogenous.flatMap((k) => [p(k, 'n1'), p(k, 'n2')]), p('n2', 'n1')]),
    );
    near('p (n2 → n1)', pValue(r, 'n1', '~', 'n2'), 0.017, 0.0005);
  }, 600_000);

  it('step 4 (H3): n1 → n2, p = .016; k1 → n1 p = .564, k2 → n2 p = .975', async () => {
    const r = await fit(
      model([...exogenous.flatMap((k) => [p(k, 'n1'), p(k, 'n2')]), p('n1', 'n2')]),
    );
    near('p (n1 → n2)', pValue(r, 'n2', '~', 'n1'), 0.016, 0.0005);
    near('p (k1 → n1)', pValue(r, 'n1', '~', 'k1'), 0.564, 0.0005);
    near('p (k2 → n2)', pValue(r, 'n2', '~', 'k2'), 0.975, 0.006);
  }, 600_000);

  it('step 6 (H4, reciprocal): n2 → n1 p = .668 and k3 → n1 p = .108, not significant', async () => {
    const r = await fit(
      model([
        p('n2', 'n1'),
        p('k2', 'n1'),
        p('k3', 'n1'),
        p('n1', 'n2'),
        p('k1', 'n2'),
        p('k3', 'n2'),
      ]),
    );
    near('p (n2 → n1)', pValue(r, 'n1', '~', 'n2'), 0.668, 0.006);
    near('p (k3 → n1)', pValue(r, 'n1', '~', 'k3'), 0.108, 0.0005);
    expect(r.fit.df).toBe(13);
  }, 600_000);
});
