// Christensen & Golino (2021), Estimating the stability of psychological dimensions via bootstrap exploratory graph
// analysis: A Monte Carlo simulation and tutorial, Psych 3(3), 479–500, section 7: the Broad Autism Phenotype
// Questionnaire's correlation matrix (36 items, n = 5659; the authors' OSF file, CC BY 4.0,
// src/engine/__fixtures__/network/bapq-christensen-golino-2021-README.md). EGA with EBICglasso and Walktrap finds four
// dimensions (Figure 4); the parametric bootEGA of 500 samples finds four in .702 of them and three in .298
// (Table 2), and Table 4 gives each item's stability.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { egaR } from './network';
import { slowIt } from './webrSlow';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const bapq = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'network', 'bapq-christensen-golino-2021.json'),
    'utf8',
  ),
) as { names: string[]; n: number; S: number[][] };
const data: Dataset = { names: bapq.names, cols: [], moments: { S: bapq.S, n: bapq.n } };
const input = (samples: number) => ({
  vars: bapq.names,
  model: 'glasso' as const,
  algorithm: 'walktrap' as const,
  corr: 'auto' as const,
  boot: { samples, seed: 1 },
});

// Figure 4 and section 7's text. (The text also lists P21 and P34 under the pragmatic language dimension; they are in
// the mixed one, as the text says next and Table 4 shows.)
const DIMENSIONS = [
  ['A01', 'A05', 'A09', 'A16', 'A18', 'A27', 'A31', 'A36'],
  ['P02', 'P04', 'P10', 'P11', 'P14', 'P17', 'P20', 'P29', 'P32'],
  ['R03', 'R06', 'R08', 'R13', 'R15', 'R19', 'R22', 'R24', 'R26', 'R30', 'R33', 'R35'],
  ['P07', 'A12', 'P21', 'A23', 'A25', 'A28', 'P34'],
];
// Table 4: each item's share of samples in its empirical dimension.
const STABILITY: Record<string, number> = {
  P07: 0.702,
  P21: 0.702,
  P34: 0.702,
  A12: 0.574,
  A23: 0.574,
  A25: 0.574,
  A28: 0.574,
  P29: 0.958,
  P10: 0.93,
  P11: 0.93,
};
/** A share from 500 bootstrap samples against the article's: within four standard errors of the difference. */
const againstArticle = (what: string, got: number, want: number) =>
  near(
    `${what} (Monte Carlo against the article's 500 samples)`,
    got,
    want,
    4 * Math.sqrt((2 * want * (1 - want)) / 500) + 1e-9,
    { monteCarlo: true },
  );

const partition = (names: string[], membership: number[]) =>
  [...new Set(membership)]
    .map((k) => names.filter((_, i) => membership[i] === k).sort())
    .sort((a, b) => a[0].localeCompare(b[0]));

describe('Christensen & Golino (2021): EGA and bootEGA of the BAPQ correlation matrix', () => {
  it('EGA (EBICglasso, Walktrap) finds the article’s four dimensions, item for item', async () => {
    const r = await egaR(data, input(0));
    expect(r.matrix).toBe(true);
    expect(r.n).toBe(5659);
    expect(r.dims).toBe(4);
    expect(partition(r.names, r.membership)).toEqual(
      DIMENSIONS.map((d) => [...d].sort()).sort((a, b) => a[0].localeCompare(b[0])),
    );
  }, 900_000);

  // (slow: 500 EGAs of a 36-item network, about half a minute in desktop R and minutes in webR)
  slowIt(
    'bootEGA (500 parametric samples): the shares of four and three dimensions and the items’ stability',
    async () => {
      const r = await egaR(data, input(500));
      const share = (dims: number) => r.frequency!.find((f) => f.dims === dims)?.share ?? 0;
      againstArticle('share of four dimensions', share(4), 0.702);
      againstArticle('share of three dimensions', share(3), 0.298);
      r.names.forEach((v, i) => {
        const want = STABILITY[v] ?? 1;
        if (want === 1) expect(r.itemStability![i], v).toBe(1);
        else againstArticle(`stability of ${v}`, r.itemStability![i], want);
      });
    },
    3_600_000,
  );
});
