// Shipley (2009), "Confirmatory path analysis in a generalized multilevel context", Ecology 90: the simulated data
// of his Fig. 3 (piecewiseSEM's shipley dataset), trees nested in sites, the normal variables by nlme's lme and
// survival by glmer. The card's d-separation tests of the normal claims against Tables 2 (the correct model, Fig. 3)
// and 3 (the incorrect one, Fig. 4). Run with npm run test:webr.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import commonR from './R/common.R?raw';
import { rCall } from './bridge';
import { psemR, type PsemInput, type PsemResult, type PsemStructure } from './psem';
import { callJson, withR } from './runtime';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

async function shipley(): Promise<Dataset> {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'piecewiseSEM', name: 'shipley', na: [] },
    'piecewiseSEM',
  );
  return {
    names: raw.names,
    cols: raw.cols.map((col) => Float64Array.from(col, (v) => (typeof v === 'number' ? v : NaN))),
  };
}

const model = (growthFrom: string): PsemStructure => ({
  equations: [
    { y: 'DD', x: ['lat'] },
    { y: 'Date', x: ['DD'] },
    { y: 'Growth', x: [growthFrom] },
    { y: 'Live', x: ['Growth'] },
  ],
  isolated: [],
  correlations: [],
});
const input: PsemInput = {
  families: { Live: 'binomial' },
  group: 'site',
  group2: 'tree',
  mixed: 'nlme',
  standardize: 'latent.linear',
};
const claimP = (r: PsemResult, y: string, x: string) => {
  const c = r.claims.find((k) => k.y === y && k.x === x);
  if (!c)
    throw new Error(`no claim ${y} ~ ${x}: ${r.claims.map((k) => `${k.y} ~ ${k.x}`).join(', ')}`);
  return c.p!;
};

describe('Shipley (2009): d-separation tests with trees nested in sites', () => {
  beforeEach(() =>
    cite({
      label:
        'Shipley, B. (2009). Confirmatory path analysis in a generalized multilevel context. Ecology, 90(2), 363-368: the null probabilities of the normal d-separation claims in Tables 2 and 3',
      url: 'https://dx.doi.org/10.1890/08-1034.1',
    }),
  );

  it('Table 2 (the correct model, Fig. 3): (X1, X3) | X2 and (X1, X4) | X3', async () => {
    const r = await psemR(await shipley(), model('Date'), input);
    near('(lat, Date) | DD', claimP(r, 'Date', 'lat'), 0.9373, 0.0001);
    near('(lat, Growth) | Date', claimP(r, 'Growth', 'lat'), 0.3837, 0.0001);
    // the nested column reaches the models: without it (sites only) the test of the claim changes
    const { group2: _drop, ...sitesOnly } = input;
    const r1 = await psemR(await shipley(), model('Date'), sitesOnly);
    expect(Math.abs(claimP(r1, 'Growth', 'lat') - claimP(r, 'Growth', 'lat'))).toBeGreaterThan(
      1e-4,
    );
  }, 900_000);

  it('Table 3 (the incorrect model, Fig. 4): (X1, X4) | X2 and (X3, X4) | X2', async () => {
    const r = await psemR(await shipley(), model('DD'), input);
    near('(lat, Growth) | DD', claimP(r, 'Growth', 'lat'), 0.4026, 0.0001);
    near('(Date, Growth) | DD', claimP(r, 'Growth', 'Date'), 0.000014, 0.0000005);
  }, 900_000);
});

// The nested grouping column through lme4 against piecewiseSEM called directly, as its help page writes the models.
describe('nested random intercepts (lme4) equal piecewiseSEM called directly', () => {
  // (withR drives webR, so the comparison is within webR; with PS_NATIVE_R the card runs in desktop R, whose lme4 and
  // pbkrtest builds differ from webR's in the fourth decimal of the Kenward-Roger tests)
  it.skipIf(!!process.env.PS_NATIVE_R)(
    'Fisher’s C and every claim of the correct model with (1 | site/tree)',
    async () => {
      const r = await psemR(await shipley(), model('Date'), { ...input, mixed: 'lme4' });
      const ref = (await withR(['jsonlite', 'piecewiseSEM', 'lme4'], { common: commonR }, (webR) =>
        callJson(
          webR,
          `suppressPackageStartupMessages({ library(piecewiseSEM); library(lme4) })
        d <- shipley[complete.cases(shipley[c("DD", "lat", "Date", "Growth", "Live", "site", "tree")]), ]
        d$site <- factor(d$site); d$tree <- factor(d$tree)
        m <- suppressWarnings(psem(lmer(DD ~ lat + (1 | site/tree), data = d), lmer(Date ~ DD + (1 | site/tree), data = d),
          lmer(Growth ~ Date + (1 | site/tree), data = d), glmer(Live ~ Growth + (1 | site/tree), family = binomial, data = d)))
        ds <- suppressWarnings(dSep(m, .progressBar = FALSE))
        ps_json(list(C = -2 * sum(log(ds$P.Value)), p = ds$P.Value))`,
          null,
        ),
      )) as { C: number; p: number[] };
      expect(r.fisherC).toBeCloseTo(ref.C, 6);
      expect(r.claims.map((c) => c.p)).toHaveLength(ref.p.length);
      r.claims.forEach((c, i) => expect(c.p!, `${c.y} ~ ${c.x}`).toBeCloseTo(ref.p[i], 6));
    },
    900_000,
  );
});
