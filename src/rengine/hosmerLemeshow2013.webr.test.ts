// Hosmer, Lemeshow & Sturdivant (2013), Applied Logistic Regression (3rd ed.), Wiley: the GLOW Study (Global
// Longitudinal Study of Osteoporosis in Women, n = 500; the GLOW500 data as aplore3, GPL-3, ships them). The ROC
// card with the logistic regression as its predictor, on the model of Table 4.16 (age, height, prior fracture,
// mother's hip fracture, arms to rise from a chair, self-rated risk greater than others', and the interactions
// age × prior fracture and mother's fracture × arm assistance): its coefficients as Table 4.16 prints them, and the
// area under the ROC curve, 0.7286 (section 5.2.4, Figure 5.3).
// The fixture __fixtures__/glow500.csv holds aplore3's glow500 recoded as the book's model uses it (Yes = 1;
// raterisk3 = 1 for "Greater").
// Run with WEBR_TESTS=1 (add PS_NATIVE_R=1 for desktop R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near, same } from '../validation/record';
import { rocR, type RocInput } from './roc';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const lines = readFileSync(join(__dirname, '__fixtures__', 'glow500.csv'), 'utf8')
  .trim()
  .split('\n');
const names = lines[0].split(',');
const rows = lines.slice(1).map((l) => l.split(',').map(Number));
const data: Dataset = { names, cols: names.map((_, j) => Float64Array.from(rows, (r) => r[j])) };

const input: RocInput = {
  response: 'fracture',
  positive: 1,
  source: 'logistic',
  predictor: '',
  predictors: ['age', 'height', 'priorfrac', 'momfrac', 'armassist', 'raterisk3'],
  interactions: [
    ['age', 'priorfrac'],
    ['momfrac', 'armassist'],
  ],
  direction: 'auto',
  ciMethod: 'delong',
  bootN: 500,
  cutpoint: 'youden',
  compare: 'none',
  compareMethod: 'delong',
  predictor2: '',
  group: '',
  pauc: null,
  seed: 1,
  confidence: 0.95,
};

describe('Hosmer, Lemeshow & Sturdivant (2013): the GLOW model of Table 4.16 and its ROC curve', () => {
  it('Table 4.16’s coefficients and the area under the ROC curve, 0.7286', async () => {
    cite({
      label:
        'Hosmer, D. W., Lemeshow, S., & Sturdivant, R. X. (2013). Applied Logistic Regression (3rd ed.). Wiley: Table 4.16 and section 5.2.4 (GLOW Study, area under the ROC curve 0.7286)',
      url: 'https://dx.doi.org/10.1002/9781118548387',
    });
    const r = await rocR(data, input);
    same('cases', r.cases, 125);
    same('controls', r.controls, 375);
    near('AUC', r.auc, 0.7286, 6e-5);
    const b = (term: string) => r.logistic!.find((t) => t.term === term)!;
    const table: [string, number, number][] = [
      ['age', 0.057, 0.0165],
      ['height', -0.047, 0.0183],
      ['priorfrac', 4.612, 1.8802],
      ['momfrac', 1.247, 0.393],
      ['armassist', 0.644, 0.2519],
      ['raterisk3', 0.469, 0.2408],
      ['age:priorfrac', -0.055, 0.0259],
      ['momfrac:armassist', -1.281, 0.623],
      ['(Intercept)', 1.717, 3.3218],
    ];
    for (const [term, est, se] of table) {
      near(`${term}`, b(term).est, est, 6e-4);
      // (the constant's SE, 3.3218 in the book, is 3.32173 in R: 7e-5, beyond the 4th decimal's rounding)
      near(`SE ${term}`, b(term).se, se, term === '(Intercept)' ? 1e-4 : 6e-5);
    }
  }, 600_000);
});
