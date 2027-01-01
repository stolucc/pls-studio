// Schuberth, Rademaker & Henseler (2023), "Assessing the overall fit of composite models estimated by partial least
// squares path modeling", European Journal of Marketing 57(6), 1678–1702, Figure 1: three composites in a chain,
// η1 → η2 → η3, each formed from three indicators with fixed population weights and indicator correlations. Three
// population models: (1) the chain itself; (2) the chain plus a direct effect η1 → η3 of .4; (3) the first two
// composites in reversed order, η2 → η1 → η3. The chain is estimated in each, and Figure 1 prints the population SRMR,
// d_G, NFI and GFI of that estimated model.
//
// PLS needs raw data, so each example carries 500 rows whose sample correlation matrix is exactly the population
// matrix (normal draws, whitened by their own covariance and coloured by the population's Cholesky factor): the
// estimates are then the population values, and so is the fit.

import type { Dataset } from '../engine/types';
import { cholesky, matMul, transpose, type Mat } from '../engine/linalg';
import { normalRng } from '../engine/population';
import { newId, type Construct, type ModelState, type Settings } from '../model/project';
import type { BuiltinExample } from './textbook';

export const SCHUBERTH_NAMES = ['x11', 'x12', 'x13', 'x21', 'x22', 'x23', 'x31', 'x32', 'x33'];
export const SCHUBERTH_N = 500;

/** The indicator correlations within each block (Figure 1). */
const BLOCK_R: Mat[] = [
  [
    [1, 0.5, 0.5],
    [0.5, 1, 0.5],
    [0.5, 0.5, 1],
  ],
  [
    [1, 0.25, 0.4],
    [0.25, 1, 0.16],
    [0.4, 0.16, 1],
  ],
  [
    [1, 0.2, 0],
    [0.2, 1, 0.4],
    [0, 0.4, 1],
  ],
];
/** The population weights of each block (each composite has unit variance). */
export const SCHUBERTH_WEIGHTS = [
  [0.6, 0.4, 0.2],
  [0.4, 0.5, 0.5],
  [0.3, 0.5, 0.6],
];

export type SchuberthScenario = 1 | 2 | 3;

/**
 * The composites' correlations in each population model: (1) paths .5 and .6, so η1–η3 = .3; (2) with the direct effect
 * .4, η3 = .4 η1 + .6 η2 + ζ gives η1–η3 = .4 + .6 · .5 = .7 and η2–η3 = .4 · .5 + .6 = .8; (3) η2 → η1 (.5) → η3 (.6),
 * so η2–η3 = .3.
 */
const COMPOSITE_R: Record<SchuberthScenario, Mat> = {
  1: [
    [1, 0.5, 0.3],
    [0.5, 1, 0.6],
    [0.3, 0.6, 1],
  ],
  2: [
    [1, 0.5, 0.7],
    [0.5, 1, 0.8],
    [0.7, 0.8, 1],
  ],
  3: [
    [1, 0.5, 0.6],
    [0.5, 1, 0.3],
    [0.6, 0.3, 1],
  ],
};

/**
 * The population indicator correlation matrix of a scenario: the blocks' own correlations on the diagonal, and
 * between blocks a and b, (R_a w_a) ρ_ab (R_b w_b)ᵀ (the composite model: indicators correlate across blocks only
 * through their composites).
 */
export function schuberthPopulation(scenario: SchuberthScenario): Mat {
  const Rw = BLOCK_R.map((R, b) =>
    R.map((row) => row.reduce((s, v, k) => s + v * SCHUBERTH_WEIGHTS[b][k], 0)),
  );
  const eta = COMPOSITE_R[scenario];
  const S: Mat = SCHUBERTH_NAMES.map(() => Array<number>(9).fill(0));
  for (let a = 0; a < 3; a++)
    for (let b = 0; b < 3; b++)
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++)
          S[a * 3 + i][b * 3 + j] = a === b ? BLOCK_R[a][i][j] : Rw[a][i] * eta[a][b] * Rw[b][j];
  return S;
}

/** n rows whose sample correlation matrix (and covariance matrix, with n − 1) is exactly `target`. */
export function exactData(names: string[], target: Mat, n: number, seed: number): Dataset {
  const p = names.length;
  const z = normalRng(seed);
  const Z: Mat = Array.from({ length: n }, () => names.map(() => z()));
  const mean = names.map((_, j) => Z.reduce((s, r) => s + r[j], 0) / n);
  const Zc = Z.map((r) => r.map((v, j) => v - mean[j]));
  const C = matMul(transpose(Zc), Zc).map((r) => r.map((v) => v / (n - 1)));
  const LC = cholesky(C);
  const LT = cholesky(target);
  if (!LC || !LT) throw new Error('The target matrix is not positive definite.');
  // Zc L_C⁻ᵀ has identity covariance; times L_Tᵀ it has the target's
  const white = matMul(Zc, transpose(inverseLower(LC)));
  const X = matMul(white, transpose(LT));
  return { names, cols: Array.from({ length: p }, (_, j) => Float64Array.from(X, (r) => r[j])) };
}

/** The inverse of a lower-triangular matrix. */
function inverseLower(L: Mat): Mat {
  const n = L.length;
  const out: Mat = L.map(() => Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    out[i][i] = 1 / L[i][i];
    for (let j = 0; j < i; j++) {
      let s = 0;
      for (let k = j; k < i; k++) s -= L[i][k] * out[k][j];
      out[i][j] = s / L[i][i];
    }
  }
  return out;
}

const TITLES: Record<SchuberthScenario, string> = {
  1: 'No misspecification',
  2: 'Direct effect not included',
  3: 'Reversed order',
};

/** The example of one scenario: its population data and the estimated chain η1 → η2 → η3, composites by Mode B. */
export function makeSchuberthExample(scenario: SchuberthScenario) {
  return (settings: Settings): BuiltinExample => {
    const K = (name: string, b: number): Construct => ({
      id: newId('c'),
      name,
      type: 'composite',
      mode: 'B',
      indicators: SCHUBERTH_NAMES.slice(b * 3, b * 3 + 3),
      x: b * 420,
      y: 0,
      side: 'bottom',
    });
    const [e1, e2, e3] = [K('eta1', 0), K('eta2', 1), K('eta3', 2)];
    const model: ModelState = {
      constructs: [e1, e2, e3],
      paths: [
        { id: newId('p'), from: e1.id, to: e2.id },
        { id: newId('p'), from: e2.id, to: e3.id },
      ],
      moderations: [],
    };
    return {
      name: `Fit of a composite model, scenario ${scenario}: ${TITLES[scenario].toLowerCase()} (Schuberth et al. 2023)`,
      data: exactData(SCHUBERTH_NAMES, schuberthPopulation(scenario), SCHUBERTH_N, 2023 + scenario),
      info: {
        fileName: `Schuberth, Rademaker & Henseler (2023), Figure 1, scenario ${scenario} (population data)`,
        rows: SCHUBERTH_N,
        missingCells: 0,
        excluded: [],
        kind: 'raw',
      },
      model,
      settings: {
        ...settings,
        method: 'pls',
        engine: 'builtin',
        consistent: false,
        scheme: 'path',
        plsDG: 'log10',
        plsGfi: 'ULS',
      },
    };
  };
}
