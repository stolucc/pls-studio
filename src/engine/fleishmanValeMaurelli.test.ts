// The two papers the non-normal data generator follows, against what they print.
// Fleishman (1978), "A method for simulating non-normal distributions", Psychometrika 43(4), 521–532, Table 1: the
// power method weights b, c, d (a = −c) for skewness 1.75 down to −0.25 and kurtosis 3.75 down, in steps of 0.25,
// to 14 decimals. The fixture holds every row whose printed weights satisfy Fleishman's own moment equations
// (variance 1, the skewness and kurtosis) to 1e-8 (OCR'd from the paper, so this screens misreadings); the row
// skewness 1.75, kurtosis 3.75 satisfies them only to 5e-7 (kurtosis 3.7499995), so it is compared more loosely.
// Vale & Maurelli (1983), "Simulating multivariate nonnormal distributions", Psychometrika 48(3), 465–471, the
// numerical example: three word-analogy tests' skewness and kurtosis (Table 1), their power constants (Table 2) and
// the intermediate correlations that give the tests' intercorrelations (Table 3), all to 4 decimals.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cite, near } from '../validation/record';
import { fleishman, intermediateCor } from './nonnormal';

interface Row {
  skew: number;
  kurt: number;
  b: number;
  c: number;
  d: number;
}
const table: { rows: Row[]; slip: Row } = JSON.parse(
  readFileSync(join(__dirname, '__fixtures__', 'fleishman1978.json'), 'utf8'),
);

describe('Fleishman (1978), Table 1: power method weights', () => {
  it('every row of the table', () => {
    cite({
      label:
        'Fleishman, A. I. (1978). A method for simulating non-normal distributions. Psychometrika, 43(4), 521–532: Table 1 (power method weights)',
      url: 'https://dx.doi.org/10.1007/BF02293811',
    });
    expect(table.rows.length).toBeGreaterThan(100);
    for (const r of table.rows) {
      const f = fleishman(r.skew, r.kurt);
      const at = `skew ${r.skew}, kurtosis ${r.kurt}`;
      near(`b (${at})`, f.b, r.b, 1e-8);
      near(`c (${at})`, f.c, r.c, 1e-8);
      near(`d (${at})`, f.d, r.d, 1e-8);
      near(`a = −c (${at})`, f.a, -r.c, 1e-8);
    }
  });
  it('the row skew 1.75, kurtosis 3.75, whose printed weights are accurate to about 1e-7', () => {
    const r = table.slip;
    const f = fleishman(r.skew, r.kurt);
    near('b', f.b, r.b, 1e-6);
    near('c', f.c, r.c, 1e-6);
    near('d', f.d, r.d, 1e-6);
  });
});

describe('Vale & Maurelli (1983), the numerical example', () => {
  const tests = [
    { name: 'easy', skew: -0.5485, kurt: -0.2103, abcd: [0.1148, 1.0899, -0.1148, -0.0357] },
    { name: 'medium', skew: 0.3386, kurt: -0.9035, abcd: [-0.1014, 1.2443, 0.1014, -0.0939] },
    { name: 'difficult', skew: 1.0283, kurt: 0.9272, abcd: [-0.2107, 1.0398, 0.2107, -0.0293] },
  ];
  const cite83 = () =>
    cite({
      label:
        'Vale, C. D., & Maurelli, V. A. (1983). Simulating multivariate nonnormal distributions. Psychometrika, 48(3), 465–471: the numerical example, Tables 1–3',
      url: 'https://dx.doi.org/10.1007/BF02293687',
    });

  it('Table 2: the power function constants of the three tests', () => {
    cite83();
    for (const t of tests) {
      const f = fleishman(t.skew, t.kurt);
      ['a', 'b', 'c', 'd'].forEach((k, i) =>
        near(`${t.name} ${k}`, f[k as 'a' | 'b' | 'c' | 'd'], t.abcd[i], 6e-5),
      );
    }
  });

  it('Table 3: the intermediate correlations', () => {
    cite83();
    const f = tests.map((t) => fleishman(t.skew, t.kurt));
    near('easy–medium (r .7787)', intermediateCor(f[0], f[1], 0.7787), 0.8279, 6e-5);
    near('easy–difficult (r .6159)', intermediateCor(f[0], f[2], 0.6159), 0.6802, 6e-5);
    near('medium–difficult (r .6892)', intermediateCor(f[1], f[2], 0.6892), 0.7212, 6e-5);
  });
});
