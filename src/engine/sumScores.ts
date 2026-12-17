// The sum-score benchmark for a PLS model (Rigdon 2012, "Rethinking partial least squares path modeling: In praise of
// simple methods", Long Range Planning 45): the same model with every construct a plain sum score (unit weights on
// its standardised indicators, mode 'unit'), its path coefficients and R² next to the PLS ones, and how closely each
// PLS composite follows its sum score. Where they agree, the weighting buys little; where they part, the weights do
// something worth looking at (an item weighted down or up).

import { estimatePls } from './pls';
import type { Dataset, ModelSpec, PlsOptions, PlsResult } from './types';

export interface SumScoreBenchmark {
  paths: { from: string; to: string; pls: number; sum: number }[];
  r2: { construct: string; pls: number; sum: number }[];
  /** correlation of each construct's PLS score with its sum score */
  agreement: { construct: string; r: number }[];
}

const corr = (a: Float64Array, b: Float64Array) => {
  const n = a.length;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i] / n;
    mb += b[i] / n;
  }
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return sab / Math.sqrt(saa * sbb);
};

/**
 * Refits `spec` with every construct a sum score and compares it with `pls`, the PLS result of the same model and
 * data (estimated with `options`).
 */
export function sumScoreBenchmark(
  data: Dataset,
  spec: ModelSpec,
  options: Partial<PlsOptions>,
  pls: PlsResult,
): SumScoreBenchmark {
  const unitSpec: ModelSpec = {
    ...spec,
    constructs: spec.constructs.map((k) => ({ ...k, mode: 'unit' as const })),
  };
  const sum = estimatePls(data, unitSpec, { ...options, consistent: false, approach: 'PLS-PM' });
  if (sum.n !== pls.n)
    throw new Error('The sum scores were computed on other cases than the PLS result.');
  const at = (r: PlsResult, name: string) => r.constructs.indexOf(name);
  const paths: SumScoreBenchmark['paths'] = [];
  pls.constructs.forEach((from, i) =>
    pls.constructs.forEach((to, j) => {
      if (pls.pathCoef[i][j] === 0) return;
      paths.push({
        from,
        to,
        pls: pls.pathCoef[i][j],
        sum: sum.pathCoef[at(sum, from)][at(sum, to)],
      });
    }),
  );
  const r2 = pls.constructs.flatMap((construct, j) => {
    const a = pls.rSquared[j];
    const b = sum.rSquared[at(sum, construct)];
    return a === null || b === null ? [] : [{ construct, pls: a, sum: b }];
  });
  const agreement = pls.constructs.map((construct, j) => ({
    construct,
    r: corr(pls.scores[j], sum.scores[at(sum, construct)]),
  }));
  return { paths, r2, agreement };
}
