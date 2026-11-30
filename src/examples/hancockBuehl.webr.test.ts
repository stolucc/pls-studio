// The second-order latent growth example (packages.ts: hancock-buehl-second-order-growth): Hancock & Buehl's (2008)
// full NELS:88 self-concept model (their Appendix B), opened as the app opens it (lavaan syntax) on the data drawn
// with the article's moments, against desktop lavaan on the same file and against the article's Table 1
// (scripts/validation/hancockBuehl.R, src/engine/__fixtures__/hancockbuehl/reference.json). Run with npm run test:webr.

import { afterAll, beforeAll, it } from 'vitest';
import ref from '../engine/__fixtures__/hancockbuehl/reference.json';
import { DEFAULT_SETTINGS, toSpec } from '../model/project';
import { estimateCbLavaan } from '../rengine/lavaan';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { against, example, near, same } from '../validation/record';
import { load } from './cards/modelHarness';
import { exampleModel, exampleSettings, PACKAGE_EXAMPLES } from './packages';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

it('second-order growth with Hancock & Buehl’s constraints: desktop lavaan, and the article’s Table 1 to the printed digit', async () => {
  const id = 'hancock-buehl-second-order-growth';
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === id)!;
  example(id, { title: ex.title, method: 'CB-SEM', packages: ['lavaan'], definition: ex });
  const data = await load(ex);
  const settings = exampleSettings(DEFAULT_SETTINGS, ex.settings);
  const r = await estimateCbLavaan(data, toSpec(exampleModel(ex)), settings.missing, 'ML');
  const at = (lhs: string, op: string, rhs: string) =>
    r.estimates.find((e) => e.lhs === lhs && e.op === op && e.rhs === rhs)!;
  const got = {
    kappaAlpha: at('Intercept', '~1', ''),
    kappaBeta: at('Slope', '~1', ''),
    psiAlpha: at('Intercept', '~~', 'Intercept'),
    psiBeta: at('Slope', '~~', 'Slope'),
    psiAlphaBeta: at('Intercept', '~~', 'Slope'),
  };

  against({
    label: `desktop lavaan ${ref.lavaan}, sem(model, data) on the example's file`,
    level: 'native',
  });
  near('χ²', r.fit.chisq, ref.example.chisq, 1e-3);
  same('df', r.fit.df, ref.example.df);
  near('CFI', r.fit.cfi!, ref.example.cfi, 1e-5);
  near('RMSEA', r.fit.rmsea!, ref.example.rmsea, 1e-5);
  for (const k of Object.keys(got) as (keyof typeof got)[]) {
    near(k, got[k].est, ref.example[k].est, 1e-5);
    near(`SE of ${k}`, got[k].se!, ref.example[k].se, 1e-5);
  }

  against({ label: 'Hancock & Buehl (2008), Table 1, full model', level: 'published' });
  near('CFI', r.fit.cfi!, ref.printed.cfi, 0.0005);
  near('RMSEA', r.fit.rmsea!, ref.printed.rmsea, 0.0005);
  for (const k of Object.keys(got) as (keyof typeof got)[])
    near(k, got[k].est, ref.printed[k], 0.0005);
}, 600_000);
