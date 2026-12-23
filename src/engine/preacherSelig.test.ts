// Preacher & Selig (2012), "Advantages of Monte Carlo confidence intervals for indirect effects":
// the built-in Monte Carlo CIs (mcci.ts) against the paper's two Tal-Or et al. (2010) examples.
// The paper draws each coefficient from N(estimate, SE²) independently (its Appendix A), because
// the published path analysis gave negligible covariances among them. The test hands mcIndirect
// those estimates and a diagonal covariance matrix, which is the same computation.

import { beforeEach, describe, expect, it } from 'vitest';
import type { CbResult } from './cbsem';
import { mcIndirect } from './mcci';
import { cite, near } from '../validation/record';

/** The Figure 4 model: X → M1 → Y, X → M2 → Y, and the direct path X → Y. */
function talOr(): CbResult {
  // [outcome, predictor, estimate, SE]; the direct path's values are not printed and do not
  // enter any indirect effect, so it carries placeholders.
  const paths: [string, string, number, number][] = [
    ['M1', 'X', 0.48, 0.24],
    ['M2', 'X', 0.62, 0.31],
    ['Y', 'M1', 0.4, 0.09],
    ['Y', 'M2', 0.32, 0.07],
    ['Y', 'X', 0.1, 0.2],
  ];
  const vcov = paths.map((_, i) => paths.map((p, j) => (i === j ? p[3] ** 2 : 0)));
  return {
    constructs: ['X', 'M1', 'M2', 'Y'],
    estimates: paths.map(([lhs, rhs, est, se], index) => ({
      kind: 'path',
      lhs,
      op: '~',
      rhs,
      est,
      se,
      index,
    })),
    vcov,
  } as unknown as CbResult;
}

describe('Preacher & Selig (2012): Monte Carlo CIs of indirect effects, the Tal-Or et al. (2010) example', () => {
  beforeEach(() =>
    cite({
      label:
        'Preacher, K. J., & Selig, J. P. (2012). Advantages of Monte Carlo confidence intervals for indirect effects. Communication Methods and Measures, 6(2), 77-98: Table 2 (a1b1) and Table 3 (a1b1 + a2b2), Monte Carlo rows, 20,000 draws',
      url: 'https://dx.doi.org/10.1080/19312458.2012.679848',
    }),
  );

  const res = () => mcIndirect(talOr(), 20000, 1, 0.95);
  // The 2.5% and 97.5% quantiles of 20,000 draws vary by about 0.002–0.004 from seed to seed
  // (200 seeds of the paper's Appendix A code); 0.01 covers that and the printed rounding.
  const tol = 0.01;

  it('Table 2: X → M1 → Y, 95% CI [0.004, 0.423]', () => {
    // Only the path through M1 is wanted here, so M2's paths are left out of the model.
    const cb = talOr();
    const keep = cb.estimates.filter((e) => e.lhs !== 'M2' && e.rhs !== 'M2');
    const idx = keep.map((e) => e.index!);
    const one = {
      ...cb,
      constructs: ['X', 'M1', 'Y'],
      estimates: keep.map((e, i) => ({ ...e, index: i })),
      vcov: idx.map((a) => idx.map((b) => cb.vcov![a][b])),
    } as CbResult;
    const r = mcIndirect(one, 20000, 1, 0.95).find((x) => x.from === 'X' && x.to === 'Y')!;
    expect(r.est).toBeCloseTo(0.48 * 0.4, 12);
    near('a1b1: lower limit', r.ciLow, 0.004, tol, { monteCarlo: true });
    near('a1b1: upper limit', r.ciHigh, 0.423, tol, { monteCarlo: true });
  });

  it('Table 3: the total indirect effect a1b1 + a2b2, 95% CI [0.109, 0.716]', () => {
    const r = res().find((x) => x.from === 'X' && x.to === 'Y')!;
    expect(r.est).toBeCloseTo(0.48 * 0.4 + 0.62 * 0.32, 12);
    near('a1b1 + a2b2: lower limit', r.ciLow, 0.109, tol, { monteCarlo: true });
    near('a1b1 + a2b2: upper limit', r.ciHigh, 0.716, tol, { monteCarlo: true });
  });
});
