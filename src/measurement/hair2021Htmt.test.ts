// Hair, Hult, Ringle, Sarstedt, Danks & Ray (2021), PLS-SEM Using R (Springer, open access), section 4.6, Fig. 4.10:
// the HTMT of the simple corporate reputation model (COMP, LIKE, CUSA, CUSL; seminr's corp_rep_data, −99 replaced
// by the item means) and its bootstrap, 1,000 resamples, 90% percentile intervals (summary(alpha = 0.10)). The
// helper's upper bound is the 95th percentile, the interval's upper end (Franke & Sarstedt 2019).
//
// The original HTMT values reproduce to the printed three decimals. The resamples cannot be the book's (seminr draws
// them in R), so the upper bounds are compared within the Monte Carlo error of both sides: the percentile's standard
// error √(p(1 − p)/B) / f(q), with f the density at the 95th percentile of a normal with the printed bootstrap SD.
// No R: corp_rep_data is bundled with the app.

import { describe, it } from 'vitest';
import { sampleIndices } from '../engine/bootstrap';
import { cite, near } from '../validation/record';
import { corpRep } from './__fixtures__/data';
import { htmtDraws, htmtOfPairs, indicatorData, summariseHtmtDraws } from './htmt';

const items = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}_${i + 1}`);
const spec = {
  constructs: [
    { name: 'COMP', mode: 'A' as const, indicators: items('comp', 3) },
    { name: 'LIKE', mode: 'A' as const, indicators: items('like', 3) },
    { name: 'CUSA', mode: 'A' as const, indicators: ['cusa'] },
    { name: 'CUSL', mode: 'A' as const, indicators: items('cusl', 3) },
  ],
  paths: [],
};

// Fig. 4.10: pair, original, bootstrap SD, 95% CI (the upper end of the 90% interval).
const PRINTED: [string, string, number, number, number][] = [
  ['COMP', 'LIKE', 0.78, 0.04, 0.843],
  ['COMP', 'CUSA', 0.465, 0.056, 0.554],
  ['COMP', 'CUSL', 0.532, 0.059, 0.627],
  ['LIKE', 'CUSA', 0.577, 0.042, 0.647],
  ['LIKE', 'CUSL', 0.737, 0.042, 0.801],
  ['CUSA', 'CUSL', 0.755, 0.033, 0.803],
];
const BOOK_B = 1000;
const OUR_B = 10_000;
const P = 0.95;

/** Three Monte Carlo standard errors of the difference of two 95th percentiles (B draws each side). */
function tolerance(sd: number): number {
  const density = Math.exp(-0.5 * 1.6448536 ** 2) / Math.sqrt(2 * Math.PI) / sd;
  const se = (b: number) => Math.sqrt((P * (1 - P)) / b) / density;
  return 3 * Math.hypot(se(BOOK_B), se(OUR_B));
}

describe('Hair et al. (2021), Fig. 4.10: bootstrapped HTMT of the corporate reputation model', () => {
  const ind = indicatorData(corpRep().data, spec, 'mean');
  const pairs = PRINTED.map(([a, b]): [string, string] => [a, b]);
  const label =
    'Hair, J. F., Hult, G. T. M., Ringle, C. M., Sarstedt, M., Danks, N. P., & Ray, S. (2021). Partial least squares structural equation modeling (PLS-SEM) using R. Springer: section 4.6, Fig. 4.10 (seminr, corp_rep_data, 1,000 resamples)';
  const url = 'https://dx.doi.org/10.1007/978-3-030-80519-7';

  it('the HTMT of each pair as printed', () => {
    cite({ label, url });
    const got = htmtOfPairs(ind, pairs, undefined, 'absolute');
    PRINTED.forEach(([a, b, original], i) => near(`HTMT ${a}–${b}`, got[i], original, 0.0005));
  });

  it('the upper bound of each pair within the Monte Carlo error of the printed 95% CI', () => {
    cite({ label, url });
    const n = ind.cols[0].length;
    const draws = htmtDraws(ind, pairs, (b) => sampleIndices(1, b, n), 0, OUR_B, 'absolute');
    const boot = summariseHtmtDraws(ind, pairs, draws, 1, 'absolute');
    PRINTED.forEach(([a, b, , sd, upper], i) =>
      near(
        `HTMT ${a}–${b}: upper bound (95th percentile)`,
        boot.pairs[i].upper,
        upper,
        tolerance(sd),
        {
          monteCarlo: true,
        },
      ),
    );
  }, 300_000);
});
