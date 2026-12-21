// The Power (standard tests) card against Cohen (1992), "A power primer", Psychological Bulletin 112(1), 155–159,
// Table 2: the N for power .80 at α = .05 (two-sided) for small, medium and large effects (Table 1's conventions),
// all eight tests (the sign test through one proportion's h, the difference of two rs through Fisher's z).
// It checks the card's conventions as the textbook defines them: N per group for two means, two proportions and
// the ANOVA; the total N for r, χ² and multiple R; the effect sizes d, r, h, w, f and f².
//
// Cohen's N are from his 1988 approximations, rounded up, so they agree with the exact noncentral computation
// (pwr, G*Power) to ±1 for tests 1, 2, 5, 6 and 7. Two exceptions:
// - Two χ² cells disagree with Cohen's own rows and are taken as misprints: 1 df, large (printed 26; his small cell
//   gives 785 · (.10/.50)² = 31.4, so 32) and 5 df, small (printed 1293; his medium cell gives 143 · 3² = 1287).
//   Both are checked against the value their row implies (5 df within 1%, as 1287 comes from the rounded 143).
// - Multiple R (test 8): Cohen tabled N = λ/f² with λ for infinite error df, which understates N when the error df
//   are few (large effects); agreement is within 5%.

import { afterAll, beforeAll, describe, it } from 'vitest';
import { near } from '../validation/record';
import { pwrR, type PwrInput } from './pwr';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const SIZES = ['small', 'medium', 'large'] as const;

/** The N the card needs for power .80 at α = .05: per group or in all, as Cohen tables it. */
async function needed(input: Omit<PwrInput, 'solve' | 'alpha' | 'power'>): Promise<number> {
  const r = await pwrR({ ...input, solve: 'n', alpha: 0.05, power: 0.8 });
  // (multiple R: Cohen tables the total N, pwr solves for the error df v = N − u − 1)
  if (input.test === 'f2') return Math.ceil(r.v! - 1e-9) + input.u! + 1;
  return r.nNeeded;
}

/** One row of Table 2: the test, its three effect sizes (Table 1) and Cohen's three N. */
interface Row {
  label: string;
  input: Omit<PwrInput, 'solve' | 'alpha' | 'power' | 'effect'>;
  effects: [number, number, number];
  cohen: [number, number, number];
  /** The allowed difference from Cohen's N (absolute, or relative when below 1). */
  within?: number;
}

const ROWS: Row[] = [
  {
    label: '1. Mean difference (d, N per group)',
    input: { test: 't2' },
    effects: [0.2, 0.5, 0.8],
    cohen: [393, 64, 26],
  },
  {
    label: '2. Significance of r (total N)',
    input: { test: 'r' },
    effects: [0.1, 0.3, 0.5],
    cohen: [783, 85, 28],
  },
  {
    // (Fisher's z: n = 2 ((z_α + z_β) / q)² + 3 per group, Cohen 1988 ch. 4; the card's normal-theory test)
    label: '3. Difference between independent rs (q, N per group)',
    input: { test: 'q' },
    effects: [0.1, 0.3, 0.5],
    cohen: [1573, 177, 66],
  },
  {
    // The sign test of P = .5 against P = .5 + g, Cohen's g = .05, .15, .25 as Cohen's h of one proportion. Cohen
    // tabled the sign test from the binomial; the arcsine test needs 782, 85 and 29.
    label: '4. P = .5 and the sign test (g as h, one proportion, N)',
    input: { test: 'p1' },
    effects: [0.05, 0.15, 0.25].map(
      (g) => 2 * Math.asin(Math.sqrt(0.5 + g)) - 2 * Math.asin(Math.sqrt(0.5)),
    ) as [number, number, number],
    cohen: [783, 85, 30],
  },
  {
    label: '5. Difference of proportions (h, N per group)',
    input: { test: 'p2' },
    effects: [0.2, 0.5, 0.8],
    cohen: [392, 63, 25],
  },
  // (χ²: 1 df large and 5 df small as their rows imply; see the header)
  ...[
    [785, 87, 32],
    [964, 107, 39],
    [1090, 121, 44],
    [1194, 133, 48],
    [1287, 143, 51],
    [1362, 151, 54],
  ].map(
    (cohen, i): Row => ({
      label: `6. χ² with ${i + 1} df (w, total N)`,
      input: { test: 'chisq', df: i + 1 },
      effects: [0.1, 0.3, 0.5],
      cohen: cohen as [number, number, number],
      // (5 df: the row-implied 1287 is itself rounded from 143, so within 1%)
      ...(i === 4 ? { within: 0.01 } : {}),
    }),
  ),
  ...[
    [393, 64, 26],
    [322, 52, 21],
    [274, 45, 18],
    [240, 39, 16],
    [215, 35, 14],
    [195, 32, 13],
  ].map(
    (cohen, i): Row => ({
      label: `7. One-way ANOVA, ${i + 2} groups (f, N per group)`,
      input: { test: 'anova', k: i + 2 },
      effects: [0.1, 0.25, 0.4],
      cohen: cohen as [number, number, number],
    }),
  ),
  ...[
    [481, 67, 30],
    [547, 76, 34],
    [599, 84, 38],
    [645, 91, 42],
    [686, 97, 45],
    [726, 102, 48],
    [757, 107, 50],
  ].map(
    (cohen, i): Row => ({
      label: `8. Multiple R, ${i + 2} predictors (f², total N)`,
      input: { test: 'f2', u: i + 2 },
      effects: [0.02, 0.15, 0.35],
      cohen: cohen as [number, number, number],
      within: 0.05,
    }),
  ),
];

describe('Cohen (1992) Table 2: N for power .80 at α = .05', () => {
  it.each(ROWS.map((r) => [r.label, r] as const))(
    '%s',
    async (_, row) => {
      for (let i = 0; i < 3; i++) {
        const n = await needed({ ...row.input, effect: row.effects[i] });
        const c = row.cohen[i];
        const tol = row.within === undefined ? 1 : Math.ceil(row.within * c);
        near(`${SIZES[i]} (${row.effects[i]})`, n, c, tol);
      }
    },
    300_000,
  );
});

// The G*Power 3.1 manual (Faul, Erdfelder, Buchner & Lang; Heinrich-Heine-Universität Düsseldorf), chapters 19 and
// 20: exact noncentral-t power of the matched-pairs and one-sample t-tests, printed to six decimals; chapter 27: the
// z test of two independent correlations.
// https://www.psychologie.hhu.de/fileadmin/redaktion/Fakultaeten/Mathematisch-Naturwissenschaftliche_Fakultaet/Psychologie/AAP/gpower/GPowerManual.pdf
describe('G*Power 3.1 manual, chapters 19, 20 and 27: the paired and one-sample t-tests, two correlations', () => {
  it('ch. 19: matched pairs, post hoc power (Cohen 1969, p. 48)', async () => {
    const r = await pwrR({ test: 'paired', solve: 'power', alpha: 0.05, effect: 0.421637, n: 50 });
    near('power at dz = .421637, 50 pairs', r.power, 0.832114, 5e-7);
    const r0 = await pwrR({
      test: 'paired',
      solve: 'power',
      alpha: 0.05,
      effect: 0.2828427,
      n: 50,
    });
    near('power at dz = .2828427 (no correlation)', r0.power, 0.500352, 5e-7);
  }, 300_000);
  it('ch. 27: two independent correlations, equal groups (Cohen 1988, Example 4.3)', async () => {
    // r1 = .75, r2 = .88: q = −.4028126; at the power of the unequal design (.726352), equal groups need 84 each.
    const r = await pwrR({
      test: 'q',
      solve: 'n',
      alpha: 0.05,
      effect: -0.4028126,
      power: 0.726352,
    });
    near('N per group', r.nNeeded, 84, 0);
  }, 300_000);
  it('ch. 20: one sample, a priori N and the actual power at it', async () => {
    const one = await pwrR({
      test: 't1',
      solve: 'n',
      alpha: 0.05,
      alternative: 'greater',
      effect: 0.625,
      power: 0.95,
    });
    near('N for d = .625, one-tailed, power .95', one.nNeeded, 30, 0);
    const at30 = await pwrR({
      test: 't1',
      solve: 'power',
      alpha: 0.05,
      alternative: 'greater',
      effect: 0.625,
      n: 30,
    });
    near('actual power at N = 30', at30.power, 0.955144, 5e-7);
    const two = await pwrR({ test: 't1', solve: 'n', alpha: 0.01, effect: 0.1, power: 0.9 });
    near('N for d = .1, two-tailed, α .01, power .90', two.nNeeded, 1492, 0);
    const at1492 = await pwrR({ test: 't1', solve: 'power', alpha: 0.01, effect: 0.1, n: 1492 });
    near('actual power at N = 1492', at1492.power, 0.900169, 5e-7);
  }, 300_000);
});
