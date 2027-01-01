// Matching in webR against native MatchIt / cobalt / marginaleffects
// (scripts/validation/match.R): MatchIt's vignette on lalonde, 1:1 nearest-
// neighbour propensity score matching, full matching (ATT and ATE), subclassification
// (also with the doubly robust effect) and exact matching; outcomes partly missing.
// Native MatchIt 4.8.2. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { categoriesOf } from '../io';
import { rCall } from './bridge';
import { matchR, matchScriptR, type MatchInput } from './match';
import { callJson, withR } from './runtime';
import commonR from './R/common.R?raw';
import { cite, near } from '../validation/record';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'match', 'reference.json'), 'utf8'),
);
const base: MatchInput = {
  treatment: 'treat',
  covariates: ['age', 'educ', 'race', 'married', 'nodegree', 're74', 're75'],
  outcome: 're78',
  method: 'nearest',
  distance: 'glm',
  estimand: 'ATT',
  ratio: 1,
  caliper: null,
  replace: false,
  seed: 1,
  confidence: 0.95,
};

describe('MatchIt on lalonde', () => {
  const load = async () => {
    const raw = await rCall<{
      names: string[];
      cols: (number | null)[][];
      levels?: Record<string, string[]>;
    }>('ps_dataset', { package: 'MatchIt', name: 'lalonde', na: [] }, 'MatchIt');
    return {
      names: raw.names,
      cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
      ...categoriesOf(raw.levels),
    };
  };
  // (pair and full matching: standard errors clustered by matched set; exact matching and subclassification: HC3,
  // as MatchIt's vignette advises for strata, which are too few to be clusters)
  it.each([
    ['nearest', 'ATT', 'difference', 'nearest', 'cluster'],
    ['full', 'ATT', 'difference', 'full', 'cluster'],
    ['full', 'ATE', 'difference', 'fullATE', 'cluster'],
    ['subclass', 'ATT', 'difference', 'subclass', 'HC3'],
    ['subclass', 'ATT', 'dr', 'subclassDr', 'HC3'],
    ['exact', 'ATT', 'difference', 'exact', 'HC3'],
  ] as const)(
    '%s matching (%s, %s): sample sizes, balance and the effect equal native R',
    async (method, estimand, matchEffect, key, errors) => {
      const data = await load();
      expect(data.categories?.race).toEqual(['black', 'hispan', 'white']);
      const r = await matchR(data, { ...base, method, estimand, matchEffect });
      const n = ref[key];
      r.counts.forEach((x, i) => expect(x.treated).toBeCloseTo(n.nn[i], 8));
      for (const [k, v] of Object.entries(n.diffAfter as Record<string, number>)) {
        const name = k === 'distance' ? 'Propensity score' : k;
        expect(r.balance.find((b) => b.variable === name)!.diffAfter, k).toBeCloseTo(v, 6);
      }
      expect(r.effect!.est).toBeCloseTo(n.effect.est, 4);
      // (marginaleffects differentiates numerically: agreement to about 7 significant digits)
      expect(r.effect!.se / n.effect.se).toBeCloseTo(1, 6);
      expect(r.standardErrors).toBe(errors);
    },
    900_000,
  );
  // Ho, Imai, King & Stuart (2011), JSS 42(8), section 3 (“How adjustment after exact matching has no effect”):
  // exact matching on educ, black and hispan (lalonde's race), the weighted difference in means of re78 807, the
  // intercept 5524; with the covariates in the model the effect stays 807.
  it('exact matching on educ and race: the effect 807 of Ho, Imai, King & Stuart (2011), with and without the covariates', async () => {
    cite({
      label:
        'Ho, D. E., Imai, K., King, G., & Stuart, E. A. (2011). MatchIt: Nonparametric preprocessing for parametric causal inference. Journal of Statistical Software, 42(8), section 3: exact matching on the lalonde data',
      url: 'https://dx.doi.org/10.18637/jss.v042.i08',
    });
    const data = await load();
    for (const matchEffect of ['difference', 'dr'] as const) {
      const r = await matchR(data, {
        ...base,
        covariates: ['educ', 'race'],
        method: 'exact',
        matchEffect,
      });
      near(`effect (${matchEffect})`, r.effect!.est, 807, 0.5);
    }
  }, 900_000);
  // The options beyond the method (scripts/validation/match.R): 2:1 within a caliper, with replacement (HC3: no unique
  // matched sets), Mahalanobis distance, a probit propensity model, and the doubly robust effect after pair matching.
  it.each([
    ['nearestRatioCaliper', { ratio: 2, caliper: 0.2 }, 'cluster'],
    ['nearestReplace', { replace: true }, 'HC3'],
    ['nearestMahalanobis', { distance: 'mahalanobis' }, 'cluster'],
    ['nearestProbit', { link: 'probit' }, 'cluster'],
    ['nearestDr', { matchEffect: 'dr' }, 'cluster'],
  ] as const)(
    'nearest matching with %s: sample sizes, balance and the effect equal native R',
    async (key, options, errors) => {
      const data = await load();
      const r = await matchR(data, { ...base, ...options } as MatchInput);
      const n = ref[key];
      // (Mahalanobis distances on lalonde's discrete covariates tie: 23 of the 185 treated have two nearest controls
      // at the same distance, and which one greedy matching takes turns on the last bit of the arithmetic, which
      // differs between webR's reference BLAS and desktop R's. The matched samples then differ by a few equally near
      // controls: the counts, the balance of the binary covariates and the effect stay the same, the balance of the
      // continuous ones moves by up to 0.003 and the standard error by 0.05%.)
      const tied = key === 'nearestMahalanobis';
      r.counts.forEach((x, i) => expect(x.treated, `${key} counts ${i}`).toBeCloseTo(n.nn[i], 8));
      for (const [k, v] of Object.entries(n.diffAfter as Record<string, number>)) {
        const name = k === 'distance' ? 'Propensity score' : k;
        expect(r.balance.find((b) => b.variable === name)!.diffAfter, `${key} ${k}`).toBeCloseTo(
          v,
          tied ? 2 : 6,
        );
      }
      expect(r.effect!.est, `${key} effect`).toBeCloseTo(n.effect.est, 4);
      expect(r.effect!.se / n.effect.se, `${key} SE`).toBeCloseTo(1, tied ? 2 : 6);
      expect(r.standardErrors).toBe(errors);
    },
    900_000,
  );

  // Optimal pair matching, coarsened exact matching and the ATC: against MatchIt run directly in the same R session.
  it.each([
    ['optimal', 'ATT', 'method = "optimal", distance = "glm", estimand = "ATT"', true],
    ['nearest', 'ATC', 'method = "nearest", distance = "glm", estimand = "ATC"', true],
    ['cem', 'ATT', 'method = "cem", estimand = "ATT"', false],
    ['cem', 'ATE', 'method = "cem", estimand = "ATE"', false],
    ['full', 'ATC', 'method = "full", distance = "glm", estimand = "ATC"', true],
  ] as const)(
    '%s matching (%s): sample sizes and the effect equal MatchIt run directly',
    async (method, estimand, args, paired) => {
      const data = await load();
      const r = await matchR(data, { ...base, method, estimand });
      const direct = (await withR(
        ['jsonlite', 'MatchIt', 'optmatch', 'sandwich', 'lmtest'],
        { common: commonR },
        (webR) =>
          callJson(
            webR,
            `
            suppressPackageStartupMessages({ library(MatchIt); library(sandwich); library(lmtest) })
            data("lalonde", package = "MatchIt")
            set.seed(1)
            m <- matchit(treat ~ age + educ + race + married + nodegree + re74 + re75, data = lalonde, ${args})
            md <- match.data(m)
            fit <- lm(re78 ~ treat, data = md, weights = weights)
            vc <- ${paired ? 'vcovCL(fit, cluster = ~subclass)' : 'vcovHC(fit, type = "HC3")'}
            ct <- coeftest(fit, vcov. = vc)
            nn <- summary(m)$nn
            ps_json(list(est = ct["treat", 1], se = ct["treat", 2], matched = I(unname(nn["Matched", ]))))
          `,
            null,
          ),
      )) as { est: number; se: number; matched: number[] };
      const matched = r.counts.find((x) => x.row === 'Matched')!;
      expect([matched.control, matched.treated]).toEqual(direct.matched);
      expect(r.effect!.est).toBeCloseTo(direct.est, 6);
      expect(r.effect!.se / direct.se).toBeCloseTo(1, 8);
      expect(r.standardErrors).toBe(paired ? 'cluster' : 'HC3');
    },
    900_000,
  );
  it('cases without an outcome are left out before matching, and n counts the cases in the outcome model', async () => {
    const data = await load();
    const y = data.names.indexOf('re78');
    // (every tenth case, the 5th, 15th, ..., without an outcome, as in the reference)
    const re78 = Float64Array.from(data.cols[y], (v, i) => (i % 10 === 4 ? NaN : v));
    const cols = data.cols.map((c, j) => (j === y ? re78 : c));
    const r = await matchR({ ...data, cols }, base);
    const n = ref.nearestMissingOutcome;
    r.counts.forEach((x, i) => expect(x.treated).toBeCloseTo(n.nn[i], 8));
    expect(r.effect!.n).toBe(n.n);
    expect(r.effect!.est).toBeCloseTo(n.effect.est, 4);
    expect(r.effect!.se / n.effect.se).toBeCloseTo(1, 6);
  }, 900_000);

  it('refuses a caliper with the Mahalanobis distance (the caliper is in SDs of the propensity score)', async () => {
    await expect(
      matchR(await load(), { ...base, distance: 'mahalanobis', caliper: 0.2 }),
    ).rejects.toThrow(/choose the propensity score \(glm\) distance/);
  }, 900_000);

  it('the script carries the matching call and the factor coding', async () => {
    const s = await matchScriptR(await load(), base);
    expect(s).toContain(
      'm <- matchit(treat ~ age + educ + race + married + nodegree + re74 + re75, data = data, method = "nearest", distance = "glm", estimand = "ATT")',
    );
    expect(s).toContain(
      'data$race <- factor(data$race, levels = seq_len(3), labels = c("black", "hispan", "white"))',
    );
  }, 900_000);
});
