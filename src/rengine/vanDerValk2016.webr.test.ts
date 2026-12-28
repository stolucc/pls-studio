// Van der Valk, Sumo, Dul & Schroeder (2016), Journal of Purchasing and Supply Management 22, 266-277
// (https://dx.doi.org/10.1016/j.pursup.2016.06.005), Table 3: necessary-condition analysis of 48 buyer-supplier
// service outsourcing relations, innovation as the outcome and contractual detail, goodwill trust and competence
// trust as conditions; for each, the CE-FDH and CR-FDH ceiling zone, accuracy and effect size d. The data are the
// NCA package's nca.example2 (GPL-3; its means are the paper's Table 2: 2.90, 3.50, 3.85, 4.10).
//
// Dul, van der Laan & Kuik (2020), Organizational Research Methods 23(2), 385-395
// (https://dx.doi.org/10.1177/1094428118795272), pp. 388-389: the approximate permutation test on the same data,
// goodwill trust, CE-FDH: d = 0.31, and 17 of 10,000 permutations at or above it (p = .0017).
//
// nca.example2 rounds the scores to two decimals (they are means of several items), so the scopes and ceiling
// zones are a little smaller than printed (15.40 for 15.438, 3.654 for 3.661): the effect sizes and accuracies agree
// to the printed precision, except competence trust's CR-FDH d, .208 where the paper prints .22 (its CR-FDH line, a
// regression through the CE-FDH corner points, moves with the rounded corners).
// Run with WEBR_TESTS=1 npx vitest run src/rengine/vanDerValk2016 (add PS_NATIVE_R=1 for desktop R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { near, same } from '../validation/record';
import { ncaR } from './nca';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const data = parseCsv(
  readFileSync(
    join(__dirname, '..', '..', 'public', 'examples', 'nca', 'nca_example2.csv'),
    'utf8',
  ),
).dataset;
const CONDITIONS = ['Contractual detail', 'Goodwill trust', 'Competence trust'];

// Table 3: d CE-FDH, d CR-FDH, CR-FDH accuracy (%)
const TABLE_3: Record<string, [number, number | null, number]> = {
  'Contractual detail': [0.24, 0.19, 96],
  'Goodwill trust': [0.31, 0.26, 92],
  'Competence trust': [0.32, null, 94],
};

describe('van der Valk et al. (2016), Table 3, and Dul et al. (2020): necessary conditions for innovation', () => {
  it('CE-FDH and CR-FDH effect sizes and accuracy at the printed precision', async () => {
    const r = await ncaR(data, CONDITIONS, 'Innovation', 0);
    same('warnings', r.warnings.join(' | '), '');
    for (const c of r.conditions) {
      const [ce, cr, accuracy] = TABLE_3[c.x];
      same(`${c.x}: n`, c.n, 48);
      near(`${c.x}: d CE-FDH (two decimals)`, c.ceFdh, ce, 0.005);
      if (cr !== null) near(`${c.x}: d CR-FDH (two decimals)`, c.crFdh, cr, 0.005);
      near(`${c.x}: CR-FDH accuracy (%)`, c.accuracy!, accuracy, 0.5);
    }
    // (the rounded data: competence trust's CR-FDH d is .208, printed .22)
    near('Competence trust: d CR-FDH on the rounded data', r.conditions[2].crFdh, 0.2077273, 1e-6);
  }, 900_000);

  it('the permutation test of goodwill trust (CE-FDH, 10,000 permutations): d .31, p near .0017', async () => {
    const r = await ncaR(data, ['Goodwill trust'], 'Innovation', 10000);
    const c = r.conditions[0];
    near('d CE-FDH', c.ceFdh, 0.31, 0.005);
    // (Monte Carlo: 17 of 10,000 in the paper. Three standard errors
    // of a proportion near .0017 over 10,000 permutations are .0012.)
    expect(Math.abs(c.p!.ce_fdh - 0.0017)).toBeLessThan(0.0012);
    // (the card draws permutation i after set.seed(i), NCA 4.0.2's reproducible scheme: 22 at or above, p = 23 / 10,001.
    // NCA 5.0.2 seeds permutation i with offset + i, the offset drawn from the session's random numbers, so its p
    // varies with the seed set before the call: 20 / 10,001 after set.seed(1).)
    near('p with the card’s reproducible permutations', c.p!.ce_fdh, 23 / 10001, 1e-12);
  }, 900_000);
});
