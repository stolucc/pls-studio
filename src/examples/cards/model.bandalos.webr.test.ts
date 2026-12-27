// Monte Carlo cards of cards/model.ts: Bandalos (2002), item parcels. Study 1: the correct model with continuous
// items or items cut into 2, 3 or 4 categories (nearly normal, or half of them skewed), analysed as items and as
// 2-, 4- and 12-item parcels, against Table 2 (χ² rejections) and Tables 3 and 4 (mean RMSEA and CFI, which average
// over the numbers of categories). Study 2: a secondary factor left out, items and distributed or isolated parcels,
// against Tables 5 to 7. Run through the card's design in R (modelHarness.ts). Slow: run with WEBR_TESTS=1
// WEBR_SLOW=1.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildPopulation, type PopulationSpec } from '../../engine/population';
import { chisqCdf, ncChisqCdf } from '../../engine/stats';
import { helperLibrary } from '../../rengine/nativeR';
import { slowIt } from '../../rengine/webrSlow';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, near } from '../../validation/record';
import { bandalosPopulation } from './model';
import { proportionTolerance } from './mcTolerance';
import { mcCardRun, open, type McCardRun } from './modelHarness';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const N = [100, 250, 400, 650, 800];
const SOURCE = {
  level: 'published',
  url: 'https://doi.org/10.1207/S15328007SEM0901_5',
} as const;
const STUDY1 = ['Items', '2-item parcels', '4-item parcels', '12-item parcels'] as const;
const run = (analysis: string) => (analysis === 'Items' ? 'CB-ML' : `CB-ML · ${analysis}`);

/**
 * Table 2: % of samples the χ² test rejects (α = .05), per N, analysis (items; 2-, 4-, 12-item parcels) and data:
 * continuous, then 2, 3 and 4 categories of types 1 to 3. Two cells print 81 and 91 among values of 3 to 11
 * (4-item parcels, 4 categories, type 3, N = 250 and 400): misprints, left out (null).
 */
const TABLE_2: Record<number, (number | null)[][]> = {
  100: [
    [58, 95, 100, 100, 79, 100, 100, 73, 100, 100],
    [20, 37, 33, 34, 24, 51, 51, 23, 33, 35],
    [11, 15, 13, 9, 14, 14, 12, 9, 12, 9],
    [8, 6, 7, 9, 9, 9, 11, 7, 10, 8],
  ],
  250: [
    [13, 71, 100, 100, 36, 100, 100, 22, 100, 100],
    [11, 15, 15, 11, 8, 32, 42, 4, 19, 20],
    [9, 11, 10, 11, 5, 9, 10, 7, 9, null],
    [5, 6, 9, 9, 7, 7, 7, 8, 5, 7],
  ],
  400: [
    [11, 65, 100, 100, 33, 100, 100, 21, 100, 100],
    [9, 18, 11, 11, 13, 37, 49, 11, 20, 22],
    [6, 6, 6, 4, 7, 10, 10, 7, 5, null],
    [1, 5, 5, 4, 4, 5, 3, 3, 3, 4],
  ],
  650: [
    [6, 52, 100, 100, 27, 100, 100, 16, 100, 100],
    [9, 13, 11, 6, 11, 32, 41, 7, 17, 20],
    [9, 4, 9, 7, 7, 10, 13, 5, 8, 11],
    [7, 3, 5, 3, 5, 6, 5, 5, 5, 5],
  ],
  800: [
    [9, 50, 100, 100, 25, 100, 100, 15, 100, 100],
    [4, 10, 8, 7, 9, 35, 46, 7, 20, 17],
    [5, 4, 3, 3, 8, 9, 9, 3, 6, 3],
    [3, 3, 5, 5, 5, 4, 4, 3, 6, 6],
  ],
};
/** Table 2's columns: the cards, in order. */
const STUDY1_CARDS = [
  'continuous',
  ...[2, 3, 4].flatMap((c) => [1, 2, 3].map((t) => `cat${c}-type${t}`)),
];

/** Tables 3 and 4: mean RMSEA and CFI per N (rows) and analysis (columns): continuous, then types 1 to 3. */
const TABLE_3: Record<'continuous' | 1 | 2 | 3, number[][]> = {
  continuous: [
    [0.035, 0.028, 0.024, 0.027],
    [0.012, 0.011, 0.014, 0.016],
    [0.008, 0.009, 0.009, 0.011],
    [0.005, 0.006, 0.008, 0.008],
    [0.005, 0.005, 0.006, 0.007],
  ],
  1: [
    [0.045, 0.033, 0.026, 0.027],
    [0.012, 0.013, 0.013, 0.015],
    [0.014, 0.011, 0.01, 0.011],
    [0.01, 0.008, 0.008, 0.009],
    [0.009, 0.006, 0.006, 0.007],
  ],
  2: [
    [0.076, 0.038, 0.028, 0.028],
    [0.052, 0.019, 0.015, 0.015],
    [0.047, 0.014, 0.011, 0.011],
    [0.044, 0.011, 0.009, 0.008],
    [0.043, 0.009, 0.006, 0.007],
  ],
  3: [
    [0.097, 0.04, 0.026, 0.028],
    [0.065, 0.019, 0.015, 0.015],
    [0.057, 0.015, 0.011, 0.011],
    [0.052, 0.011, 0.009, 0.008],
    [0.05, 0.01, 0.006, 0.007],
  ],
};
const TABLE_4: Record<'continuous' | 1 | 2 | 3, number[][]> = {
  continuous: [
    [0.975, 0.991, 0.994, 0.994],
    [0.996, 0.998, 0.998, 0.998],
    [0.998, 0.999, 0.999, 0.999],
    [0.999, 0.999, 0.999, 0.999],
    [0.999, 0.999, 0.999, 0.999],
  ],
  1: [
    [0.944, 0.983, 0.993, 0.994],
    [0.988, 0.997, 0.998, 0.998],
    [0.993, 0.998, 0.999, 0.999],
    [0.996, 0.999, 0.997, 0.999],
    [0.997, 0.997, 0.999, 0.999],
  ],
  2: [
    [0.826, 0.977, 0.991, 0.993],
    [0.909, 0.993, 0.997, 0.998],
    [0.925, 0.996, 0.998, 0.999],
    [0.932, 0.998, 0.999, 0.999],
    [0.936, 0.998, 0.999, 0.999],
  ],
  3: [
    [0.732, 0.973, 0.991, 0.993],
    [0.853, 0.99, 0.997, 0.998],
    [0.885, 0.995, 0.998, 0.999],
    [0.9, 0.997, 0.999, 0.999],
    [0.906, 0.998, 0.999, 0.999],
  ],
};

/** About 440 comparisons with Table 2 in this file: the tolerances keep them together within Monte Carlo error. */
const TABLE_2_COMPARISONS = 440;

/**
 * % rejected: two proportions of 150, familyZ(440) (3.86) SEs of their difference (mcTolerance.ts), and N − 1
 * against N at N = 100. With 3 SEs one of the 440 fell outside by chance once the random numbers changed
 * (cat4-type1, items, N = 400: 6.7% against 21%; 16.7% before e25d260). Five seeds of that cell (2026-12-26):
 * 6.7, 12.7, 14.0, 15.3 and 13.3%, mean 12.4% of 750 samples: below the paper's 21% of 150 by z 2.3, within
 * Monte Carlo error once the file's 440 comparisons are counted.
 */
const rejectionTolerance = (pct: number, n: number) =>
  100 * proportionTolerance(pct / 100, 150, 150, TABLE_2_COMPARISONS, 0.02) + (n === 100 ? 5 : 0);

const runs: Record<string, McCardRun> = {};
// (a run another test already made is reused, the card opened again so the checks are recorded against it)
const cardRun = async (id: string) => {
  if (!runs[id]) runs[id] = await mcCardRun(`bandalos2002-${id}`);
  else await open(`bandalos2002-${id}`, 'Simulation', ['cSEM', 'lavaan']);
  return runs[id];
};

for (const [col, id] of STUDY1_CARDS.entries())
  slowIt(
    `bandalos2002-${id}: χ² rejections of items and parcels against Table 2`,
    async () => {
      const r = await cardRun(id);
      against({
        ...SOURCE,
        label:
          'Bandalos (2002), Structural Equation Modeling 9(1), Table 2: Study 1, % of 150 samples the χ² test rejects (α = .05), ML (LISREL 8)',
      });
      for (const n of N)
        STUDY1.forEach((analysis, a) => {
          const paper = TABLE_2[n][a][col];
          if (paper === null) return;
          near(
            `${id}, ${analysis}: % rejected at N = ${n}`,
            100 * r.row(run(analysis), 'fit:chisq', n).rejection!,
            paper,
            rejectionTolerance(paper, n),
          );
        });
    },
    14_400_000,
  );

// Tables 3 and 4 average over the numbers of categories: the type's three cards' means, averaged
for (const type of ['continuous', 1, 2, 3] as const)
  slowIt(
    `bandalos2002 ${type === 'continuous' ? 'continuous' : `type ${type}`}: mean RMSEA and CFI of items and parcels against Tables 3 and 4`,
    async () => {
      const ids =
        type === 'continuous' ? ['continuous'] : [2, 3, 4].map((c) => `cat${c}-type${type}`);
      const rs: McCardRun[] = [];
      for (const id of ids) rs.push(await cardRun(id));
      against({
        ...SOURCE,
        label: `Bandalos (2002), Structural Equation Modeling 9(1), Tables 3 and 4: Study 1, mean RMSEA and CFI over 150 samples, ${type === 'continuous' ? 'continuous data' : `type ${type}, averaged over 2, 3 and 4 categories`}, ML (LISREL 8)`,
      });
      const mean = (analysis: string, key: string, n: number) =>
        rs.reduce((s, r) => s + r.row(run(analysis), key, n).mean, 0) / rs.length;
      // (categorised items analysed as items at N ≤ 250: the most non-normal data, where LISREL's N − 1 and the
      // samples each program cannot fit matter most, within .008 and .02; Table 3's type 1 items at N = 250, .012,
      // below its .014 at N = 400 where every other row falls with N, is taken as a misprint and left out)
      const rough = (a: number, n: number) => type !== 'continuous' && a === 0 && n <= 250;
      N.forEach((n, i) =>
        STUDY1.forEach((analysis, a) => {
          const label = `${type === 'continuous' ? 'continuous' : `type ${type}`}, ${analysis}`;
          if (!(type === 1 && a === 0 && n === 250))
            near(
              `${label}: mean RMSEA at N = ${n}`,
              mean(analysis, 'fit:rmsea', n),
              TABLE_3[type][i][a],
              rough(a, n) ? 0.008 : 0.006,
            );
          near(
            `${label}: mean CFI at N = ${n}`,
            mean(analysis, 'fit:cfi', n),
            TABLE_4[type][i][a],
            rough(a, n) ? 0.02 : 0.008,
          );
        }),
      );
    },
    14_400_000,
  );

/**
 * Tables 5 to 7: per analysis, % rejected, mean RMSEA and mean CFI at each N. Table 5's rejections of the distributed
 * parcels (2 items: 74 to 50%; 3 items: 80 to 100%) are not reproduced and left out (null): its own Tables 6 and 7
 * give these models no misfit in the population (2 items) or little (3 items, RMSEA about .03), and the χ² test's
 * rejections follow from that misfit (checked in the last test below), as they do for every other row.
 */
const STUDY2: [string, (number | null)[], number[], number[]][] = [
  [
    'Items',
    [100, 100, 100, 100, 100],
    [0.067, 0.055, 0.055, 0.054, 0.054],
    [0.927, 0.949, 0.951, 0.952, 0.952],
  ],
  [
    '2-item distributed',
    [null, null, null, null, null],
    [0.027, 0.012, 0.008, 0.007, 0.005],
    [0.992, 0.998, 0.999, 0.999, 0.999],
  ],
  [
    '2-item isolated',
    [100, 100, 100, 100, 100],
    [0.094, 0.089, 0.089, 0.09, 0.089],
    [0.931, 0.938, 0.938, 0.938, 0.938],
  ],
  [
    '3-item distributed',
    [null, null, null, null, null],
    [0.033, 0.03, 0.031, 0.032, 0.031],
    [0.991, 0.994, 0.994, 0.994, 0.995],
  ],
  [
    '3-item isolated',
    [100, 100, 100, 100, 100],
    [0.115, 0.111, 0.112, 0.112, 0.112],
    [0.924, 0.93, 0.929, 0.929, 0.93],
  ],
  [
    '12-item parcels',
    [2, 7, 4, 5, 9],
    [0.025, 0.015, 0.011, 0.008, 0.008],
    [0.994, 0.998, 0.999, 0.999, 0.999],
  ],
];

slowIt(
  'bandalos2002-study2: distributed parcels hide the secondary factor, isolated ones expose it (Tables 5–7)',
  async () => {
    const r = await cardRun('study2');
    against({
      ...SOURCE,
      label:
        'Bandalos (2002), Structural Equation Modeling 9(1), Tables 5, 6 and 7: Study 2, % of 150 samples the χ² test rejects, mean RMSEA and mean CFI, ML (LISREL 8)',
    });
    for (const [analysis, reject, rmsea, cfi] of STUDY2)
      N.forEach((n, i) => {
        const paper = reject[i];
        if (paper !== null)
          near(
            `study 2, ${analysis}: % rejected at N = ${n}`,
            100 * r.row(run(analysis), 'fit:chisq', n).rejection!,
            paper,
            rejectionTolerance(paper, n),
          );
        near(
          `study 2, ${analysis}: mean RMSEA at N = ${n}`,
          r.row(run(analysis), 'fit:rmsea', n).mean,
          rmsea[i],
          0.006,
        );
        near(
          `study 2, ${analysis}: mean CFI at N = ${n}`,
          r.row(run(analysis), 'fit:cfi', n).mean,
          cfi[i],
          0.008,
        );
      });
  },
  14_400_000,
);

// (desktop R only: lavaan fits the parcels' population covariance matrix)
it.runIf(process.env.PS_NATIVE_R)(
  'bandalos2002-study2: the distributed parcels’ χ² rejections are the power their population misfit gives',
  async () => {
    const r = await cardRun('study2');
    const pop = buildPopulation(bandalosPopulation(2) as PopulationSpec);
    const F0 = parcelMisfit(pop.Sigma, pop.names);
    // 2 items: no misfit, the nominal 5%; 3 items: the noncentral χ² with N F₀ (lavaan's χ² is N F); from N = 250
    // (at N = 100, ML's χ² with over 70 df rejects too often even without misfit: Study 1's continuous parcels too)
    for (const [analysis, df] of [
      ['2-item distributed', 132],
      ['3-item distributed', 74],
    ] as const) {
      const crit = chisqQuantile(0.95, df);
      N.slice(1).forEach((n) => {
        const power = 1 - ncChisqCdf(crit, df, n * F0[analysis]);
        const got = r.row(run(analysis), 'fit:chisq', n).rejection!;
        expect(Math.abs(got - power), `${analysis} at N = ${n}: ${got} vs ${power}`).toBeLessThan(
          3 * Math.sqrt(Math.max(power * (1 - power), 0.02) / 150) + 0.03,
        );
      });
    }
    expect(F0['2-item distributed']).toBeLessThan(1e-8);
  },
  14_400_000,
);

/** A χ² quantile by bisection. */
function chisqQuantile(p: number, df: number) {
  let lo = 0,
    hi = df * 5;
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    if (chisqCdf(mid, df) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** F₀ of each distributed parceling: lavaan on the parcels' population covariance matrix (Rscript). */
function parcelMisfit(Sigma: number[][], names: string[]): Record<string, number> {
  const dir = mkdtempSync(join(tmpdir(), 'ps-bandalos-'));
  try {
    writeFileSync(join(dir, 'sigma.csv'), Sigma.map((row) => row.join(',')).join('\n'));
    const parcels = {
      '2-item distributed': Array.from({ length: 12 }, (_, g) => {
        const base = g < 6 ? g : g + 6;
        return [base + 1, base + 7];
      }),
      '3-item distributed': [
        [1, 2, 7],
        [3, 8, 9],
        [4, 5, 10],
        [6, 11, 12],
      ].flatMap((g) => [g, g.map((i) => i + 12)]),
    };
    const script = [
      'suppressPackageStartupMessages(library(lavaan))',
      'S <- as.matrix(read.csv("sigma.csv", header = FALSE))',
      `nm <- c(${names.map((x) => `"${x}"`).join(',')}); dimnames(S) <- list(nm, nm)`,
      ...Object.values(parcels).map((groups) => {
        const g = `list(${groups.map((x) => `c(${x.join(',')})`).join(',')})`;
        return [
          `groups <- ${g}`,
          'W <- matrix(0, length(groups) + 6, 30)',
          'for (k in seq_along(groups)) W[k, groups[[k]]] <- 1 / length(groups[[k]])',
          'for (k in 1:6) W[length(groups) + k, 24 + k] <- 1',
          'pn <- c(paste0("p", seq_along(groups)), nm[25:30]); Sp <- W %*% S %*% t(W); dimnames(Sp) <- list(pn, pn)',
          'f1 <- which(vapply(groups, function(x) all(x <= 12), TRUE))',
          'm <- paste0("F1 =~ ", paste(pn[f1], collapse = "+"), "\nF2 =~ ", paste(pn[setdiff(seq_along(groups), f1)], collapse = "+"), "\nF3 =~ ", paste(nm[25:30], collapse = "+"), "\nF3 ~ F1 + F2")',
          'cat(2 * fitMeasures(sem(m, sample.cov = Sp, sample.nobs = 1e5), "fmin"), "\n")',
        ].join('\n');
      }),
    ];
    writeFileSync(join(dir, 'fit.R'), script.join('\n'));
    const libs = [helperLibrary(), process.env.R_LIBS].filter(Boolean).join(':');
    const out = execFileSync('Rscript', ['fit.R'], {
      cwd: dir,
      env: { ...process.env, R_LIBS: libs },
      encoding: 'utf8',
      stdio: 'pipe',
    });
    const f = out.trim().split('\n').map(Number);
    return { '2-item distributed': Math.max(f[0], 0), '3-item distributed': Math.max(f[1], 0) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
