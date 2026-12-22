// Multiple groups and measurement invariance through lavaan in webR, against
// desktop lavaan 0.6-16 (scripts/validation/multigroup.R): Holzinger &
// Swineford by school. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import type { InvarianceLevel, ModelSpec } from '../engine/types';
import {
  cbScriptLavaan,
  estimateCbLavaan,
  invarianceR,
  invarianceScriptR,
  thresholdsFirstInput,
} from './lavaan';
import { guidedInvarianceR } from './invariance';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const DIR = join(__dirname, '..', 'engine', '__fixtures__', 'multigroup');
const data = parseCsv(readFileSync(join(DIR, 'hs_school.csv'), 'utf8')).dataset;
const ref = JSON.parse(readFileSync(join(DIR, 'hs_school.json'), 'utf8'));
const f = (name: string, indicators: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
});
const spec = (
  invariance: InvarianceLevel,
  free: NonNullable<ModelSpec['multigroup']>['free'] = [],
): ModelSpec => ({
  constructs: [
    f('visual', ['x1', 'x2', 'x3']),
    f('textual', ['x4', 'x5', 'x6']),
    f('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [],
  multigroup: { column: 'school', invariance, free },
});

describe('multiple groups (lavaan)', () => {
  it.each(['configural', 'metric', 'scalar', 'strict'] as const)(
    '%s model matches lavaan',
    async (level) => {
      const r = await estimateCbLavaan(data, spec(level), 'casewise', 'ML');
      expect(r.fit.chisq).toBeCloseTo(ref.levels[level].chisq, 3);
      expect(r.fit.df).toBe(ref.levels[level].df);
      expect(r.groups!.labels).toEqual(['1', '2']);
      expect(r.groups!.results).toHaveLength(2);
      if (level === 'configural') {
        const g2 = r.groups!.results[1];
        expect(
          g2.estimates.find((e) => e.lhs === 'visual' && e.op === '=~' && e.rhs === 'x2')!.est,
        ).toBeCloseTo(ref.loadingGroup2Configural, 5);
        expect(r.modindices![0]).toMatchObject({
          lhs: ref.topModindex.lhs,
          op: ref.topModindex.op,
          rhs: ref.topModindex.rhs,
          mi: expect.closeTo(ref.topModindex.mi, 3),
        });
      }
      if (level === 'scalar') {
        // Latent means are free in the second group.
        const means = r.groups!.results[1].estimates.filter((e) => e.kind === 'mean');
        for (const m of ref.latentMeansGroup2)
          expect(means.find((e) => e.lhs === m.lhs)!.est).toBeCloseTo(m.est, 5);
        const top = [...r.groups!.score].sort((a, b) => b.x2 - a.x2)[0];
        expect(top.param.replace(/\s+/g, ' ').trim()).toBe(
          ref.topScore.param.replace(/\s+/g, ' ').trim(),
        );
        expect(top.x2).toBeCloseTo(ref.topScore.x2, 3);
      }
    },
    600_000,
  );

  it('partial invariance frees the chosen intercepts', async () => {
    const r = await estimateCbLavaan(
      data,
      spec('scalar', [
        { kind: 'intercept', indicator: 'x3' },
        { kind: 'intercept', indicator: 'x7' },
      ]),
      'casewise',
      'ML',
    );
    expect(r.fit.chisq).toBeCloseTo(ref.partial.chisq, 3);
    expect(r.fit.df).toBe(ref.partial.df);
    const script = await cbScriptLavaan(
      data,
      spec('scalar', [{ kind: 'intercept', indicator: 'x3' }]),
      'casewise',
      'ML',
    );
    expect(script).toContain(
      'group = "school", group.equal = c("loadings", "intercepts"), group.partial = c("x3~1")',
    );
  }, 600_000);

  it('the invariance sequence matches lavTestLRT', async () => {
    const r = await invarianceR(data, spec('configural'), 'casewise', 'ML');
    expect(r.levels.map((l) => l.level)).toEqual(['configural', 'metric', 'scalar', 'strict']);
    r.levels.slice(1).forEach((l, i) => {
      expect(l.chisqDiff!).toBeCloseTo(ref.lrt.chisqDiff[i], 3);
      expect(l.dfDiff).toBe(ref.lrt.dfDiff[i]);
      expect(l.p!).toBeCloseTo(ref.lrt.p[i], 6);
    });
    expect(r.levels[2].cfiChange!).toBeCloseTo(ref.levels.scalar.cfi - ref.levels.metric.cfi, 6);
  }, 600_000);

  it('ordinal indicators: strict invariance needs the theta parameterisation (under delta lavaan would hold nothing)', async () => {
    // x1–x6 cut at their quartiles into 4 ordered categories
    const items = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6'];
    const cut = (c: Float64Array) => {
      const q = [...c].sort((a, b) => a - b);
      const at = (p: number) => q[Math.floor(p * (q.length - 1))];
      const k = [at(0.25), at(0.5), at(0.75)];
      return Float64Array.from(c, (v) => 1 + k.filter((t) => v > t).length);
    };
    const ord = {
      ...data,
      cols: data.cols.map((c, j) => (items.includes(data.names[j]) ? cut(c) : c)),
    };
    const two: ModelSpec = {
      constructs: [f('visual', items.slice(0, 3)), f('textual', items.slice(3))],
      paths: [],
      ordered: items,
      multigroup: { column: 'school', invariance: 'configural', free: [] },
    };
    const classic = (m: ModelSpec): ModelSpec => ({
      ...m,
      multigroup: { ...m.multigroup!, order: 'classic' },
    });
    // delta, classic order: the comparison stops at scalar and says why; the strict model itself is refused
    const delta = await invarianceR(ord, classic(two), 'casewise', 'WLSMV');
    expect(delta.levels.map((l) => l.level)).toEqual(['configural', 'metric', 'scalar']);
    expect(delta.warnings.join(' ')).toMatch(/No strict level.*theta/);
    const strict = { ...two, multigroup: { ...two.multigroup!, invariance: 'strict' as const } };
    await expect(estimateCbLavaan(ord, strict, 'casewise', 'WLSMV')).rejects.toThrow(
      /only with the theta parameterisation/,
    );
    // theta: four levels, the strict one holding the six residual variances equal
    const theta = await invarianceR(
      ord,
      classic({ ...two, parameterization: 'theta' }),
      'casewise',
      'WLSMV',
    );
    expect(theta.levels.map((l) => l.level)).toEqual(['configural', 'metric', 'scalar', 'strict']);
    expect(theta.levels[3].dfDiff).toBe(6);
    const fit = await estimateCbLavaan(
      ord,
      { ...strict, parameterization: 'theta' },
      'casewise',
      'WLSMV',
    );
    expect(fit.fit.df).toBe(theta.levels[3].df);
    // thresholds first (the default with ordinal indicators): the guided card's steps (Wu & Estabrook 2016)
    for (const parameterization of ['delta', 'theta'] as const) {
      const m = parameterization === 'theta' ? { ...two, parameterization } : two;
      const wu = await invarianceR(ord, m, 'casewise', 'WLSMV');
      const steps = ['configural', 'thresholds', 'metric', 'scalar'];
      expect(wu.order).toBe('thresholds');
      expect(wu.levels.map((l) => l.level)).toEqual(
        parameterization === 'theta' ? [...steps, 'strict'] : steps,
      );
      const g = await guidedInvarianceR(ord, thresholdsFirstInput(ord, m, 'casewise', 'WLSMV')!);
      wu.levels.forEach((l, i) => {
        expect(l.chisq).toBe(g.steps[i].chisq);
        expect(l.df).toBe(g.steps[i].df);
        expect(l.dfDiff).toBe(g.steps[i].dfDiff);
      });
      // the configural model is the classic one, identified differently
      expect(wu.levels[0].df).toBe(delta.levels[0].df);
      expect(wu.levels[0].chisq).toBeCloseTo(delta.levels[0].chisq, 4);
      const script = await invarianceScriptR(ord, m, 'casewise', 'WLSMV');
      expect(script).toContain('measEq.syntax');
    }
  }, 1_200_000);

  it('levels that did not converge: says so instead of failing inside lavTestLRT', async () => {
    // Every 10th case (15 and 16 per school): no level converges; lavTestLRT stopped with "missing value where
    // TRUE/FALSE needed".
    const rows = data.cols[0].map((_, i) => i).filter((i) => i % 10 === 0);
    const small = { ...data, cols: data.cols.map((c) => Float64Array.from(rows, (i) => c[i])) };
    await expect(invarianceR(small, spec('configural'), 'casewise', 'ML')).rejects.toThrow(
      /The configural.* did not converge, so the models cannot be compared/,
    );
  }, 600_000);
});

it('a text grouping column: the same model, groups named by their text', async () => {
  const csv = readFileSync(join(DIR, 'hs_school.csv'), 'utf8')
    .replace(/,1$/gm, ',Pasteur')
    .replace(/,2$/gm, ',"Grant-White"');
  const text = parseCsv(csv).dataset;
  expect(text.categories?.school).toEqual(['Grant-White', 'Pasteur']);
  const spec: ModelSpec = {
    constructs: [
      ['visual', 'x1', 'x2', 'x3'],
      ['textual', 'x4', 'x5', 'x6'],
      ['speed', 'x7', 'x8', 'x9'],
    ].map(([name, ...indicators]) => ({
      name,
      type: 'factor' as const,
      mode: 'A' as const,
      indicators,
    })),
    paths: [],
    multigroup: { column: 'school', invariance: 'metric', free: [] },
  };
  const [byText, byCode] = await Promise.all([
    estimateCbLavaan(text, spec, 'casewise', 'ML'),
    estimateCbLavaan(data, spec, 'casewise', 'ML'),
  ]);
  expect(byText.fit.chisq).toBeCloseTo(byCode.fit.chisq, 8);
  expect([...byText.groups!.labels].sort()).toEqual(['Grant-White', 'Pasteur']);
  // Pasteur is 1 in the coded file and 2 in the text file: same group, same estimates.
  const at = (r: typeof byText, label: string) =>
    r.groups!.results[r.groups!.labels.indexOf(label)];
  const x2 = (r: typeof byText, label: string) =>
    at(r, label).estimates.find((e) => e.op === '=~' && e.rhs === 'x2')!.est;
  expect(x2(byText, 'Pasteur')).toBeCloseTo(x2(byCode, '1'), 8);
}, 600_000);
