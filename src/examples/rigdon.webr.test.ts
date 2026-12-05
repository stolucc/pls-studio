// The two examples of Rigdon's points (packages.ts: rigdon-determinacy, rigdon-sum-scores), opened as the app opens
// them on seminr's mobi data in webR: the score proxies of the CB-SEM Reliability tab against lavaan's fs.determinacy
// in desktop R (scripts/validation/proxy.R), and the PLS Sum-score benchmark tab against cSEM's PLS and unit-weight
// fits (scripts/validation/sum_score_benchmark.R). Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, it } from 'vitest';
import { estimatePls } from '../engine/pls';
import { sumScoreBenchmark } from '../engine/sumScores';
import { toSpec } from '../model/project';
import { estimateCbLavaan } from '../rengine/lavaan';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { against, example, near, same } from '../validation/record';
import { exampleOf, load } from './cards/modelHarness';
import { exampleModel } from './packages';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const fixture = (...p: string[]) =>
  JSON.parse(readFileSync(join(__dirname, '..', 'engine', '__fixtures__', ...p), 'utf8'));

it('rigdon-determinacy: determinacy, Guttman’s minimum and the sum scores’ correlations as desktop lavaan gives them', async () => {
  const ex = exampleOf('rigdon-determinacy');
  example(ex.id, { title: ex.title, method: 'CB-SEM', packages: ['lavaan'], definition: ex });
  const ref = fixture('proxy', 'reference.json').example;
  const lavaan = fixture('proxy', 'reference.json').versions.lavaan;
  const r = await estimateCbLavaan(await load(ex), toSpec(exampleModel(ex)), 'casewise', 'ML');
  against({
    label: `scripts/validation/proxy.R: lavaan ${lavaan}, lavInspect(fit, "fs.determinacy") and the sum scores’ correlations with the factors`,
    level: 'native',
  });
  ref.factors.forEach((f: string, k: number) => {
    const p = r.proxies![r.constructs.indexOf(f)]!;
    near(`${f}: determinacy`, p.determinacy, ref.determinacy[k], 1e-6);
    near(`${f}: Guttman’s minimum correlation`, p.guttman, 2 * ref.determinacy[k] ** 2 - 1, 2e-6);
    near(`${f}: sum score’s correlation with the factor`, p.sumScore, ref.sumScore[k], 1e-6);
  });
}, 300_000);

it('rigdon-sum-scores: PLS and unit weights side by side as cSEM gives them', async () => {
  const ex = exampleOf('rigdon-sum-scores');
  example(ex.id, { title: ex.title, method: 'PLS-SEM', packages: ['cSEM'], definition: ex });
  const ref = fixture('sumScores', 'reference.json');
  const data = await load(ex);
  const spec = toSpec(exampleModel(ex));
  const pls = estimatePls(data, spec, { missing: 'casewise' });
  const b = sumScoreBenchmark(data, spec, { missing: 'casewise' }, pls);
  against({
    label: `scripts/validation/sum_score_benchmark.R: cSEM ${ref.versions.cSEM}, Mode A and .approach_weights = "unit"`,
    level: 'native',
  });
  // (the reference names the constructs by their first indicators' stem)
  const NAME: Record<string, string> = {
    IMAG: 'Image',
    EXPE: 'Expectation',
    QUAL: 'Quality',
    VAL: 'Value',
    SAT: 'Satisfaction',
    LOY: 'Loyalty',
  };
  same('paths', b.paths.length, ref.paths.length);
  for (const w of ref.paths) {
    const p = b.paths.find((x) => x.from === NAME[w.from] && x.to === NAME[w.to])!;
    near(`${p.from} → ${p.to}: PLS`, p.pls, w.pls, 1e-6);
    near(`${p.from} → ${p.to}: sum scores`, p.sum, w.sum, 1e-6);
  }
  for (const w of ref.r2.filter((x: { pls: number }) => x.pls > 0)) {
    const q = b.r2.find((x) => x.construct === NAME[w.construct])!;
    near(`R² ${q.construct}: PLS`, q.pls, w.pls, 1e-6);
    near(`R² ${q.construct}: sum scores`, q.sum, w.sum, 1e-6);
  }
  for (const w of ref.agreement)
    near(
      `${NAME[w.construct]}: PLS score with sum score`,
      b.agreement.find((x) => x.construct === NAME[w.construct])!.r,
      w.r,
      1e-6,
    );
}, 300_000);
