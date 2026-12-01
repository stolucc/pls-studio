// Monte Carlo cards of cards/model.ts: Marsh, Hau & Wen (2004), Hu & Bentler's simple model with one (M1) or two
// (M2) factor correlations fixed at 0, against Table 1A, and their complex model with one (M1) or two (M2) of its
// three cross-loadings left out (the others estimated), against Table 1B: means and rejection rates by N. Run
// through the card's design in R (modelHarness.ts). Slow: run with WEBR_TESTS=1 WEBR_SLOW=1. The simple models'
// population values: populations.test.ts; the complex models' (lavaan, desktop R): the last test.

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
import { huBentlerComplexPopulation } from './model';
import { mcCardRun } from './modelHarness';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const N = [150, 250, 500, 1000, 2500, 5000];

/** Per index: the mean at each N and the % rejected by the cutoff (χ²: the mean χ²/df and the α = .05 test). */
interface Rows {
  mean: number[];
  reject: number[];
}
type Table = Record<'tli' | 'cfi' | 'srmr' | 'chisq', Rows>;

const TABLE_1A: Record<'M1' | 'M2', Table> = {
  M1: {
    tli: { mean: [0.96, 0.962, 0.963, 0.963, 0.963, 0.963], reject: [28, 15.5, 4.5, 0, 0, 0] },
    cfi: { mean: [0.966, 0.968, 0.969, 0.969, 0.969, 0.969], reject: [18, 5, 0, 0, 0, 0] },
    srmr: {
      mean: [0.144, 0.14, 0.137, 0.136, 0.136, 0.136],
      reject: [100, 100, 100, 100, 100, 100],
    },
    chisq: {
      mean: [1.395, 1.623, 2.219, 3.393, 6.973, 12.942],
      reject: [73.5, 96, 100, 100, 100, 100],
    },
  },
  M2: {
    tli: {
      mean: [0.947, 0.949, 0.95, 0.951, 0.951, 0.951],
      reject: [50, 52.5, 48.5, 47.5, 40, 33.5],
    },
    cfi: { mean: [0.955, 0.957, 0.958, 0.958, 0.958, 0.958], reject: [36, 23.5, 15, 2, 0, 0] },
    srmr: {
      mean: [0.173, 0.168, 0.166, 0.165, 0.165, 0.165],
      reject: [100, 100, 100, 100, 100, 100],
    },
    chisq: {
      mean: [1.518, 1.829, 2.624, 4.206, 9.019, 17.017],
      reject: [92, 100, 100, 100, 100, 100],
    },
  },
};

const TABLE_1B: Record<'M1' | 'M2', Table> = {
  M1: {
    tli: { mean: [0.937, 0.938, 0.938, 0.939, 0.94, 0.94], reject: [71.5, 83, 91, 98.5, 100, 100] },
    cfi: {
      mean: [0.949, 0.949, 0.95, 0.951, 0.951, 0.951],
      reject: [52.5, 50, 49, 39, 32.5, 25],
    },
    srmr: { mean: [0.072, 0.067, 0.062, 0.06, 0.058, 0.058], reject: [19, 5.5, 0, 0, 0, 0] },
    chisq: {
      mean: [1.758, 2.25, 3.473, 5.872, 13.085, 25.086],
      reject: [98.5, 100, 100, 100, 100, 100],
    },
  },
  M2: {
    tli: {
      mean: [0.889, 0.887, 0.888, 0.889, 0.89, 0.89],
      reject: [99.5, 100, 100, 100, 100, 100],
    },
    cfi: { mean: [0.909, 0.908, 0.908, 0.909, 0.91, 0.91], reject: [98, 100, 100, 100, 100, 100] },
    srmr: { mean: [0.083, 0.079, 0.075, 0.072, 0.071, 0.07], reject: [62, 41, 14.5, 0, 0, 0] },
    chisq: {
      mean: [2.341, 3.255, 5.487, 9.898, 23.104, 45.08],
      reject: [100, 100, 100, 100, 100, 100],
    },
  },
};

/** Each card's run against its table: model label, the card, its table rows and the model's df. */
async function compare(label: string, cards: [string, string, Table, number][]) {
  const source = {
    label,
    level: 'published',
    url: 'https://doi.org/10.1207/s15328007sem1103_2',
  } as const;
  for (const [model, id, table, df] of cards) {
    const run = await mcCardRun(id);
    against(source);
    N.forEach((n, i) => {
      for (const index of ['tli', 'cfi', 'srmr'] as const) {
        const row = run.row('CB-ML', `fit:${index}`, n);
        // means: within about three Monte Carlo SEs (SD / √200); rejection rates: binomial SE at most .035
        near(
          `${model} mean ${index.toUpperCase()} at N = ${n}`,
          row.mean,
          table[index].mean[i],
          index === 'srmr' ? 0.004 : 0.005,
        );
        near(
          `${model} % rejected by ${index.toUpperCase()} at N = ${n}`,
          100 * row.rejection!,
          table[index].reject[i],
          11,
        );
      }
      const chi = run.row('CB-ML', 'fit:chisq', n);
      const ratio = table.chisq.mean[i];
      near(`${model} mean χ²/df at N = ${n}`, chi.mean / df, ratio, 0.04 + 0.02 * ratio);
      near(
        `${model} % rejected by the χ² test at N = ${n}`,
        100 * chi.rejection!,
        table.chisq.reject[i],
        11,
      );
    });
  }
}

slowIt(
  'marsh-golden cards: acceptable misspecified models pass the cutoffs more often as N grows; χ² rejects them (Table 1A)',
  () =>
    compare(
      'Marsh, Hau & Wen (2004), Structural Equation Modeling 11(3), Table 1A: simple structure, normal data, ML, 200 replications at each N; M1 φ21 = 0, M2 φ21 = φ31 = 0 (CFI for RNI)',
      [
        ['M1', 'marsh-golden-m1', TABLE_1A.M1, 88],
        ['M2', 'marsh-golden-m2', TABLE_1A.M2, 89],
      ],
    ),
  7_200_000,
);

slowIt(
  'marsh-complex cards: a cross-loading left out, the others estimated; TLI rejects it more as N grows, SRMR less (Table 1B)',
  () =>
    compare(
      'Marsh, Hau & Wen (2004), Structural Equation Modeling 11(3), Table 1B: complex structure (three cross-loadings), normal data, ML, 200 replications at each N; M1 LX13 = 0, M2 LX13 = LX42 = 0, the other cross-loadings estimated (CFI for RNI)',
      [
        ['Complex M1', 'marsh-complex-m1', TABLE_1B.M1, 85],
        ['Complex M2', 'marsh-complex-m2', TABLE_1B.M2, 86],
      ],
    ),
  7_200_000,
);

// (desktop R only: the TypeScript CB engine does not estimate cross-loadings, so Rscript fits the population)
it.runIf(process.env.PS_NATIVE_R)(
  'the complex population misfit is Fan & Sivo’s (2005), so Table 1B’s population Mc and Gamma hat are slips',
  () => {
    // Fan & Sivo (2005), Structural Equation Modeling 12(3), Figure 2: the noncentrality (N − 1) F₀ at N = 100 of
    // Hu & Bentler's complex model with one / two cross-loadings left out is 40.68 / 75.11. Marsh, Hau & Wen's
    // Table 1B prints population Mc .810 / .680 and Gamma hat .950 / .910; that F₀ gives .814 / .684 and .948 / .908
    // (p = 15), and each printed pair would need two different F₀s, one above and one below.
    const pop = buildPopulation(huBentlerComplexPopulation() as PopulationSpec);
    const dir = mkdtempSync(join(tmpdir(), 'ps-marsh-'));
    try {
      writeFileSync(join(dir, 'sigma.csv'), pop.Sigma.map((r) => r.join(',')).join('\n'));
      writeFileSync(
        join(dir, 'fit.R'),
        [
          'suppressPackageStartupMessages(library(lavaan))',
          'S <- as.matrix(read.csv("sigma.csv", header = FALSE))',
          `dimnames(S) <- list(c(${pop.names.map((n) => `"${n}"`).join(',')}), NULL); colnames(S) <- rownames(S)`,
          'base <- "F1 =~ x1+x2+x3+x4+x5\nF2 =~ x6+x7+x8+x9+x10\nF3 =~ x11+x12+x13+x14+x15"',
          'for (m in c("F2 =~ x4\nF3 =~ x9", "F3 =~ x9")) {',
          '  f <- cfa(paste(base, m, sep = "\n"), sample.cov = S, sample.nobs = 100000)',
          '  cat(2 * fitMeasures(f, "fmin"), fitMeasures(f, "df"), "\n")',
          '}',
        ].join('\n'),
      );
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
      const PRINTED = [
        { label: 'Complex M1', ncp: 40.68, df: 85, mc: 0.81, gammaHat: 0.95 },
        { label: 'Complex M2', ncp: 75.11, df: 86, mc: 0.68, gammaHat: 0.91 },
      ];
      PRINTED.forEach((t, i) => {
        const [f0, df] = rows[i];
        expect(df, t.label).toBe(t.df);
        expect(Math.abs(99 * f0 - t.ncp), `${t.label}: (N − 1) F₀ at N = 100`).toBeLessThan(0.006);
        const mc = Math.exp(-f0 / 2);
        const gammaHat = 15 / (15 + 2 * f0);
        expect(mc - t.mc, `${t.label}: Mc above the printed value`).toBeGreaterThan(0.0035);
        expect(
          t.gammaHat - gammaHat,
          `${t.label}: Gamma hat below the printed value`,
        ).toBeGreaterThan(0.0015);
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
