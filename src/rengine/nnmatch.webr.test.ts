// Nearest-neighbour matching with replacement (Abadie & Imbens 2006, 2011), the matching card's "Abadie–Imbens"
// method, against the published output of Stata's teffects nnmatch and Imbens (2015).
//
// Stata 14 manual, [TE] teffects nnmatch, examples 1-4, on cattaneo3.dta (an excerpt of Cattaneo 2010; 4,642 births,
// the effect of maternal smoking on birthweight), ATE, one match, robust standard errors from two within-group
// matches (Stata's defaults): every estimate, standard error and the fewest and most matches a case got (ties).
// The manual prints no ATET; the ATT and ATC are checked against the Matching package (Sekhon; Match with Weight = 2,
// Var.calc = 2: -232.4632 (24.11890) and -242.1299 (30.95699)), which agrees with Stata on example 1. Matching
// itself does not reproduce example 3: it builds the Mahalanobis distance from the exactly matched covariates as
// well (-224.0721), so the card uses its own code.
//
// Imbens (2015), Table 15, the experimental Lalonde data (Dehejia-Wahba, 445 men), full sample, matching without
// further adjustment: ATE 2.21 (thousand dollars). His standard error .82 is the conditional one (without the
// variance of the treatment effects across cases, his section IV.E); the card's is Abadie and Imbens's for the
// population, .83. His bias-adjusted values (2.15, 2.11) match neither Abadie and Imbens (2011) (2.108, 2.091) nor
// his own text's regressions (2.162), so they are not checked.
//
// The data have no licence: they are read from .cache/stata-nnmatch (cattaneo3.csv from stata-press.com/data/r14;
// lalonde445.csv from the Matching package) and the tests are skipped without them.
// Run with npm run test:webr.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { DATA_CACHE } from '../examples/testData';
import { cite, near } from '../validation/record';
import { matchR, matchScriptR, type MatchInput } from './match';
import { helperLibrary } from './nativeR';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

const CATTANEO = join(DATA_CACHE, 'stata-nnmatch', 'cattaneo3.csv');
const LALONDE = join(DATA_CACHE, 'stata-nnmatch', 'lalonde445.csv');

const input = (over: Partial<MatchInput>): MatchInput => ({
  treatment: 'mbsmoke',
  covariates: [],
  outcome: 'bweight',
  method: 'nnmatch',
  distance: 'glm',
  estimand: 'ATE',
  ratio: 1,
  caliper: null,
  replace: true,
  seed: 1,
  confidence: 0.95,
  metric: 'mahalanobis',
  exact: [],
  biasAdjust: [],
  varianceMatches: 2,
  ...over,
});

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

describe.skipIf(!existsSync(CATTANEO))('Stata’s teffects nnmatch, examples 1–4 (cattaneo3)', () => {
  beforeEach(() =>
    cite({
      label:
        'StataCorp (2015). Stata Treatment-Effects Reference Manual, Release 14: teffects nnmatch, examples 1–4 (cattaneo3.dta, N = 4,642)',
      url: 'https://www.stata.com/manuals14/teteffectsnnmatch.pdf',
    }),
  );
  const data = () => parseCsv(readFileSync(CATTANEO, 'utf8')).dataset;
  const D4 = 0.00006;

  it('example 1: Mahalanobis on mage, prenatal1, mmarried, fbaby: ATE −240.3306 (28.43006), 1 to 139 matches', async () => {
    const r = await matchR(
      data(),
      input({ covariates: ['mage', 'prenatal1', 'mmarried', 'fbaby'] }),
    );
    near('ATE', r.effect!.est, -240.3306, D4);
    near('robust SE', r.effect!.se, 28.43006, 0.000006);
    expect(r.matches).toEqual({ requested: 1, min: 1, max: 139 });
    expect(r.standardErrors).toBe('abadieImbens');
    expect(r.counts[0]).toEqual({ row: 'All', control: 3778, treated: 864 });
    expect(r.balance.map((b) => b.variable)).toContain('mage');
  }, 900_000);

  it('example 2: exact on prenatal1, mmarried, fbaby, Euclidean on mage: the same ATE and SE', async () => {
    const r = await matchR(
      data(),
      input({
        covariates: ['mage', 'prenatal1', 'mmarried', 'fbaby'],
        exact: ['prenatal1', 'mmarried', 'fbaby'],
        metric: 'euclidean',
      }),
    );
    near('ATE', r.effect!.est, -240.3306, D4);
    near('robust SE', r.effect!.se, 28.43006, 0.000006);
  }, 900_000);

  it('example 3: Mahalanobis on mage and fage within the exact cells, bias-adjusted on both: −223.8389 (26.19973), at most 25 matches', async () => {
    const r = await matchR(
      data(),
      input({
        covariates: ['mage', 'fage', 'prenatal1', 'mmarried', 'fbaby'],
        exact: ['prenatal1', 'mmarried', 'fbaby'],
        biasAdjust: ['mage', 'fage'],
      }),
    );
    near('ATE', r.effect!.est, -223.8389, D4);
    near('robust SE', r.effect!.se, 26.19973, 0.000006);
    expect(r.matches).toEqual({ requested: 1, min: 1, max: 25 });
    expect(r.biasAdjusted).toBe(true);
  }, 900_000);

  it('example 4: exact matching only (mmarried, magecat): −241.5264 (24.39661), 11 to 1,310 matches', async () => {
    const r = await matchR(
      data(),
      input({ covariates: ['mmarried', 'magecat'], exact: ['mmarried', 'magecat'] }),
    );
    near('ATE', r.effect!.est, -241.5264, D4);
    near('robust SE', r.effect!.se, 24.39661, 0.000006);
    expect(r.matches).toEqual({ requested: 1, min: 11, max: 1310 });
  }, 900_000);

  it('ATT and ATC as the Matching package computes them (the manual prints none)', async () => {
    const covariates = ['mage', 'prenatal1', 'mmarried', 'fbaby'];
    const att = await matchR(data(), input({ covariates, estimand: 'ATT' }));
    near('ATT', att.effect!.est, -232.4632, D4);
    near('ATT SE', att.effect!.se, 24.1189, 0.00006);
    const atc = await matchR(data(), input({ covariates, estimand: 'ATC' }));
    near('ATC', atc.effect!.est, -242.1299, D4);
    near('ATC SE', atc.effect!.se, 30.95699, 0.000006);
  }, 900_000);

  it('the exported script (the matching function written out) gives example 3 in desktop R', async () => {
    const script = await matchScriptR(
      data(),
      input({
        covariates: ['mage', 'fage', 'prenatal1', 'mmarried', 'fbaby'],
        exact: ['prenatal1', 'mmarried', 'fbaby'],
        biasAdjust: ['mage', 'fage'],
      }),
    );
    expect(script).toContain('nn_match <- function(');
    const dir = mkdtempSync(join(tmpdir(), 'ps-nnmatch-'));
    try {
      writeFileSync(
        join(dir, 'script.R'),
        `${script}\nwriteLines(jsonlite::toJSON(list(est = nn$est, se = nn$se), auto_unbox = TRUE, digits = NA), "out.json")`,
      );
      const libs = [helperLibrary(), process.env.R_LIBS].filter(Boolean).join(':');
      execFileSync('Rscript', ['script.R'], {
        cwd: dir,
        env: { ...process.env, R_LIBS: libs },
        stdio: 'pipe',
      });
      const out = JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8'));
      near('ATE (script)', out.est, -223.8389, D4);
      near('robust SE (script)', out.se, 26.19973, 0.000006);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 900_000);

  it('refuses a model without the outcome and a case with no match in its exact cell', async () => {
    await expect(matchR(data(), input({ covariates: ['mage'], outcome: '' }))).rejects.toThrow(
      /choose the outcome/,
    );
    await expect(
      matchR(data(), input({ covariates: ['mage', 'fage'], exact: ['mage', 'fage'] })),
    ).rejects.toThrow(/no case of the other group/);
  }, 900_000);
});

describe.skipIf(!existsSync(LALONDE))(
  'Imbens (2015), Table 15: the experimental Lalonde data',
  () => {
    beforeEach(() =>
      cite({
        label:
          'Imbens, G. W. (2015). Matching methods in practice: Three examples. Journal of Human Resources, 50(2), 373–419: Table 15 (experimental Lalonde data, Dehejia–Wahba sample, N = 445)',
        url: 'https://dx.doi.org/10.3368/jhr.50.2.373',
      }),
    );

    it('full sample, matching on all ten covariates: ATE 2.21 (SE .82 conditional; the card’s .83)', async () => {
      const ds = parseCsv(readFileSync(LALONDE, 'utf8')).dataset;
      const re78 = ds.cols[ds.names.indexOf('re78')];
      const data = {
        ...ds,
        names: [...ds.names, 're78k'],
        cols: [...ds.cols, Float64Array.from(re78, (v) => v / 1000)],
      };
      const r = await matchR(
        data,
        input({
          treatment: 'treat',
          outcome: 're78k',
          covariates: [
            'black',
            'hisp',
            'age',
            'married',
            'nodegr',
            'educ',
            're74',
            'u74',
            're75',
            'u75',
          ],
        }),
      );
      near('ATE (thousand dollars)', r.effect!.est, 2.21, 0.006);
      // (Imbens's conditional standard error .82 leaves out one term of Abadie and Imbens's: see the header)
      near('robust SE', r.effect!.se, 0.83, 0.006);
    }, 900_000);
  },
);
