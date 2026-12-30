// Bakk & Kuha (2018), "Two-step estimation of models between latent classes and external variables",
// Psychometrika 83(4), section 4.1: the real-data example of the latent class card's three-step covariate analysis.
// Four latent classes of tolerance from five binary items of the 1976-77 General Social Survey (tolerance toward
// atheists, communists, militarists, racists and homosexuals; N 2689), and a multinomial logit of class on
// education (high school, college; reference less than high school) and birth cohort (1-4), with "Tolerant" the
// reference class. The paper's estimates are from Latent GOLD 5.1: Table 6 the measurement model, Table 7 the
// structural model by the BCH and ML three-step estimators.
//
// Latent GOLD estimates step 1 at the posterior mode under its default priors (Bayes constants 1; Vermunt &
// Magidson, Technical Guide for Latent GOLD 5.1, section 7.3), so the card's "Latent GOLD priors" option is checked
// against the tables; with plain maximum likelihood (poLCA) the "Intolerant of Left" class's cohort slope is about
// .28 instead of .42, which the last test documents.
//
// One printed number is not reproduced: the "Intolerant" class's probability of tolerating communists is .02 in
// Table 6 (and in Table 8's first column), the card .042 with or without the priors, while the other nineteen
// probabilities and the class sizes agree within .006 and the step-3 estimates with Table 7. The test checks that
// cell separately and records the difference.
//
// The data are the replication file of Bakk, Oberski & Vermunt (2014), Harvard Dataverse
// (https://dx.doi.org/10.7910/DVN/24497, GSScombined_1977original.RData), whose licence is not stated, so the test
// reads them from .cache/bakk2014gss/gss1977.csv and is skipped without it. The file keeps the cases with all five
// items and has the authors' recoded columns: the items atheists_, communists_, militarists_, racist_ and homtest
// (1 tolerant), education (0, 1 high school, 2 college) as highschool and college, and cohort_ + 1 as cohort
// (missing where the survey has no answer; those cases are left out of step 3 only).
// Run with npm run test:webr.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { DATA_CACHE } from '../examples/testData';
import { cite, near } from '../validation/record';
import { lcaR, type LcaAuxMethod, type LcaResult } from './items';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const FILE = join(DATA_CACHE, 'bakk2014gss', 'gss1977.csv');
const ITEMS = ['atheists', 'communists', 'militarists', 'racists', 'homosexuals'];
const CITATION = {
  label:
    'Bakk, Z., & Kuha, J. (2018). Two-step estimation of models between latent classes and external variables. Psychometrika, 83(4), 871-892: Tables 6 and 7 (GSS 1976-77 tolerance items, Latent GOLD 5.1), data of Bakk, Oberski & Vermunt (2014), Harvard Dataverse, doi:10.7910/DVN/24497',
  url: 'https://dx.doi.org/10.1007/s11336-017-9592-7',
};

const run = (method: LcaAuxMethod, prior: boolean) =>
  lcaR(parseCsv(readFileSync(FILE, 'utf8')).dataset, ITEMS, [4], 10, 1, {
    aux: {
      distal: [],
      covariates: ['highschool', 'college', 'cohort'],
      method,
      classes: 4,
      reference: 2,
    },
    ...(prior ? { prior: 'latentgold' as const } : {}),
  });

type Label = 'tolerant' | 'right' | 'left' | 'intolerant';

/**
 * The paper's name of each fitted class (numbered by size): the most and the least tolerant on average, and of the
 * other two "Intolerant of Right" the one less tolerant of racists.
 */
function labels(r: LcaResult): Label[] {
  const tolerant = (item: number, c: number) => {
    const p = r.models[0].probs[item];
    return p.byClass[c][p.categories.indexOf('1')];
  };
  const mean = [0, 1, 2, 3].map((c) => ITEMS.reduce((s, _, i) => s + tolerant(i, c), 0) / 5);
  const byMean = [0, 1, 2, 3].sort((a, b) => mean[a] - mean[b]);
  const [low, mid1, mid2, high] = byMean;
  const right = tolerant(3, mid1) < tolerant(3, mid2) ? mid1 : mid2;
  const out: Label[] = [];
  out[low] = 'intolerant';
  out[high] = 'tolerant';
  out[right] = 'right';
  out[right === mid1 ? mid2 : mid1] = 'left';
  return out;
}

// Table 6: the probability of a tolerant response to each item, and the class sizes.
const TABLE6: Record<Label, { probs: number[]; size: number }> = {
  tolerant: { probs: [0.98, 0.95, 0.92, 0.9, 0.96], size: 0.23 },
  right: { probs: [0.41, 0.59, 0.34, 0.02, 0.72], size: 0.11 },
  left: { probs: [0.61, 0.27, 0.38, 0.81, 0.56], size: 0.1 },
  intolerant: { probs: [0.03, 0.02, 0.05, 0.08, 0.13], size: 0.56 },
};

// Table 7, the 3-step columns: high school, college, cohort; estimate and SE, against "Tolerant".
type Coefs = { est: number[]; se: number[] };
const TABLE7: Record<LcaAuxMethod, Record<Exclude<Label, 'tolerant'>, Coefs>> = {
  bch: {
    right: { est: [-0.04, -1.31, -0.01], se: [0.31, 0.31, 0.14] },
    left: { est: [-0.53, -1.8, 0.44], se: [0.31, 0.32, 0.14] },
    intolerant: { est: [-0.76, -2.25, 0.96], se: [0.19, 0.18, 0.08] },
  },
  ml: {
    right: { est: [-0.08, -1.29, -0.04], se: [0.3, 0.29, 0.15] },
    left: { est: [-0.41, -1.75, 0.42], se: [0.31, 0.31, 0.14] },
    intolerant: { est: [-0.72, -2.22, 0.96], se: [0.19, 0.17, 0.08] },
  },
};

const TERMS = ['highschool', 'college', 'cohort'];

function coefs(r: LcaResult, label: Label): Coefs {
  const cv = r.aux!.covariates!;
  const at = TERMS.map((t) => cv.terms.indexOf(t));
  const c = cv.coefs.find((x) => labels(r)[x.class - 1] === label)!;
  return { est: at.map((i) => c.est[i]), se: at.map((i) => c.se[i]) };
}

describe.skipIf(!existsSync(FILE))(
  'Bakk & Kuha (2018), Tables 6-7: three-step covariates of tolerance classes (GSS 1976-77)',
  () => {
    beforeEach(() => cite(CITATION));

    // Printed to two decimals: estimates within rounding (.005) and a little for Latent GOLD's convergence; SEs,
    // whose last digit moves with the estimates' third, within .01.
    const EST = 0.007;
    const SE = 0.01;

    for (const method of ['bch', 'ml'] as const) {
      it(`with Latent GOLD's priors, the ${method.toUpperCase()} three-step logit reproduces Table 7 (and Table 6)`, async () => {
        const r = await run(method, true);
        expect(r.prior).toBe('latentgold');
        expect(r.warnings).toEqual([]);
        expect(r.n).toBe(2689);
        const lab = labels(r);
        expect(lab[1], 'the reference (second-largest) class').toBe('tolerant');
        expect(r.aux!.covariates!.n).toBe(2668);
        for (const [c, label] of lab.entries()) {
          near(`Table 6, ${label}: class size`, r.models[0].shares[c], TABLE6[label].size, 0.006);
          ITEMS.forEach((item, i) => {
            const p = r.models[0].probs[i];
            const got = p.byClass[c][p.categories.indexOf('1')];
            if (label === 'intolerant' && item === 'communists') {
              // printed .02; the card .042 (see above)
              near(
                'Table 6, intolerant: P(tolerant of communists), not reproduced',
                got,
                0.042,
                0.002,
              );
              return;
            }
            near(`Table 6, ${label}: P(tolerant of ${item})`, got, TABLE6[label].probs[i], 0.006);
          });
        }
        for (const label of ['right', 'left', 'intolerant'] as const) {
          const got = coefs(r, label);
          TERMS.forEach((t, i) => {
            near(`${method} ${label} ${t}`, got.est[i], TABLE7[method][label].est[i], EST);
            near(`${method} ${label} ${t} SE`, got.se[i], TABLE7[method][label].se[i], SE);
          });
        }
        // the overall Wald test of cohort (3 df): p < .001
        const wald = r.aux!.covariates!.wald[r.aux!.covariates!.terms.indexOf('cohort')];
        expect(wald.df).toBe(3);
        expect(wald.p).toBeLessThan(0.001);
      }, 900_000);
    }

    it('with plain maximum likelihood, the "Intolerant of Left" cohort slope is far from Table 7 (the prior matters)', async () => {
      const r = await run('ml', false);
      expect(r.prior).toBeUndefined();
      const left = coefs(r, 'left');
      expect(Math.abs(left.est[2] - 0.42)).toBeGreaterThan(0.1);
      // (the classes with clearer profiles agree with Table 7 either way)
      near('plain ML intolerant cohort', coefs(r, 'intolerant').est[2], 0.96, 0.05);
    }, 900_000);
  },
);
