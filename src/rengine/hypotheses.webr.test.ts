// Informative hypotheses (R/hypotheses.R) against restriktor, semTools and bain called directly in desktop R
// (scripts/validation/hypotheses.R → src/engine/__fixtures__/hypotheses.json): semTools' ?goricaSEM example on the
// app's diagram, several hypotheses with a linear combination against the unconstrained hypothesis, bain on
// unstandardised paths with fraction 2, the exported script, and hypotheses that are not the app's grammar refused in R.
// The penalties and Bayes factors are simulated with the seed; lavaan's estimates differ by ~1e-6 relative between
// webR and desktop R (WebAssembly floating point), hence 1e-5 on what derives from them. Run with WEBR_TESTS=1.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { makeCovariancesExplicit, toSpec } from '../model/project';
import { parseLavaanSyntax } from '../model/syntax';
import { rCall, rMessage } from './bridge';
import { withR } from './runtime';
import type { CbCall } from './cbExtras';
import { cbRequest } from './lavaan';
import {
  hypMeansR,
  hypMeansScriptR,
  hypothesesR,
  hypothesesScriptR,
  meanNames,
  type HypMeansInput,
  type HypRequest,
  type HypResult,
} from './hypotheses';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';
import { cite, near } from '../validation/record';
import { DATA_CACHE } from '../examples/testData';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const REF = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'hypotheses.json'), 'utf8'),
);
type G = {
  models: string[];
  loglik: number[];
  penalty: number[];
  gorica: number[];
  weights: number[];
  ratio: number[][];
};
type B = {
  rows: string[];
  fit: (number | string)[];
  com: (number | string)[];
  bfu: (number | string)[];
  bfc: (number | string)[];
  pmpa: (number | string)[];
  pmpb: (number | string)[];
  pmpc: (number | string)[];
  matrix: number[][];
};
/** Recorded (validation/record.ts), relative to the size of the value. */
const rel = (what: string, got: number | null, want: number, tol: number) =>
  near(what, got ?? NaN, want, tol * Math.max(1, Math.abs(want)));

function sameGorica(g: HypResult['gorica'], ref: G) {
  expect(g).not.toBeNull();
  expect(g!.models).toEqual(ref.models);
  ref.models.forEach((m, i) => {
    rel(`${m} log-likelihood`, g!.loglik[i], ref.loglik[i], 1e-5);
    rel(`${m} penalty`, g!.penalty[i], ref.penalty[i], 1e-5);
    rel(`${m} GORICA`, g!.gorica[i], ref.gorica[i], 1e-5);
    rel(`${m} weight`, g!.weights[i], ref.weights[i], 1e-5);
  });
}
function sameBain(b: HypResult['bain'], ref: B) {
  expect(b).not.toBeNull();
  expect(b!.rows).toEqual(ref.rows);
  for (const k of ['fit', 'com', 'bfu', 'bfc', 'pmpa', 'pmpb', 'pmpc'] as const)
    ref[k].forEach((v, i) => {
      if (typeof v === 'number') rel(`${ref.rows[i]} ${k}`, b![k][i], v, 1e-5);
      else expect(b![k][i], `${ref.rows[i]} ${k}`).toBeNull();
    });
  ref.matrix.forEach((row, i) =>
    row.forEach((v, j) => rel(`BF ${ref.rows[i]} vs ${ref.rows[j]}`, b!.matrix[i][j], v, 1e-5)),
  );
}

async function load(pkg: 'lavaan' | 'bain', name: string): Promise<Dataset> {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: pkg, name, na: [] },
    pkg,
  );
  return {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
}
const call = (data: Dataset, syntax: string): CbCall => ({
  data,
  spec: toSpec(makeCovariancesExplicit(parseLavaanSyntax(syntax).model)),
  missing: 'casewise',
  estimator: 'ML',
  interaction: 'product',
});
const GS = [
  'ind60 =~ x1 + x2 + x3',
  'dem60 =~ y1 + a1*y2 + b1*y3 + c1*y4',
  'dem65 =~ y5 + a2*y6 + b2*y7 + c2*y8',
  'dem60 ~ ind60',
  'dem65 ~ ind60 + dem60',
  'y1 ~~ y5',
  'y2 ~~ y4',
  'y2 ~~ y6',
  'y3 ~~ y7',
  'y4 ~~ y8',
  'y6 ~~ y8',
].join('\n');
const SESAME = [
  'A =~ Ab + Al + Af + An + Ar + Ac',
  'B =~ Bb + Bl + Bf + Bn + Br + Bc',
  'A ~ b_B*B + b_age*age + b_peabody*peabody',
].join('\n');
const req = (o: Partial<HypRequest>): HypRequest => ({
  text: '',
  method: 'gorica',
  comparison: 'complement',
  standardized: false,
  fraction: 1,
  seed: 100,
  ...o,
});

describe('informative hypotheses (restriktor, bain)', () => {
  it('GORICA: semTools’ ?goricaSEM example (a1 > a2, b1 > b2, c1 > c2 against the complement)', async () => {
    const c = call(await load('lavaan', 'PoliticalDemocracy'), GS);
    const r = await hypothesesR(c, req({ text: 'a1 > a2 & b1 > b2 & c1 > c2' }));
    sameGorica(r.gorica, REF.goricaSEM);
    expect(r.bain).toBeNull();
    expect(r.estimates.map((e) => e.label).sort()).toEqual(['a1', 'a2', 'b1', 'b2', 'c1', 'c2']);
    expect(r.estimates.find((e) => e.label === 'a1')!.what).toBe('dem60 → y2');
    expect(r.engine.package).toBe('restriktor');
  }, 600_000);

  it('GORICA: several hypotheses, one a linear combination, against the unconstrained hypothesis', async () => {
    const c = call(await load('lavaan', 'PoliticalDemocracy'), GS);
    const r = await hypothesesR(
      c,
      req({
        text: 'a1 > a2; b1 > b2; c1 > c2\na1 = a2 & b1 = b2\n2*a1 - a2 > 1.5',
        comparison: 'unconstrained',
      }),
    );
    sameGorica(r.gorica, REF.several);
    REF.several.ratio.forEach((row: number[], i: number) =>
      row.forEach((v, j) => rel(`ratio ${i} ${j}`, r.gorica!.ratio[i][j], v, 1e-5)),
    );
  }, 600_000);

  it('bain: unstandardised paths, fraction 2; both methods in one run', async () => {
    const c = call(await load('bain', 'sesamesim'), SESAME);
    const r = await hypothesesR(
      c,
      req({
        text: 'b_B > b_peabody > b_age\nb_B > 0 & b_peabody = 0',
        method: 'both',
        comparison: 'unconstrained',
        fraction: 2,
      }),
    );
    sameBain(r.bain, REF.bainUnstd);
    expect(r.gorica!.models).toEqual(['H1', 'H2', 'unconstrained']);
    expect(r.bain!.fraction).toBe(2);
  }, 600_000);

  it('exports the script it runs, and refuses hypotheses outside the grammar in R', async () => {
    const c = call(await load('bain', 'sesamesim'), SESAME);
    const script = await hypothesesScriptR(
      c,
      req({
        text: 'b_B > b_peabody = 0',
        method: 'both',
        comparison: 'unconstrained',
        standardized: true,
      }),
    );
    expect(script).toContain(
      'goric(fit, hypotheses = hypotheses, comparison = "unconstrained", type = "gorica", standardized = TRUE)',
    );
    expect(script).toContain(
      'bain(fit, "b_B > b_peabody & b_peabody = 0", fraction = 1, standardize = TRUE)',
    );
    expect(script).toContain('set.seed(100)');
    const base = cbRequest(c.data, c.spec, c.missing, c.estimator, c.interaction);
    for (const bad of [
      'b_B > 0"); system("id',
      'b_B > exp(1)',
      'b_B > 0 > 1',
      'b_B >= 0',
      'abs(b_B, 1) > 0',
    ]) {
      const e = await rCall(
        'ps_cb_hypotheses',
        {
          ...base,
          hyp: {
            hypotheses: [{ constraints: [bad] }],
            method: 'gorica',
            comparison: 'complement',
            standardized: false,
            fraction: 1,
            seed: 1,
          },
        },
        'restriktor',
      ).catch((x) => x);
      expect(rMessage(e), bad).toMatch(/Invalid hypothesis in the request/);
    }
    // a label that is not a free parameter of the model: R says which
    const e = await hypothesesR(c, req({ text: 'b_B > zz' })).catch((x) => x);
    expect(rMessage(e)).toMatch(/Not free labelled parameters of the model: zz/);
  }, 600_000);
});

// Hoijtink, Mulder, van Lissa & Gu (2019), Psychological Methods 24(5), "A tutorial on testing hypotheses using the
// Bayes factor": the Monin data, recreated (as the tutorial's BFtutorial.R recreates them) from the descriptives of
// Table 1, group 1 n = 19, mean 1.88, SD 1.38; group 2 19, 2.54, 1.95; group 3 29, .02, 2.38. bain's Bayes factors
// for group means depend on the data only through the means, the pooled residual variance and the group sizes.
describe('Hoijtink et al. (2019): the Monin data', () => {
  /** n values with exactly the mean m and the SD s (normal quantiles, standardised). */
  const group = (n: number, m: number, s: number) => {
    const q = Array.from({ length: n }, (_, i) => {
      // qnorm(ppoints(n)) by the inverse error function's series is not needed: any fixed set standardised works
      const p = (i + 1 - 0.5) / n;
      return Math.log(p / (1 - p));
    });
    const mean = q.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(q.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
    return q.map((x) => m + (s * (x - mean)) / sd);
  };
  const monin = (extra: number[] = []): Dataset => {
    const y = [
      ...group(19, 1.88, 1.38),
      ...group(19, 2.54, 1.95),
      ...group(29, 0.02, 2.38),
      ...extra,
    ];
    const g = [...Array(19).fill(1), ...Array(19).fill(2), ...Array(29 + extra.length).fill(3)];
    return { names: ['attract', 'group'], cols: [Float64Array.from(y), Float64Array.from(g)] };
  };
  const run = (text: string, more: Partial<HypMeansInput> = {}, d = monin()) =>
    hypMeansR(d, {
      outcome: 'attract',
      factors: ['group'],
      text,
      method: 'bain',
      comparison: 'unconstrained',
      standardized: false,
      fraction: 1,
      seed: 100,
      ...more,
    });
  const row = (r: HypResult, h: string) => r.bain!.rows.indexOf(h);
  const at = (what: string, got: number | null, want: number, tol = 5e-4) =>
    near(what, got ?? NaN, want, tol);

  it('names the means as the tutorial does', () => {
    expect(meanNames(monin(), ['group'])).toEqual(['group1', 'group2', 'group3']);
  });

  it('Table 2: H0 against Hu, BF0u = .001', async () => {
    cite({
      label:
        'Hoijtink, H., Mulder, J., van Lissa, C., & Gu, X. (2019). A tutorial on testing hypotheses using the Bayes factor. Psychological Methods 24(5), 539–556, Tables 2–6',
      url: 'https://doi.org/10.1037/met0000201',
    });
    const r = await run('group1 = group2 = group3');
    expect(r.estimates.map((e) => e.label)).toEqual(['group1', 'group2', 'group3']);
    at('mean 1', r.estimates[0].est, 1.88, 1e-9);
    const b = r.bain!;
    at('complexity', b.com[0], 0.015);
    at('BF0u', b.bfu[0], 0.001);
    at('PMPb H0', b.pmpb[0], 0.001);
    at('PMPb Hu', b.pmpb[row(r, 'Hu')], 0.999);
  }, 600_000);

  it('Table 3: the pairwise equalities, Hu1 best (BF 3.216, PMPb .754)', async () => {
    cite({
      label:
        'Hoijtink, H., Mulder, J., van Lissa, C., & Gu, X. (2019). A tutorial on testing hypotheses using the Bayes factor. Psychological Methods 24(5), 539–556, Tables 2–6',
      url: 'https://doi.org/10.1037/met0000201',
    });
    const r = await run(
      'group1 = group2 = group3\ngroup1 = group2\ngroup1 = group3\ngroup2 = group3',
    );
    const b = r.bain!;
    const want = [
      [0.0, 0.015, 0.001, 0.0, 0.0],
      [0.367, 0.114, 3.216, 0.985, 0.754],
      [0.005, 0.114, 0.045, 0.014, 0.011],
      [0.0, 0.114, 0.001, 0.0, 0.0],
    ];
    want.forEach(([fit, com, bf, pmpa, pmpb], i) => {
      at(`H${i} fit`, b.fit[i], fit);
      at(`H${i} complexity`, b.com[i], com);
      at(`H${i} BF`, b.bfu[i], bf);
      at(`H${i} PMPa`, b.pmpa[i], pmpa);
      at(`H${i} PMPb`, b.pmpb[i], pmpb);
    });
    at('PMPb Hu', b.pmpb[row(r, 'Hu')], 0.235);
  }, 600_000);

  it('Table 4: two outliers (9 and 10) in group 3, BF0u = .921', async () => {
    cite({
      label:
        'Hoijtink, H., Mulder, J., van Lissa, C., & Gu, X. (2019). A tutorial on testing hypotheses using the Bayes factor. Psychological Methods 24(5), 539–556, Tables 2–6',
      url: 'https://doi.org/10.1037/met0000201',
    });
    const r = await run('group1 = group2 = group3', {}, monin([9, 10]));
    at('fit', r.bain!.fit[0], 0.009);
    at('complexity', r.bain!.com[0], 0.009);
    at('BF0u', r.bain!.bfu[0], 0.921);
    at('PMPb H0', r.bain!.pmpb[0], 0.479);
  }, 600_000);

  it('Table 5: informative hypotheses, H3 best (BF 6.433, PMPb .769); the inequality parts sampled', async () => {
    cite({
      label:
        'Hoijtink, H., Mulder, J., van Lissa, C., & Gu, X. (2019). A tutorial on testing hypotheses using the Bayes factor. Psychological Methods 24(5), 539–556, Tables 2–6',
      url: 'https://doi.org/10.1037/met0000201',
    });
    const r = await run(
      'group1 > group2 > group3\ngroup1 > group2 = group3\ngroup1 = group2 > group3',
    );
    const b = r.bain!;
    // equalities with one inequality: bain computes them exactly
    at('H2 BF', b.bfc[1], 0.00147, 5e-5);
    at('H3 BF', b.bfc[2], 6.433);
    at('BF32', b.matrix[2][1], 4378.362, 5e-3);
    // H1 has inequalities only: its fit and complexity are proportions of draws (bain's default 1e5 draws from the
    // seed); the tutorial prints fit .156, complexity .168, BF1c .921. Seeds 1, 42 and 100 give .154 to .159 and
    // BF1c .884 to .941, so the check allows that spread.
    at('H1 fit (sampled)', b.fit[0], 0.156, 0.006);
    at('H1 BF vs complement (sampled)', b.bfc[0], 0.921, 0.06);
    at('PMPb H3', b.pmpb[2], 0.769, 0.01);
    at('PMPb Hu', b.pmpb[row(r, 'Hu')], 0.12, 0.005);
  }, 600_000);

  // The guard against bain's silent choice of method: bain reads the lm it gets, and takes its ANOVA route (each
  // group's own fraction) only for lm(y ~ factor - 1); a fit on hand-made indicator columns goes its regression route
  // and gives other Bayes factors without a warning. The card must give exactly what the packages' own documented
  // calls give on the factor model.
  it('equals bain and goric on the packages’ own call, lm(attract ~ group - 1)', async () => {
    const d = monin();
    const text = 'group1 = group2 > group3\ngroup1 > group2 = group3';
    const b = await run(text, { comparison: 'unconstrained' });
    const g = await run(text, { method: 'gorica', comparison: 'unconstrained' });
    const y = Array.from(d.cols[0])
      .map((v) => v.toPrecision(17))
      .join(',');
    const grp = Array.from(d.cols[1]).join(',');
    const ref = JSON.parse(
      await withR(['jsonlite', 'bain', 'restriktor'], {}, async (webR) =>
        webR.evalRString(
          `suppressPackageStartupMessages({library(bain); library(restriktor)})
           dat <- data.frame(attract = c(${y}), group = factor(c(${grp})))
           fit <- lm(attract ~ group - 1, data = dat)
           set.seed(100)
           bf <- bain(fit, "group1 = group2 > group3; group1 > group2 = group3", fraction = 1)
           go <- goric(fit, hypotheses = list(H1 = "group1 = group2 > group3", H2 = "group1 > group2 = group3"),
                       comparison = "unconstrained", type = "goric")
           as.character(jsonlite::toJSON(list(which = attr(bf, "which_model"), fit = bf$fit$Fit[1:2],
             com = bf$fit$Com[1:2], bfu = bf$fit$BF.u[1:2], goric = go$result$goric, weights = go$result$goric.weights),
             digits = NA))`,
        ),
      ),
    ) as {
      which: string[];
      fit: number[];
      com: number[];
      bfu: number[];
      goric: number[];
      weights: number[];
    };
    expect(ref.which[0]).toBe('ANOVA');
    for (let i = 0; i < 2; i++) {
      near(`H${i + 1} fit`, b.bain!.fit[i]!, ref.fit[i], 1e-10);
      near(`H${i + 1} complexity`, b.bain!.com[i]!, ref.com[i], 1e-10);
      near(`H${i + 1} BF.u`, b.bain!.bfu[i]!, ref.bfu[i], 1e-8);
    }
    ref.goric.forEach((v, i) => near(`GORIC ${i}`, g.gorica!.gorica[i], v, 1e-8));
    ref.weights.forEach((v, i) => near(`GORIC weight ${i}`, g.gorica!.weights[i], v, 1e-8));
  }, 600_000);

  it('Table 6: for inequalities only, the fraction does not change the Bayes factor', async () => {
    cite({
      label:
        'Hoijtink, H., Mulder, J., van Lissa, C., & Gu, X. (2019). A tutorial on testing hypotheses using the Bayes factor. Psychological Methods 24(5), 539–556, Tables 2–6',
      url: 'https://doi.org/10.1037/met0000201',
    });
    const bfs = await Promise.all(
      [1, 2, 3].map(
        async (fraction) => (await run('group1 > group2 > group3', { fraction })).bain!.bfc[0],
      ),
    );
    expect(bfs[1]).toBeCloseTo(bfs[0]!, 12);
    expect(bfs[2]).toBeCloseTo(bfs[0]!, 12);
  }, 600_000);

  it('the GORIC on the same means: weights that sum to 1, the order hypothesis against its complement', async () => {
    const r = await run('group1 = group2 > group3', { method: 'gorica', comparison: 'complement' });
    const g = r.gorica!;
    expect(g.type).toBe('goric');
    expect(g.models).toHaveLength(2);
    near('weights sum', g.weights[0] + g.weights[1], 1, 1e-9);
    expect(g.weights[0]).toBeGreaterThan(0.5);
  }, 600_000);

  it('two factors: the cells, named after both; an empty cell is refused', async () => {
    const d: Dataset = {
      names: ['y', 'a', 'b'],
      cols: [
        Float64Array.from([1, 2, 3, 4, 5, 6, 7, 8, 2, 3, 9, 10]),
        Float64Array.from([1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2]),
        Float64Array.from([1, 1, 1, 2, 2, 2, 1, 1, 1, 2, 2, 2]),
      ],
      categories: { a: ['low', 'high'], b: ['ctl', 'exp'] },
    };
    expect(meanNames(d, ['a', 'b'])).toEqual([
      'alow_bctl',
      'alow_bexp',
      'ahigh_bctl',
      'ahigh_bexp',
    ]);
    const r = await hypMeansR(d, {
      outcome: 'y',
      factors: ['a', 'b'],
      text: 'ahigh_bexp > alow_bexp',
      method: 'bain',
      comparison: 'complement',
      standardized: false,
      fraction: 1,
      seed: 1,
    });
    expect(r.estimates.map((e) => e.label)).toEqual([
      'alow_bctl',
      'alow_bexp',
      'ahigh_bctl',
      'ahigh_bexp',
    ]);
    near('cell mean', r.estimates[3].est!, 22 / 3, 1e-12); // a high, b exp: rows 10-12, values 3, 9, 10
    const empty: Dataset = {
      ...d,
      cols: [d.cols[0], d.cols[1], Float64Array.from([1, 1, 1, 2, 2, 2, 1, 1, 1, 1, 1, 1])],
    };
    const e = await hypMeansR(empty, {
      outcome: 'y',
      factors: ['a', 'b'],
      text: 'alow_bctl > alow_bexp',
      method: 'bain',
      comparison: 'complement',
      standardized: false,
      fraction: 1,
      seed: 1,
    }).catch((x) => x);
    expect(rMessage(e)).toMatch(/no cases/);
  }, 600_000);

  it('level names and column names never become R code', async () => {
    const PAYLOAD = 'a"); PWNED_CANARY(); ("';
    const d: Dataset = {
      names: ['y', PAYLOAD],
      cols: [Float64Array.from([1, 2, 3, 4, 5, 6]), Float64Array.from([1, 1, 1, 2, 2, 2])],
      categories: { [PAYLOAD]: [PAYLOAD, 'b'] },
    };
    const names = meanNames(d, [PAYLOAD]);
    for (const n of names) expect(n).toMatch(/^[A-Za-z][A-Za-z0-9_]*$/);
    const s = await hypMeansScriptR(d, {
      outcome: 'y',
      factors: [PAYLOAD],
      text: `${names[0]} > ${names[1]}`,
      method: 'both',
      comparison: 'complement',
      standardized: false,
      fraction: 1,
      seed: 1,
    });
    expect(s).not.toMatch(/^[^#"]*PWNED_CANARY\(\)/m);
    const r = await hypMeansR(d, {
      outcome: 'y',
      factors: [PAYLOAD],
      text: `${names[0]} < ${names[1]}`,
      method: 'bain',
      comparison: 'complement',
      standardized: false,
      fraction: 1,
      seed: 1,
    });
    expect(r.estimates).toHaveLength(2);
  }, 600_000);
});

// Altinisik, Van Lissa, Hoijtink, Oldehinkel & Kuiper (2021), Psychological Methods, Example 3: the real Sesame Street data of
// Stevens (1999, p. 596), N = 240 (bain's sesamesim is a simulated copy and gives other numbers). The data come on
// the disc of Stevens's book (SESAME.SAV; not kept in this repository): write them as CSV to
// .cache/stevens/sesame.csv to run the check. Prewatch and postwatch knowledge, each on six tests, regressed on age
// and the Peabody score; the hypotheses compare the standardised effects (Table 11: .29, .59, .18, .51; factor
// loadings .79 … .86), H1: peabody > age for both, H2: the reverse, against the unconstrained hypothesis.
const SESAME_FILE = join(DATA_CACHE, 'stevens', 'sesame.csv');
const SESAME_REAL = [
  'pre =~ prebody + prelet + preform + prenumb + prerelat + preclasf',
  'post =~ postbody + postlet + postform + postnumb + postrel + postclas',
  'pre ~ t1*age + t2*peabody',
  'post ~ t3*age + t4*peabody',
  // lavaan's sem() frees the two factors' residual covariance by default (the paper fitted it so); drawn here
  'pre ~~ post',
].join('\n');

function sesameData(): Dataset {
  const lines = readFileSync(SESAME_FILE, 'utf8').trim().split(/\r?\n/);
  const names = lines[0].split(',').map((h) => h.replace(/"/g, ''));
  const rows = lines.slice(1).map((l) => l.split(',').map(Number));
  return { names, cols: names.map((_, j) => Float64Array.from(rows.map((r) => r[j]))) };
}

describe('GORICA on the real Sesame Street data', () => {
  it.skipIf(!existsSync(SESAME_FILE))(
    'Altinisik et al. (2021), Tables 11–13: standardised effects, order-restricted fits and GORICA weights .693 / .000 / .307',
    async () => {
      cite({
        label:
          'Altinisik, Y., Van Lissa, C. J., Hoijtink, H., Oldehinkel, A. J., & Kuiper, R. M. (2021). Evaluation of inequality constrained hypotheses using a generalization of the AIC. Psychological Methods, Example 3, Tables 11–13 (the Sesame Street data of Stevens, 1999)',
        url: 'https://dx.doi.org/10.1037/met0000406',
      });
      const c = call(sesameData(), SESAME_REAL);
      const r = await hypothesesR(
        c,
        req({
          text: 't2 > t1; t4 > t3\nt1 > t2; t3 > t4',
          comparison: 'unconstrained',
          standardized: true,
        }),
      );
      // Table 11: the standardised structural estimates
      const want: Record<string, number> = { t1: 0.29, t2: 0.59, t3: 0.18, t4: 0.51 };
      for (const [k, v] of Object.entries(want)) {
        near(`Table 11 ${k}`, r.estimates.find((e) => e.label === k)!.est ?? NaN, v, 0.005);
      }
      const g = r.gorica!;
      expect(g.models).toHaveLength(3);
      // Table 13: log likelihood, penalty (a Monte Carlo estimate: H2's 3.185 is 3.186 here), GORICA, weight
      const t13 = [
        [9.209, 3.186, -12.047, 0.693],
        [0.47, 3.185, 5.429, 0.0],
        [9.209, 4.0, -10.419, 0.307],
      ];
      t13.forEach(([ll, pt, gor, w], i) => {
        near(`Table 13 H${i + 1} loglik`, g.loglik[i], ll, 5e-4);
        near(`Table 13 H${i + 1} penalty`, g.penalty[i], pt, 2e-3);
        near(`Table 13 H${i + 1} GORICA`, g.gorica[i], gor, 4e-3);
        near(`Table 13 H${i + 1} weight`, g.weights[i], w, 5e-4);
      });
    },
    600_000,
  );
});
