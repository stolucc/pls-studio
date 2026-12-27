// Monte Carlo cards of cards/model.ts: Chen, Curran, Bollen, Kirby & Paxton (2008), fixed RMSEA cutoffs for three
// models, each correctly specified and with three levels of misspecification. The proportions of samples that
// RMSEA (> .05, > .10) and its 90% confidence interval (lower bound > .05, upper bound > .10) reject, by N, against
// Tables 1 and 2. Run through the card's design in R (modelHarness.ts). Slow: run with WEBR_TESTS=1 WEBR_SLOW=1.
// The populations' RMSEA and the models' df (lavaan, desktop R): the last test.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildPopulation, type PopulationSpec } from '../../engine/population';
import { helperLibrary } from '../../rengine/nativeR';
import { slowIt } from '../../rengine/webrSlow';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, near } from '../../validation/record';
import { chenPopulation, type ChenSpecification } from './model';
import { proportionTolerance } from './mcTolerance';
import { mcCardRun } from './modelHarness';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const N = [50, 75, 100, 200, 400, 800, 1000];
const SPECS: ChenSpecification[] = ['correct', 'smallest', 'moderate', 'severest'];

/** Per model and specification: the proportions rejected at each N (Table 1's RMSEA > .10: N = 50 to 400 only). */
interface Rows {
  rmsea05: number[];
  rmsea10: number[];
  rmseaLow05: number[];
  rmseaHigh10: number[];
}
const TABLES: Record<1 | 2 | 3, Record<ChenSpecification, Rows>> = {
  1: {
    correct: {
      rmsea05: [0.388, 0.31, 0.26, 0.078, 0.002, 0, 0],
      rmsea10: [0.112, 0.02, 0.01, 0, 0],
      rmseaLow05: [0.04, 0.016, 0.012, 0, 0, 0, 0],
      rmseaHigh10: [0.71, 0.49, 0.29, 0.004, 0, 0, 0],
    },
    smallest: {
      rmsea05: [0.431, 0.345, 0.349, 0.164, 0.04, 0.004, 0.002],
      rmsea10: [0.14, 0.028, 0.016, 0, 0],
      rmseaLow05: [0.055, 0.02, 0.018, 0.004, 0, 0, 0],
      rmseaHigh10: [0.73, 0.548, 0.378, 0.018, 0, 0, 0],
    },
    moderate: {
      rmsea05: [0.486, 0.421, 0.446, 0.326, 0.214, 0.1, 0.056],
      rmsea10: [0.143, 0.035, 0.018, 0, 0],
      rmseaLow05: [0.06, 0.03, 0.034, 0.012, 0.004, 0, 0],
      rmseaHigh10: [0.758, 0.579, 0.45, 0.044, 0, 0, 0],
    },
    severest: {
      rmsea05: [0.64, 0.598, 0.651, 0.688, 0.818, 0.916, 0.936],
      rmsea10: [0.236, 0.11, 0.089, 0.012, 0],
      rmseaLow05: [0.105, 0.091, 0.139, 0.162, 0.284, 0.41, 0.49],
      rmseaHigh10: [0.831, 0.726, 0.645, 0.266, 0.028, 0.002, 0],
    },
  },
  2: {
    correct: {
      rmsea05: [0.578, 0.294, 0.166, 0.008, 0, 0, 0],
      rmsea10: [0.032, 0, 0, 0, 0],
      rmseaLow05: [0.068, 0.012, 0.004, 0, 0, 0, 0],
      rmseaHigh10: [0.52, 0.066, 0.004, 0, 0, 0, 0],
    },
    smallest: {
      rmsea05: [0.629, 0.362, 0.22, 0.034, 0, 0, 0],
      rmsea10: [0.044, 0, 0, 0, 0],
      rmseaLow05: [0.088, 0.016, 0.01, 0, 0, 0, 0],
      rmseaHigh10: [0.567, 0.094, 0.008, 0, 0, 0, 0],
    },
    moderate: {
      rmsea05: [0.659, 0.428, 0.31, 0.084, 0.002, 0, 0],
      rmsea10: [0.058, 0, 0, 0, 0],
      rmseaLow05: [0.122, 0.038, 0.024, 0, 0, 0, 0],
      rmseaHigh10: [0.594, 0.128, 0.022, 0, 0, 0, 0],
    },
    severest: {
      rmsea05: [0.739, 0.54, 0.44, 0.204, 0.078, 0.006, 0],
      rmsea10: [0.088, 0.004, 0, 0, 0],
      rmseaLow05: [0.168, 0.058, 0.048, 0.014, 0.002, 0, 0],
      rmseaHigh10: [0.645, 0.194, 0.038, 0, 0, 0, 0],
    },
  },
  3: {
    correct: {
      rmsea05: [0.498, 0.328, 0.162, 0.024, 0, 0, 0],
      rmsea10: [0.09, 0.008, 0, 0, 0],
      rmseaLow05: [0.072, 0.02, 0.01, 0, 0, 0, 0],
      rmseaHigh10: [0.62, 0.224, 0.038, 0, 0, 0, 0],
    },
    smallest: {
      rmsea05: [0.7, 0.587, 0.55, 0.504, 0.406, 0.422, 0.392],
      rmsea10: [0.192, 0.03, 0.006, 0, 0],
      rmseaLow05: [0.188, 0.107, 0.062, 0.06, 0.034, 0.042, 0.036],
      rmseaHigh10: [0.791, 0.468, 0.229, 0.006, 0, 0, 0],
    },
    moderate: {
      rmsea05: [0.936, 0.956, 0.945, 0.996, 1, 1, 1],
      rmsea10: [0.524, 0.317, 0.204, 0.078, 0.008],
      rmseaLow05: [0.513, 0.539, 0.607, 0.926, 0.998, 1, 1],
      rmseaHigh10: [0.953, 0.91, 0.831, 0.629, 0.298, 0.04, 0.022],
    },
    severest: {
      rmsea05: [0.964, 0.988, 0.984, 1, 1, 1, 1],
      rmsea10: [0.666, 0.515, 0.466, 0.404, 0.288],
      rmseaLow05: [0.668, 0.766, 0.857, 0.992, 1, 1, 1],
      rmseaHigh10: [0.975, 0.961, 0.93, 0.942, 0.884, 0.862, 0.816],
    },
  },
};

/** Table 1: the population RMSEA and the df of each model and specification. */
const POPULATION: Record<1 | 2 | 3, { rmsea: number[]; df: number[] }> = {
  1: { rmsea: [0, 0.027, 0.04, 0.061], df: [22, 23, 24, 25] },
  2: { rmsea: [0, 0.021, 0.031, 0.04], df: [85, 86, 87, 88] },
  3: { rmsea: [0, 0.049, 0.084, 0.097], df: [50, 53, 54, 57] },
};

const RULES = [
  ['rmsea05', 'RMSEA > .05'],
  ['rmsea10', 'RMSEA > .10'],
  ['rmseaLow05', 'lower bound of the RMSEA CI > .05'],
  ['rmseaHigh10', 'upper bound of the RMSEA CI > .10'],
] as const;

/** About 330 comparisons with Tables 1 and 2 in this file: the tolerances keep them together within Monte Carlo error. */
const TABLE_COMPARISONS = 330;

/**
 * Cells checked against the noncentral χ² at this population instead of the paper (key `${model} ${spec} ${rule}
 * ${N}`). Model 3 severest: the population, built from the figure's rounded values, has RMSEA .0962 where the paper
 * prints .097, and the share whose CI upper bound passes .10 is that sensitive at large N. With df 57, the rule
 * rejects when T = (N − 1)F > the .05 quantile of χ²(57, (N − 1)·57·.10²), T ~ χ²(57, (N − 1)·57·RMSEA²):
 * at N = 800 that gives .805 at .0962 and .847 at .0970 (the paper: .862, about RMSEA .0973); at N = 1,000,
 * .777 and .828 (the paper .816). Five seeds of the card at N = 800 (2026-12-26): .780, .818, .798, .780, .814,
 * mean .798, the noncentral χ²'s .805 and not the paper's .862 (z 3.7 against it).
 */
const NONCENTRAL: Record<string, number> = {
  '3 severest rmseaHigh10 800': 0.805,
  '3 severest rmseaHigh10 1000': 0.777,
};

/** A card's rule × N cells against the tables. */
async function compare(model: 1 | 2 | 3, spec: ChenSpecification) {
  const run = await mcCardRun(`chen2008-m${model}-${spec}`);
  against({
    label: `Chen, Curran, Bollen, Kirby & Paxton (2008), Sociological Methods & Research 36(4), Tables 1 and 2: Model ${model}, normal data, ML (EQS 5), 500 proper solutions at each N; proportion of samples rejected`,
    level: 'published',
    url: 'https://doi.org/10.1177/0049124108314720',
  });
  const table = TABLES[model][spec];
  const noncentral: [string, number, number][] = [];
  for (const [rule, label] of RULES)
    table[rule].forEach((paper, i) => {
      const n = N[i];
      const row = run.row('CB-ML', `fit:${rule}`, n);
      const theory = NONCENTRAL[`${model} ${spec} ${rule} ${n}`];
      if (theory !== undefined) {
        noncentral.push([`Model ${model} ${spec}: ${label} at N = ${n}`, row.rejection!, theory]);
        return;
      }
      // two independent proportions of 500: familyZ(330) (3.79) SEs of their difference, and .03 for lavaan's
      // N where EQS uses N − 1 (it moves RMSEA by about .004 at N = 50)
      near(
        `Model ${model} ${spec}: ${label} at N = ${n}`,
        row.rejection!,
        paper,
        proportionTolerance(paper, 500, 500, TABLE_COMPARISONS) + (n <= 100 ? 0.03 : 0.01),
      );
    });
  if (noncentral.length) {
    against({
      label: `The noncentral χ² approximation at this card's population (Model ${model} ${spec}, RMSEA .0962), where the paper's population (RMSEA .097) gives a different share`,
      level: 'recovery',
    });
    // one side random (500 samples), and .02 for the approximation
    for (const [label, got, theory] of noncentral)
      near(label, got, theory, proportionTolerance(theory, 500, Infinity, 1) + 0.02);
  }
}

// (one test per card: in webR a card takes about an hour)
for (const model of [1, 2, 3] as const)
  for (const spec of SPECS)
    slowIt(
      `chen2008-m${model}-${spec}: fixed RMSEA cutoffs against Tables 1 and 2 (correct models rejected at small N, misspecified ones passed at large N)`,
      () => compare(model, spec),
      14_400_000,
    );

/** lavaan syntax of the model a card estimates: constructs, estimated cross-loadings, paths not left out. */
function lavaanModel(spec: PopulationSpec) {
  const lines = spec.constructs.map((c) => `${c.name} =~ ${c.indicators.join(' + ')}`);
  for (const x of spec.crossLoadings ?? [])
    if (x.estimated) lines.push(`${x.construct} =~ ${x.indicator}`);
  for (const p of spec.paths) if (!p.omitted) lines.push(`${p.to} ~ ${p.from}`);
  return lines.join('\n');
}

// (desktop R only: the TypeScript CB engine does not estimate cross-loadings, so Rscript fits the population)
it.runIf(process.env.PS_NATIVE_R)(
  'chen2008 populations: each estimated model’s population RMSEA and df are Table 1’s',
  () => {
    const dir = mkdtempSync(join(tmpdir(), 'ps-chen-'));
    try {
      const script = ['suppressPackageStartupMessages(library(lavaan))'];
      const cases: { label: string; rmsea: number; df: number }[] = [];
      for (const model of [1, 2, 3] as const)
        SPECS.forEach((s, j) => {
          const spec = chenPopulation(model, s) as PopulationSpec;
          const pop = buildPopulation(spec);
          const file = `sigma-${model}-${s}.csv`;
          writeFileSync(join(dir, file), pop.Sigma.map((r) => r.join(',')).join('\n'));
          writeFileSync(join(dir, `model-${model}-${s}.txt`), lavaanModel(spec));
          script.push(
            `S <- as.matrix(read.csv("${file}", header = FALSE))`,
            `dimnames(S) <- list(c(${pop.names.map((n) => `"${n}"`).join(',')}), NULL); colnames(S) <- rownames(S)`,
            `f <- sem(paste(readLines("model-${model}-${s}.txt"), collapse = "\\n"), sample.cov = S, sample.nobs = 100000)`,
            'cat(2 * fitMeasures(f, "fmin"), fitMeasures(f, "df"), "\\n")',
          );
          cases.push({
            label: `Model ${model} ${s}`,
            rmsea: POPULATION[model].rmsea[j],
            df: POPULATION[model].df[j],
          });
        });
      writeFileSync(join(dir, 'fit.R'), script.join('\n'));
      const libs = [helperLibrary(), process.env.R_LIBS].filter(Boolean).join(':');
      const out = execFileSync('Rscript', ['fit.R'], {
        cwd: dir,
        env: { ...process.env, R_LIBS: libs },
        encoding: 'utf8',
        stdio: 'pipe',
      });
      const rows = out
        .trim()
        .split('\n')
        .map((l) => l.trim().split(/\s+/).map(Number));
      cases.forEach((t, i) => {
        const [f0, df] = rows[i];
        expect(df, t.label).toBe(t.df);
        // the population RMSEA √(F₀ / df), printed to three decimals; Model 3 severest gives .0962 for the
        // printed .097 (the figure's values are rounded; the other eleven round to the printed values)
        expect(Math.abs(Math.sqrt(Math.max(f0, 0) / df) - t.rmsea), t.label).toBeLessThan(
          t.label === 'Model 3 severest' ? 0.001 : 0.0006,
        );
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
