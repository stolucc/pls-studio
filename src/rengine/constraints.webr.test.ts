// Labels (equality constraints), a defined parameter and a Wald test, from the
// app's model state through lavaan in webR, against desktop lavaan 0.6-16
// (scripts/validation/categorical_fiml.R). Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { toSpec, type ModelState } from '../model/project';
import { cbScriptLavaan, estimateCbLavaan } from './lavaan';
import { withR } from './runtime';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const HS_FILE = join(
  __dirname,
  '..',
  'engine',
  '__fixtures__',
  'validation',
  'data',
  'holzinger_swineford.csv',
);
const data = parseCsv(readFileSync(HS_FILE, 'utf8')).dataset;
const ref = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'categorical', 'hs_constraints.json'),
    'utf8',
  ),
);
const C = (id: string, indicators: string[], extra = {}) => ({
  id,
  name: id,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
  x: 0,
  y: 0,
  side: 'left' as const,
  ...extra,
});
const model: ModelState = {
  constructs: [
    C('visual', ['x1', 'x2', 'x3'], { loadingLabels: { x2: 'b', x3: 'b' } }),
    C('textual', ['x4', 'x5', 'x6']),
    C('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [
    { id: 'p1', from: 'visual', to: 'speed', label: 'a' },
    { id: 'p2', from: 'textual', to: 'speed', label: 'a' },
  ],
  moderations: [],
  // The reference (lavaan's default) correlates the exogenous factors: drawn, as in the app.
  correlations: [{ id: 'k', kind: 'construct', a: 'visual', b: 'textual' }],
  defined: [{ id: 'd', name: 'ab', expr: 'a * b' }],
  waldTests: [{ id: 'w', name: 'b is 1, a is 0.2', constraints: 'b == 1\na == 0.2' }],
};

it('labels, := and lavTestWald match lavaan', async () => {
  const spec = toSpec(model);
  const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
  expect(r.fit.chisq).toBeCloseTo(ref.fit.chisq, 3);
  expect(r.fit.df).toBe(ref.fit.df);
  const ab = r.estimates.find((e) => e.kind === 'defined' && e.lhs === 'ab')!;
  expect(ab.est).toBeCloseTo(ref.defined.est, 6);
  expect(ab.se!).toBeCloseTo(ref.defined.se, 6);
  expect(r.wald).toEqual([
    {
      name: 'b is 1, a is 0.2',
      stat: expect.closeTo(ref.wald.stat, 4),
      df: 2,
      p: expect.closeTo(ref.wald.p, 8),
    },
  ]);
  // Equal labels, equal estimates.
  const a = r.estimates.filter((e) => e.label === 'a').map((e) => e.est);
  expect(a).toHaveLength(2);
  expect(a[0]).toBeCloseTo(a[1], 12);
  const script = await cbScriptLavaan(data, spec, 'casewise', 'ML');
  for (const line of [
    'visual =~ 1*x1 + b*x2 + b*x3',
    'speed ~ a*visual + a*textual',
    'ab := (a * b)',
    "lavTestWald(fit, constraints = 'b == 1",
  ])
    expect(script).toContain(line);
}, 600_000);

it('refuses code smuggled into a label or expression (project files are untrusted)', async () => {
  const spec = toSpec(model);
  await expect(
    estimateCbLavaan(
      data,
      { ...spec, paths: [{ ...spec.paths[0], label: 'a*visual; stop("x")' }, spec.paths[1]] },
      'casewise',
      'ML',
    ),
  ).rejects.toThrow(/Invalid parameter label/);
  await expect(
    estimateCbLavaan(
      data,
      { ...spec, defined: [{ name: 'ab', expr: 'system("x")' }] },
      'casewise',
      'ML',
    ),
  ).rejects.toThrow(/Invalid expression/);
}, 600_000);

// A single indicator's error variance labelled as a parameter (lavaan x ~~ vare*x, a quasi-simplex with equal error
// variances; Oberski 2014, section 4.3): the label is the error variance, not held at 0 beside the app's default
// "no measurement error" line. Before the fix lavaan kept the 0 and the label held nothing (one df too many).
it('a labelled error variance of a single indicator is estimated (quasi-simplex), as lavaan', async () => {
  const single = (id: string, ind: string) => C(id, [ind]);
  const simplex: ModelState = {
    constructs: [single('t1', 'x1'), single('t2', 'x2'), single('t3', 'x3'), single('t4', 'x4')],
    paths: [
      { id: 'q1', from: 't1', to: 't2' },
      { id: 'q2', from: 't2', to: 't3' },
      { id: 'q3', from: 't3', to: 't4' },
    ],
    moderations: [],
    parameters: ['x1', 'x2', 'x3', 'x4'].map((x) => ({
      id: `e${x}`,
      kind: 'variance' as const,
      target: x,
      indicator: true,
      label: 'vare',
    })),
    defined: [{ id: 'r', name: 'rel', expr: 'vt / (vt + vare)' }],
  };
  const withT1 = {
    ...simplex,
    parameters: [
      ...simplex.parameters!,
      { id: 'vt1', kind: 'variance' as const, target: 't1', label: 'vt' },
    ],
  };
  const r = await estimateCbLavaan(data, toSpec(withT1), 'casewise', 'ML');
  const direct = await withR(['jsonlite', 'lavaan'], {}, async (webR) =>
    webR.evalRString(`
      d <- read.csv(text = ${JSON.stringify(readFileSync(HS_FILE, 'utf8'))})
      m <- "t1 =~ 1*x1
        t2 =~ 1*x2
        t3 =~ 1*x3
        t4 =~ 1*x4
        t2 ~ t1
        t3 ~ t2
        t4 ~ t3
        x1 ~~ vare*x1
        x2 ~~ vare*x2
        x3 ~~ vare*x3
        x4 ~~ vare*x4
        t1 ~~ vt*t1
        rel := vt / (vt + vare)"
      f <- lavaan::sem(m, data = d)
      p <- lavaan::parameterEstimates(f)
      as.character(jsonlite::toJSON(list(
        chisq = lavaan::fitMeasures(f, "chisq")[[1]], df = lavaan::fitMeasures(f, "df")[[1]],
        vare = p$est[p$label == "vare"][1], rel = p$est[p$lhs == "rel"]
      ), auto_unbox = TRUE, digits = NA))`),
  );
  const ref = JSON.parse(direct) as { chisq: number; df: number; vare: number; rel: number };
  expect(ref.df).toBe(2);
  expect(r.fit.df).toBe(ref.df);
  expect(r.fit.chisq).toBeCloseTo(ref.chisq, 6);
  const vare = r.estimates.find((e) => e.op === '~~' && e.lhs === 'x1' && e.rhs === 'x1')!;
  expect(vare.est).toBeCloseTo(ref.vare, 6);
  expect(vare.est).toBeGreaterThan(0.1);
  expect(r.estimates.find((e) => e.kind === 'defined' && e.lhs === 'rel')!.est).toBeCloseTo(
    ref.rel,
    6,
  );
  const script = await cbScriptLavaan(data, toSpec(withT1), 'casewise', 'ML');
  expect(script).not.toContain('x1 ~~ 0*x1');
  expect(script).toContain('x1 ~~ vare*x1');
  // given twice (a known reliability as well): refused
  await expect(
    estimateCbLavaan(
      data,
      toSpec({
        ...withT1,
        constructs: [{ ...single('t1', 'x1'), reliability: 0.8 }, ...withT1.constructs.slice(1)],
      }),
      'casewise',
      'ML',
    ),
  ).rejects.toThrow(/error variance is given twice/);
}, 600_000);
