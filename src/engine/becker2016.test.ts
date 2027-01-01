// Becker, J.-M., & Ismail, I. R. (2016). Accounting for sampling weights in PLS
// path modeling: Simulations and empirical examples. European Management
// Journal, 34(6), 606–617. https://doi.org/10.1016/j.emj.2016.06.009
//
// Table 2, the illustrative example: the ECSI model of Tenenhaus et al. (2005)
// on its 250 customers (cSEM's and seminr's mobi data), with a weight of 1 for
// the first 100 customers and 0 for the rest. WPLS must give the estimates of
// the unweighted algorithm on the first 100 customers (the paper's columns 2
// and 3 agree), and the original PLS its first column. The paper prints path
// coefficients to two decimals (SmartPLS 3, path weighting scheme).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCsv } from './dataset';
import { estimatePls } from './pls';
import type { Dataset, ModelSpec } from './types';

const fx = join(__dirname, '__fixtures__');
const mobi = (): Dataset => parseCsv(readFileSync(join(fx, 'mobi.csv'), 'utf8')).dataset;

const block = (name: string, prefix: string, k: number) => ({
  name,
  mode: 'A' as const,
  indicators: k === 1 ? [prefix] : Array.from({ length: k }, (_, i) => `${prefix}${i + 1}`),
});

function ecsi(weights?: string): ModelSpec {
  return {
    constructs: [
      block('Image', 'IMAG', 5),
      block('Expectation', 'CUEX', 3),
      block('Quality', 'PERQ', 7),
      block('Value', 'PERV', 2),
      block('Satisfaction', 'CUSA', 3),
      block('Complaints', 'CUSCO', 1),
      block('Loyalty', 'CUSL', 3),
    ],
    paths: [
      ['Image', 'Expectation'],
      ['Image', 'Satisfaction'],
      ['Image', 'Loyalty'],
      ['Expectation', 'Quality'],
      ['Expectation', 'Value'],
      ['Expectation', 'Satisfaction'],
      ['Quality', 'Value'],
      ['Quality', 'Satisfaction'],
      ['Value', 'Satisfaction'],
      ['Satisfaction', 'Complaints'],
      ['Satisfaction', 'Loyalty'],
      ['Complaints', 'Loyalty'],
    ].map(([from, to]) => ({ from, to })),
    ...(weights ? { weights } : {}),
  };
}

// Table 2: [to, from, original PLS, WPLS]
const PRINTED: [string, string, number, number][] = [
  ['Loyalty', 'Complaints', 0.07, 0.15],
  ['Loyalty', 'Image', 0.2, 0.05],
  ['Loyalty', 'Satisfaction', 0.49, 0.56],
  // (the PDF's minus glyph is lost when its text is copied: the table prints −0.01)
  ['Satisfaction', 'Expectation', 0.06, -0.01],
  ['Satisfaction', 'Image', 0.18, 0.14],
  ['Satisfaction', 'Quality', 0.51, 0.6],
  ['Satisfaction', 'Value', 0.2, 0.23],
  ['Value', 'Expectation', 0.05, 0.14],
  ['Value', 'Quality', 0.56, 0.4],
  ['Quality', 'Expectation', 0.56, 0.46],
  ['Expectation', 'Image', 0.51, 0.49],
  ['Complaints', 'Satisfaction', 0.53, 0.65],
];

describe('Becker & Ismail (2016), Table 2: WPLS on the ECSI data with weights 1 (first 100) and 0', () => {
  const d = mobi();
  const n = d.cols[0].length;
  const w = Float64Array.from({ length: n }, (_, i) => (i < 100 ? 1 : 0));
  const weighted: Dataset = { names: [...d.names, 'w10'], cols: [...d.cols, w] };
  const first100: Dataset = { names: d.names, cols: d.cols.map((c) => c.slice(0, 100)) };
  const path = (r: ReturnType<typeof estimatePls>, from: string, to: string) =>
    r.pathCoef[r.constructs.indexOf(from)][r.constructs.indexOf(to)];

  it('has the 250 customers', () => expect(n).toBe(250));

  // 21 of the 24 cells round to the printed value; three round the other way, all within .0053 of it (PLS Value →
  // Satisfaction .1948 printed .20, Image → Expectation .5049 printed .51, WPLS Expectation → Quality .4547
  // printed .46). seminr 2.4 gives our values to four decimals, so the paper's SmartPLS 3 run stopped a little
  // differently; the tolerance is half the last printed digit plus that.
  it('reproduces the original PLS and the WPLS columns to the printed two decimals', () => {
    const plain = estimatePls(d, ecsi());
    const wpls = estimatePls(weighted, ecsi('w10'));
    for (const [to, from, orig, wp] of PRINTED) {
      expect(Math.abs(path(plain, from, to) - orig), `PLS ${from} → ${to}`).toBeLessThanOrEqual(
        0.006,
      );
      expect(Math.abs(path(wpls, from, to) - wp), `WPLS ${from} → ${to}`).toBeLessThanOrEqual(
        0.006,
      );
    }
  });

  it('gives with weights 1/0 exactly the estimates on the first 100 customers', () => {
    const wpls = estimatePls(weighted, ecsi('w10'));
    const sub = estimatePls(first100, ecsi());
    for (const [to, from] of PRINTED)
      expect(path(wpls, from, to), `${from} → ${to}`).toBeCloseTo(path(sub, from, to), 10);
  });
});
