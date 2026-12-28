// Keith, T. Z. (2019), Multiple Regression and Beyond (3rd ed.), Routledge, chapter 22: the effect of Homework on
// Achievement in NELS, 4,020 students in 175 schools (companion data "homework smaller 4.dat", tzkeith.com).
// Figure 22.27 fits the latent model in Mplus with TYPE = COMPLEX and STRATIFICATION IS sch_id (each student its own
// sampling unit, the schools the strata), MLR with FIML; Figure 22.28 prints the estimates, their standard errors
// and the STDYX solution. The text gives the naive standard error of the Homework effect, .179. The data come
// without a licence: they are read from .cache/keith2019/homework_smaller_4.csv (written from the companion zip,
// -99 as missing), and the test is skipped without it.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import type { ModelSpec } from '../engine/types';
import type { Dataset } from '../engine/types';
import { DEM_NAMES, makeDemocracyCfaExample } from '../examples/bollen1989';
import { DATA_CACHE } from '../examples/testData';
import { DEFAULT_SETTINGS, makeCovariancesExplicit, toSpec } from '../model/project';
import { parseLavaanSyntax } from '../model/syntax';
import { near } from '../validation/record';
import { rCall } from './bridge';
import { cbScriptLavaan, estimateCbLavaan } from './lavaan';
import { callJson, withR } from './runtime';
import commonR from './R/common.R?raw';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const FILE = join(DATA_CACHE, 'keith2019', 'homework_smaller_4.csv');

const SYNTAX = [
  'HW =~ f1s36a2 + f2s25f2',
  'Ach =~ read12 + math12 + sci12 + soc12',
  'Ach ~ HW + FamBack',
  'HW ~~ FamBack',
].join('\n');

type Result = Awaited<ReturnType<typeof estimateCbLavaan>>;

function pick(r: Result, lhs: string, op: string, rhs: string) {
  const e = r.estimates.find(
    (x) =>
      x.op === op &&
      ((x.lhs === lhs && x.rhs === rhs) || (op === '~~' && x.lhs === rhs && x.rhs === lhs)),
  );
  expect(e, `${lhs} ${op} ${rhs}`).toBeTruthy();
  return e!;
}

// Figure 22.28: [lhs, op, rhs, estimate, SE, STDYX]
const FIGURE_22_28: [string, string, string, number, number, number][] = [
  ['HW', '=~', 'f1s36a2', 1, 0, 0.725],
  ['HW', '=~', 'f2s25f2', 0.954, 0.053, 0.606],
  ['Ach', '=~', 'read12', 1, 0, 0.848],
  ['Ach', '=~', 'math12', 1.044, 0.015, 0.868],
  ['Ach', '=~', 'sci12', 1.052, 0.015, 0.877],
  ['Ach', '=~', 'soc12', 1.028, 0.014, 0.863],
  ['Ach', '~', 'HW', 2.212, 0.196, 0.348],
  ['Ach', '~', 'FamBack', 3.671, 0.18, 0.37],
  ['HW', '~~', 'FamBack', 0.418, 0.025, 0.391],
];

describe('Keith (2019), Figure 22.28: Mplus TYPE = COMPLEX with STRATIFICATION', () => {
  it.skipIf(!existsSync(FILE))(
    'the sandwich over the strata reproduces the estimates, standard errors and STDYX solution',
    async () => {
      const d = parseCsv(readFileSync(FILE, 'utf8')).dataset;
      expect(d.cols[0].length).toBe(4020);
      const base: ModelSpec = toSpec(makeCovariancesExplicit(parseLavaanSyntax(SYNTAX).model));
      const spec: ModelSpec = { ...base, strata: 'sch_id', strataMethod: 'sandwich' };

      const r = await estimateCbLavaan(d, spec, 'fiml', 'MLR');
      expect(r.n).toBe(4020);
      expect((r.notes ?? []).some((n) => /sandwich over the strata of sch_id/.test(n))).toBe(true);
      for (const [lhs, op, rhs, est, se, std] of FIGURE_22_28) {
        const e = pick(r, lhs, op, rhs);
        // (Mplus stops a little earlier: lavaan's 2.2113 against the printed 2.212)
        near(
          `${lhs} ${op} ${rhs} estimate`,
          e.est,
          est,
          lhs === 'Ach' && rhs === 'HW' ? 1e-3 : 6e-4,
        );
        if (se > 0) near(`${lhs} ${op} ${rhs} SE`, e.se!, se, 6e-4);
        near(`${lhs} ${op} ${rhs} STDYX`, e.std, std, 6e-4);
      }
      // the scaled test uses the strata as well: smaller than lavaan's unstratified MLR one here
      const plain = await estimateCbLavaan(d, base, 'fiml', 'MLR');
      near('ML chi-square, the same', r.fit.chisq!, plain.fit.chisq!, 1e-6);
      expect(r.fit.chisqScaled).not.toBeCloseTo(plain.fit.chisqScaled!, 2);
      expect(Math.abs(r.fit.chisqScaled! - r.fit.chisq! / r.fit.scalingFactor!)).toBeLessThan(1e-6);
      // (with FIML lavaan's robust CFI and RMSEA would ignore the strata: left out, with a note)
      expect(r.fit.cfiRobust).toBeUndefined();
      expect((r.notes ?? []).some((n) => /robust CFI, TLI and RMSEA are not given/.test(n))).toBe(
        true,
      );

      // the naive (ML) standard error of the Homework effect the text compares with: .179
      const naive = await estimateCbLavaan(d, base, 'fiml', 'ML');
      near('naive SE of Ach ~ HW', pick(naive, 'Ach', '~', 'HW').se!, 0.179, 6e-4);

      const script = await cbScriptLavaan(d, spec, 'fiml', 'MLR');
      expect(script).toContain('fit <- strata_sandwich(fit, data, "sch_id")');
      expect(script).not.toContain('svydesign');
    },
    900_000,
  );
});

// The sandwich over the strata with equality constraints (Bollen's democracy CFA, loadings equal over the two waves):
// lavScores() drops the duplicated columns of equal parameters by default, so the meat did not fit the bread and the
// fit stopped ("non-conformable arguments", found by optionsReach 2026-12-28). The reference computes the sandwich
// from lavaan's public results: vcov() of the ML fit with observed information as the bread (A⁻¹ / n), the score
// totals centred within each of two strata, weighted m_h / (m_h − 1), as the meat.
it('with equality constraints, the strata sandwich equals the one from lavaan’s vcov() and scores', async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'lavaan', name: 'PoliticalDemocracy', na: [] },
    'lavaan',
  );
  const cols = raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN)));
  const names = raw.names.map((nm) =>
    /^y[1-8]$/.test(nm) ? DEM_NAMES[Number(nm.slice(1)) - 1] : nm,
  );
  const n = cols[0].length;
  const str = Float64Array.from({ length: n }, (_, i) => (i % 2) + 1);
  const d: Dataset = { names: [...names, 'str'], cols: [...cols, str] };
  const { likelihood: _wishart, ...spec } = toSpec(
    makeDemocracyCfaExample(DEFAULT_SETTINGS, 'correlated').model,
  );
  const r = await estimateCbLavaan(
    d,
    { ...spec, strata: 'str', strataMethod: 'sandwich' },
    'casewise',
    'MLR',
  );
  const refRaw = withR(['jsonlite', 'lavaan'], { common: commonR }, (webR) =>
    callJson(
      webR,
      `
  d <- lavaan::PoliticalDemocracy
  names(d)[match(paste0("y", 1:8), names(d))] <- c(${DEM_NAMES.map((x) => `"${x}"`).join(', ')})
  m <- "Democracy60 =~ 1*press60 + l2*opposition60 + l3*elections60 + l4*legislature60
        Democracy65 =~ 1*press65 + l2*opposition65 + l3*elections65 + l4*legislature65
        press60 ~~ press65; opposition60 ~~ opposition65; elections60 ~~ elections65
        legislature60 ~~ legislature65; opposition60 ~~ legislature60; opposition65 ~~ legislature65
        Democracy60 ~~ Democracy65"
  f <- lavaan::sem(m, data = d, estimator = "ML", information = "observed", auto.cov.y = FALSE)
  arg <- if ("remove_duplicated" %in% names(formals(lavaan::lavScores))) "remove_duplicated" else "remove.duplicated"
  S <- do.call(lavaan::lavScores, setNames(list(f, FALSE), c("object", arg)))
  h <- (seq_len(nrow(d)) - 1) %% 2 + 1
  B <- Reduce(\`+\`, lapply(split(seq_len(nrow(S)), h), function(i) {
    m <- length(i)
    m / (m - 1) * crossprod(sweep(S[i, , drop = FALSE], 2, colMeans(S[i, , drop = FALSE])))
  }))
  V <- lavaan::vcov(f) %*% B %*% lavaan::vcov(f)
  pt <- lavaan::parTable(f)
  pt <- pt[pt$free > 0, ]
  ps_json(list(lhs = pt$lhs, op = pt$op, rhs = pt$rhs, se = sqrt(diag(V))[pt$free]))`,
      null,
    ),
  );
  const ref = (await refRaw) as { lhs: string[]; op: string[]; rhs: string[]; se: number[] };
  expect(ref.se.length).toBeGreaterThan(15);
  ref.se.forEach((se, i) => {
    const e = pick(r, ref.lhs[i], ref.op[i], ref.rhs[i]);
    near(`${ref.lhs[i]} ${ref.op[i]} ${ref.rhs[i]}: SE`, e.se ?? NaN, se, 1e-6);
  });
}, 900_000);
