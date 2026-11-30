// The Equation-by-equation estimators card (analyses/cbModel.tsx, R ps_cb_iv) on its example (packages.ts:
// lavaan-poldem-iv, Bollen's democracy model), run through the card as the app opens it and compared with the same
// fits in desktop lavaan 0.7-3 (sem() with estimator = "IV", iv_method 2SLS / LIML / FULLER, estimator = "JS" / "JSA",
// and ML; lavInspect's
// instruments and Sargan tests; Browne's residual test) and the 2SLS estimates with MIIVsem::miive
// (scripts/validation/lavaanIv.R). Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { IvResult } from '../../rengine/cbExtras';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, near, same } from '../../validation/record';
import { open } from './modelHarness';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(
    join(__dirname, '..', '..', 'engine', '__fixtures__', 'lavaaniv', 'reference.json'),
    'utf8',
  ),
);
type Est = { lhs: string; op: string; rhs: string; est: number; se?: number };

it('lavaan-poldem-iv: ML, 2SLS, LIML, Fuller, JS and JSA, the instruments and Sargan tests', async () => {
  const { run } = await open('lavaan-poldem-iv', 'CB-SEM', ['lavaan']);
  const r = await run<IvResult>();
  same('cases', r.n, 75);
  against({
    label:
      'desktop lavaan 0.7-3: sem(estimator = "IV", iv_method 2SLS / LIML / FULLER; "JS"; "JSA") and ML, scripts/validation/lavaanIv.R',
    script: 'scripts/validation/lavaanIv.R',
    level: 'native',
  });
  for (const k of ['ml', 'tsls', 'liml', 'fuller', 'js', 'jsa'] as const) {
    const want = ref.estimates[k] as Est[];
    for (const w of want) {
      const p = r.parameters.find((x) => x.lhs === w.lhs && x.op === w.op && x.rhs === w.rhs);
      expect(p, `${k}: ${w.lhs} ${w.op} ${w.rhs}`).toBeTruthy();
      const tol = k === 'ml' ? 1e-5 : 1e-8;
      near(`${w.lhs} ${w.op} ${w.rhs}, ${k}`, p![k].est!, w.est, tol);
      near(`SE of ${w.lhs} ${w.op} ${w.rhs}, ${k}`, p![k].se!, w.se!, tol);
    }
  }
  for (const w of ref.equations as {
    lhs: string;
    dv: string;
    instruments: string[];
    sargan: number;
    df: number;
    p: number;
  }[]) {
    const e = r.equations.find((x) => x.dv === w.dv)!;
    expect(e.instruments.slice().sort(), `instruments of ${w.dv}`).toEqual(
      w.instruments.slice().sort(),
    );
    near(`Sargan χ², ${w.dv}`, e.sargan!, w.sargan, 1e-8);
    same(`Sargan df, ${w.dv}`, e.sarganDf!, w.df);
  }
  for (const k of ['tsls', 'liml', 'fuller', 'js', 'jsa'] as const)
    near(`Browne residual χ², ${k}`, r.tests[k].chisq, ref.tests[k].chisq, 1e-6);
  against({ label: 'MIIVsem::miive (the same instruments), desktop', level: 'native' });
  for (const w of ref.miivsem as Est[]) {
    const p = r.parameters.find((x) => x.lhs === w.lhs && x.op === w.op && x.rhs === w.rhs)!;
    near(`${w.lhs} ${w.op} ${w.rhs}: 2SLS = MIIVsem`, p.tsls.est!, w.est, 1e-8);
  }
}, 600_000);
