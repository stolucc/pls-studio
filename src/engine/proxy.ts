// How well scores stand in for a factor (Rigdon, Becker & Sarstedt 2019, "Factor indeterminacy as metrological
// uncertainty", Multivariate Behavioral Research 54(3)). A common factor is not pinned down by its indicators: many
// variables fit the model equally well as the factor, and any score computed from the indicators is a proxy for it.
//
// For factor k, with Λ the loadings, Φ the factors' covariance matrix and Σ̂ the model-implied covariance matrix of
// the indicators:
// - determinacy ρ_k = √([Φ Λᵀ Σ̂⁻¹ Λ Φ]_kk / Φ_kk): the correlation of the factor with the best score the indicators
//   allow (its regression score); ρ² is that score's reliability. Mplus's FSDETERMINACY, lavaan's
//   lavInspect(fit, "fs.determinacy").
// - Guttman's (1955) minimum correlation 2ρ² − 1: how far apart two variables can be that are both equally valid
//   versions of the factor. Near 1 the factor is well determined; near 0 or below, two "versions" of it can be
//   unrelated.
// - a composite C = wᵀx's correlation with the factor, (wᵀ Λ Φ)_k / √(wᵀ Σ̂ w · Φ_kk), the same for every version of the
//   factor and at most ρ: here the sum score, unit weights on the factor's indicators each divided by its
//   model-implied standard deviation (a sum of standardised items, as a "unit weights" composite in PLS).

import { invert, type Mat } from './linalg';

export interface ScoreProxy {
  /** correlation of the factor with its regression score */
  determinacy: number;
  /** Guttman's minimum correlation between two equally valid versions of the factor, 2ρ² − 1 */
  guttman: number;
  /** correlation of the sum of the factor's standardised indicators with the factor (NaN without indicators) */
  sumScore: number;
}

/**
 * The determinacy, Guttman's minimum correlation and the sum score's correlation with each factor. `L` is p × k,
 * `Phi` k × k, `Sigma` p × p (model-implied); `blocks[k]` lists the indicators summed for factor k.
 */
export function scoreProxies(L: Mat, Phi: Mat, Sigma: Mat, blocks: number[][]): ScoreProxy[] {
  const p = L.length;
  const k = Phi.length;
  const Si = invert(Sigma);
  // LP = Λ Φ (p × k)
  const LP = L.map((row) => Phi[0].map((_, j) => row.reduce((s, v, a) => s + v * Phi[a][j], 0)));
  return Array.from({ length: k }, (_, f) => {
    let q = 0;
    for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) q += LP[i][f] * Si[i][j] * LP[j][f];
    const rho2 = q / Phi[f][f];
    const block = blocks[f] ?? [];
    let sumScore = NaN;
    if (block.length) {
      const w = new Array<number>(p).fill(0);
      for (const i of block) w[i] = 1 / Math.sqrt(Sigma[i][i]);
      let cov = 0;
      let varC = 0;
      for (let i = 0; i < p; i++) {
        cov += w[i] * LP[i][f];
        for (let j = 0; j < p; j++) varC += w[i] * Sigma[i][j] * w[j];
      }
      sumScore = cov / Math.sqrt(varC * Phi[f][f]);
    }
    return { determinacy: Math.sqrt(rho2), guttman: 2 * rho2 - 1, sumScore };
  });
}
