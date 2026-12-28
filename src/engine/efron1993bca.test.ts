// Efron, B., & Tibshirani, R. J. (1993). An Introduction to the Bootstrap. Chapman & Hall. Section 14.3,
// the spatial test data (Table 14.1, 26 children's A scores) and the 90% BCa interval of Table 14.2 for
// θ = var(A), the plug-in variance Σ(A − Ā)²/n = 171.5.
//
// The book gives the ingredients of the interval: the jackknife acceleration â = .061 (eq. 14.15), the bias
// correction ẑ0 = Φ⁻¹(1116 / 2000) = .146 (1116 of its 2000 draws below θ̂, eq. 14.14), and from them the
// BCa levels .110 and .985 (eq. 14.10): the 220th to the 1970th of the 2000 ordered draws. The book's draws
// are not printed, so the check feeds summarise() (the code every built-in and R-bridge BCa interval goes
// through; R's boot_summary equals it, src/rengine/bca.webr.test.ts) the real jackknife values and 2000
// draws with exactly 1116 below θ̂: draws 1, 2, ..., 2000, so a limit's value is its order statistic.
// The upper level is .98448, printed as .985 (to three decimals .984): the book rounds it up, hence 1970.

import { describe, it } from 'vitest';
import { near, same } from '../validation/record';
import { summarise } from './bootstrap';

const A = [
  48, 36, 20, 29, 42, 42, 20, 42, 22, 41, 45, 14, 6, 0, 33, 28, 34, 4, 32, 24, 47, 41, 24, 26, 30,
  41,
];
const plugInVariance = (x: number[]) => {
  const m = x.reduce((s, v) => s + v, 0) / x.length;
  return x.reduce((s, v) => s + (v - m) ** 2, 0) / x.length;
};

describe('Efron & Tibshirani (1993), section 14.3: the BCa interval for the spatial test data', () => {
  const theta = plugInVariance(A);
  const jack = A.map((_, i) => plugInVariance(A.filter((__, k) => k !== i)));

  it('θ̂ = 171.5 and the jackknife acceleration â = .061 (eq. 14.15)', () => {
    near('θ̂ = var(A)', theta, 171.5, 0.05);
    const jm = jack.reduce((s, v) => s + v, 0) / jack.length;
    const d2 = jack.reduce((s, v) => s + (jm - v) ** 2, 0);
    const d3 = jack.reduce((s, v) => s + (jm - v) ** 3, 0);
    near('acceleration â', d3 / (6 * d2 ** 1.5), 0.061, 0.0005);
  });

  it('with 1116 of 2000 draws below θ̂, the 90% BCa levels are .110 and .985 (the 220th and 1970th draws)', () => {
    const draws = Array.from({ length: 2000 }, (_, i) => i + 1);
    // 1116 draws below the estimate: ẑ0 = Φ⁻¹(.558) = .146
    const s = summarise(draws, 1116.5, 0.9, 2, jack);
    // boot.ci's order statistics: level p sits at (B + 1)p
    const lo = s.ciLow / 2001;
    const hi = s.ciHigh / 2001;
    near('BCa lower level', lo, 0.11, 0.0005);
    near('BCa upper level (printed rounded up)', hi, 0.985, 0.001);
    same('lower limit: ordered draw', Math.round(s.ciLow), 220);
    near('upper limit: ordered draw', s.ciHigh, 1970, 2);
    // the percentile interval would be the 100th to the 1900th
    const perc = summarise(draws, 1116.5, 0.9, 2);
    near('percentile lower level', perc.ciLow / 2001, 0.05, 0.0005);
  });
});
