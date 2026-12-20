// Wen, Marsh & Hau's (2010) appropriately standardised interaction, against Marsh, Wen, Hau & Nagengast (2013), in
// Hancock & Mueller (eds.), Structural Equation Modeling: A Second Course, 2nd ed., ch. 7, pp. 287–288: the
// unconstrained product-indicator model (LISREL, N = 500) with γ′3 = .153 (the usual standardised interaction),
// φ11 = .951, φ22 = 1.106 and φ33 = 1.223 gives γ″3 = .142 (Eq. 7.17). The estimates themselves are reproduced from
// the chapter's Appendix A matrix in desktop lavaan with the Wishart likelihood (scratch check, 2026-12-20).

import { describe, expect, it } from 'vitest';
import type { CbEstimate } from '../../engine/cbsem';
import { appropriateStd } from './CbTabs';

const est = (lhs: string, op: CbEstimate['op'], rhs: string, value: number, std = NaN) =>
  ({ kind: 'fixed', lhs, op, rhs, est: value, se: null, z: null, p: null, std }) as CbEstimate;

describe('appropriately standardised latent interaction (Wen, Marsh & Hau 2010)', () => {
  const estimates = [
    est('eta', '~', 'k1', 0.429, 0.423),
    est('eta', '~', 'k2', 0.319, 0.338),
    est('eta', '~', 'k1k2', 0.137, 0.153),
    est('k1', '~~', 'k1', 0.951),
    est('k2', '~~', 'k2', 1.106),
    est('k1k2', '~~', 'k1k2', 1.223),
  ];
  const mo = { construct: 0, from: 'k1', moderator: 'k2', to: 'eta' };

  it('reproduces Marsh et al.’s γ″3 = .142 from γ′3 = .153 (Eq. 7.17)', () => {
    const g = appropriateStd({ estimates, constructs: ['k1k2'], interaction: undefined }, mo);
    expect(g!).toBeCloseTo(0.142, 3);
  });

  it('a quadratic term uses φ11 / √φ33', () => {
    const q = [
      est('eta', '~', 'kk', -0.164, -0.281),
      est('k', '~~', 'k', 0.833),
      est('kk', '~~', 'kk', 1.338),
    ];
    const g = appropriateStd(
      { estimates: q, constructs: ['kk'], interaction: undefined },
      { construct: 0, from: 'k', moderator: 'k', to: 'eta' },
    );
    expect(g!).toBeCloseTo((-0.281 * 0.833) / Math.sqrt(1.338), 10);
  });

  it('is undefined for LMS and QML, which have no product factor', () => {
    for (const interaction of ['lms', 'qml'] as const)
      expect(appropriateStd({ estimates, constructs: ['k1k2'], interaction }, mo)).toBeUndefined();
  });

  it('is undefined when a factor variance is missing', () => {
    const partial = estimates.filter((e) => e.lhs !== 'k1k2' || e.op !== '~~');
    expect(
      appropriateStd({ estimates: partial, constructs: ['k1k2'], interaction: undefined }, mo),
    ).toBeUndefined();
  });
});
