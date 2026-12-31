// Cantaluppi, G. (2012), "A partial least squares algorithm handling ordinal variables also in presence of a small
// number of categories" (arXiv:1212.5049), section 7.1, Table 1: ordinal PLS (OPLS: PLS on the polychoric
// correlations of the items) of the ECSI model on the mobile phone data (Tenenhaus et al. 2005; seminr's and plspm's
// mobi, 250 cases, 24 items on 10 categories). The card's ordinal PLS (OrdPLS through cSEM, every item ordered,
// centroid inner weighting) reproduces all twelve OPLS path coefficients to the printed three decimals. (The
// paper's PLS column, on Pearson correlations, differs from today's mobi by up to .02 (Expectation <- Image .505
// against .491), so it was computed on another version of the data; OPLS, on polychoric correlations, depends
// only on the order of the categories.)
// Run with npm run test:webr (or natively: WEBR_TESTS=1 PS_NATIVE_R=1).

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { cite, near } from '../validation/record';
import { rCall } from './bridge';
import { estimatePlsR } from './pls';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const items = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}${i + 1}`);
const fac = (name: string, indicators: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
});
const constructs = [
  fac('Image', items('IMAG', 5)),
  fac('Expectation', items('CUEX', 3)),
  fac('Quality', items('PERQ', 7)),
  fac('Value', items('PERV', 2)),
  fac('Satisfaction', items('CUSA', 3)),
  fac('Complaints', ['CUSCO']),
  fac('Loyalty', items('CUSL', 3)),
];
// Table 1: Y1 Image, Y2 Expectation, Y3 Quality, Y4 Value, Y5 Satisfaction, Y6 Complaints, Y7 Loyalty.
const OPLS: [string, string, number][] = [
  ['Image', 'Expectation', 0.584],
  ['Expectation', 'Quality', 0.612],
  ['Expectation', 'Value', 0.037],
  ['Quality', 'Value', 0.596],
  ['Image', 'Satisfaction', 0.199],
  ['Expectation', 'Satisfaction', 0.035],
  ['Quality', 'Satisfaction', 0.517],
  ['Value', 'Satisfaction', 0.198],
  ['Satisfaction', 'Complaints', 0.563],
  ['Image', 'Loyalty', 0.261],
  ['Satisfaction', 'Loyalty', 0.493],
  ['Complaints', 'Loyalty', 0.043],
];
const spec: ModelSpec = {
  constructs,
  paths: OPLS.map(([from, to]) => ({ from, to })),
  ordered: constructs.flatMap((c) => c.indicators),
};

const mobi = async (): Promise<Dataset> => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'seminr', name: 'mobi', na: [] },
    'seminr',
  );
  return {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
};

describe('Cantaluppi (2012), Table 1: ordinal PLS of the mobile phone ECSI model', () => {
  beforeEach(() =>
    cite({
      label:
        'Cantaluppi, G. (2012). A partial least squares algorithm handling ordinal variables also in presence of a small number of categories. arXiv:1212.5049, section 7.1, Table 1 (OPLS column; mobile phone data, N = 250)',
      url: 'https://arxiv.org/abs/1212.5049',
    }),
  );

  it('the twelve OPLS path coefficients (OrdPLS, centroid weighting)', async () => {
    const r = await estimatePlsR(
      await mobi(),
      spec,
      {
        scheme: 'centroid',
        consistent: false,
        missing: 'casewise',
        tolerance: 1e-10,
        maxIter: 1000,
      },
      'cSEM',
    );
    expect(r.n).toBe(250);
    expect(r.ordinal).toEqual(spec.ordered);
    const at = (n: string) => r.constructs.indexOf(n);
    for (const [from, to, b] of OPLS)
      near(`${from} → ${to}`, r.pathCoef[at(from)][at(to)], b, 0.0005);
  }, 600_000);
});
