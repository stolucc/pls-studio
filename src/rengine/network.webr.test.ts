// Network psychometrics and EGA through webR against native R
// (scripts/validation/network.R): bootnet's EBICglasso network of the 25 Big
// Five items (Pearson and cor_auto), qgraph centrality; EGAnet's ?EGA example; the unregularised and correlation networks,
// Spearman correlations and EGA's TMFG model (scripts/validation/network_modes.R); a correlation matrix
// with its N against the scores' own network.
// glasso comes from the vendored r-universe build (scripts/webr/fetch.mjs;
// repo.r-wasm.org's crashes, r-wasm/webr#633). Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { rCall } from './bridge';
import { egaR, egaScriptR, networkR } from './network';
import { callJson, withR } from './runtime';
import commonR from './R/common.R?raw';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'network', 'reference.json'),
    'utf8',
  ),
);
const modes = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'network', 'modes.json'), 'utf8'),
);
const load = async (pkg: 'psych' | 'EGAnet', name: string): Promise<Dataset> => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: pkg, name, na: [] },
    pkg as never,
  );
  return {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
};
const close = (got: number[][], want: number[][], digits: number) =>
  got.forEach((row, i) =>
    row.forEach((v, j) => expect(v, `[${i},${j}]`).toBeCloseTo(want[i][j], digits)),
  );

describe('network analysis (bootnet, qgraph)', () => {
  it.each([
    ['cor', 'pearson', 8],
    ['cor_auto', 'cor_auto', 4],
  ] as const)(
    'EBICglasso with %s correlations equals native bootnet',
    async (corMethod, key, digits) => {
      const bfi = await load('psych', 'bfi');
      const r = await networkR(bfi, {
        vars: ref.names,
        estimator: 'EBICglasso',
        corMethod,
        missing: 'pairwise',
        gamma: 0.5,
        boot: { samples: 0, seed: 1 },
      });
      expect(r.names).toEqual(ref.names);
      close(r.weights, ref[key].weights, digits);
      r.centrality.strength.forEach((v, i) => expect(v).toBeCloseTo(ref[key].strength[i], digits));
      r.centrality.expectedInfluence.forEach((v, i) =>
        expect(v).toBeCloseTo(ref[key].expectedInfluence[i], digits),
      );
      expect(r.layout).toHaveLength(25);
    },
    900_000,
  );

  // The other estimators and correlations (scripts/validation/network_modes.R), on the first ten items.
  it.each([
    ['pcor', 'cor', 'network of partial correlations (unregularised)', 'pcor'],
    ['cor', 'cor', 'correlation network', 'cor'],
    ['EBICglasso', 'spearman', 'network of Spearman correlations', 'spearman'],
  ] as const)(
    '%s with %s: the %s equals native bootnet',
    async (estimator, corMethod, _what, key) => {
      const bfi = await load('psych', 'bfi');
      const r = await networkR(bfi, {
        vars: modes.names,
        estimator,
        corMethod,
        missing: 'pairwise',
        gamma: 0.5,
        boot: { samples: 0, seed: 1 },
      });
      expect(r.names).toEqual(modes.names);
      close(r.weights, modes[key].weights, 8);
      r.centrality.strength.forEach((v, i) =>
        expect(v, `strength ${modes.names[i]}`).toBeCloseTo(modes[key].strength[i], 8),
      );
      r.centrality.expectedInfluence.forEach((v, i) =>
        expect(v, `expected influence ${modes.names[i]}`).toBeCloseTo(
          modes[key].expectedInfluence[i],
          8,
        ),
      );
    },
    900_000,
  );

  it('listwise deletion and the EBIC gamma reach bootnet: equal to estimateNetwork run directly', async () => {
    // (the first 100 cases: on all of bfi the network is dense and the smallest penalty wins for every gamma, so
    // gamma would change nothing; here 0.5, 0.25 and 0 give three networks)
    const full = await load('psych', 'bfi');
    const bfi = { ...full, cols: full.cols.map((c) => c.slice(0, 100)) };
    const vars = modes.names as string[];
    const direct = (missing: string, gamma: number) =>
      withR(['jsonlite', 'bootnet', 'qgraph'], { common: commonR }, (webR) =>
        callJson(
          webR,
          `suppressPackageStartupMessages(library(bootnet)); data(bfi, package = "psych")
           d <- bfi[1:100, ${JSON.stringify(vars).replace('[', 'c(').replace(']', ')')}]
           net <- suppressWarnings(estimateNetwork(d, default = "EBICglasso", corMethod = "cor", missing = "${missing}", tuning = ${gamma}, verbose = FALSE))
           ps_json(list(w = I(unname(net$graph))))`,
          null,
        ),
      ) as Promise<{ w: number[][] }>;
    const seen: string[] = [];
    for (const [missing, gamma] of [
      ['pairwise', 0.5],
      ['listwise', 0.5],
      ['pairwise', 0.25],
      ['pairwise', 0],
    ] as const) {
      const r = await networkR(bfi, {
        vars,
        estimator: 'EBICglasso',
        corMethod: 'cor',
        missing,
        gamma,
        boot: { samples: 0, seed: 1 },
      });
      close(r.weights, (await direct(missing, gamma)).w, 8);
      // (listwise at gamma 0.5 leaves no edge: qgraph then gives no strength column; the card says so and gives 0)
      const empty = r.weights.every((row) => row.every((v) => v === 0));
      expect(empty, `${missing} ${gamma}: empty`).toBe(missing === 'listwise');
      if (empty) {
        expect(r.centrality.strength).toEqual(vars.map(() => 0));
        expect(r.warnings.some((w) => w.includes('has no edges'))).toBe(true);
      }
      seen.push(JSON.stringify(r.weights.map((row) => row.map((v) => v.toFixed(6)))));
    }
    // (each setting changed the network)
    expect(new Set(seen).size).toBe(4);
  }, 900_000);

  it('a correlation matrix with its N gives the raw data’s network (EBICglasso at two gammas, pcor, cor)', async () => {
    // The first 100 complete cases of the first ten items: their covariances and N, as a matrix dataset, against
    // the network of the scores themselves (listwise, Pearson), for each estimator. (100 cases: on all of bfi the
    // smallest penalty wins for every gamma, so gamma and N would change nothing.)
    const all = await load('psych', 'bfi');
    const vars = modes.names as string[];
    const at = vars.map((v) => all.names.indexOf(v));
    const rows = [...Array(all.cols[0].length).keys()]
      .filter((i) => at.every((k) => !Number.isNaN(all.cols[k][i])))
      .slice(0, 100);
    const scores: Dataset = {
      names: vars,
      cols: at.map((k) => Float64Array.from(rows, (i) => all.cols[k][i])),
    };
    const x = scores.cols.map((c) => Array.from(c));
    const n = rows.length;
    const mean = x.map((c) => c.reduce((s, v) => s + v, 0) / n);
    const cov = x.map((a, i) =>
      x.map((b, j) => a.reduce((s, v, t) => s + (v - mean[i]) * (b[t] - mean[j]), 0) / (n - 1)),
    );
    // (a covariance matrix: R turns it into correlations)
    const matrix: Dataset = { names: vars, cols: [], moments: { S: cov, n } };
    const input = (estimator: 'EBICglasso' | 'pcor' | 'cor', gamma: number) => ({
      vars,
      estimator,
      corMethod: 'cor' as const,
      missing: 'listwise' as const,
      gamma,
      boot: { samples: 0, seed: 1 },
    });
    const key = (w: number[][]) => JSON.stringify(w.map((row) => row.map((v) => v.toFixed(6))));
    const seen: string[] = [];
    for (const [estimator, gamma] of [
      ['EBICglasso', 0.5],
      ['EBICglasso', 0.25],
      ['pcor', 0.5],
      ['cor', 0.5],
    ] as const) {
      const fromMatrix = await networkR(matrix, input(estimator, gamma));
      const fromScores = await networkR(scores, input(estimator, gamma));
      expect(fromMatrix.matrix, estimator).toBe(true);
      expect(fromScores.matrix, estimator).toBe(false);
      expect(fromMatrix.n).toBe(n);
      expect(fromMatrix.names).toEqual(vars);
      close(fromMatrix.weights, fromScores.weights, 8);
      fromMatrix.centrality.strength.forEach((v, i) =>
        expect(v, `${estimator} ${gamma} strength ${vars[i]}`).toBeCloseTo(
          fromScores.centrality.strength[i],
          8,
        ),
      );
      seen.push(key(fromMatrix.weights));
    }
    // (each estimator and gamma changed the network; at gamma 0.5 these 100 cases give no edges)
    expect(new Set(seen).size).toBe(4);
    // (and so does the matrix's N: the EBIC penalises by log N)
    const larger = await networkR(
      { ...matrix, moments: { S: cov, n: 20 * n } },
      input('EBICglasso', 0.5),
    );
    expect(key(larger.weights)).not.toBe(seen[0]);
    // (the stability bootstrap resamples the cases: refused for a matrix)
    await expect(
      networkR(matrix, { ...input('EBICglasso', 0.5), boot: { samples: 10, seed: 1 } }),
    ).rejects.toThrow(/needs the raw data/);
  }, 900_000);

  it('case-dropping stability gives CS coefficients', async () => {
    const bfi = await load('psych', 'bfi');
    const r = await networkR(bfi, {
      vars: ref.names.slice(0, 10),
      estimator: 'EBICglasso',
      corMethod: 'cor',
      missing: 'pairwise',
      gamma: 0.5,
      boot: { samples: 30, seed: 1 },
    });
    expect(Object.keys(r.cs!).sort()).toEqual([
      'betweenness',
      'closeness',
      'expectedInfluence',
      'strength',
    ]);
    expect(r.cs!.strength).toBeGreaterThanOrEqual(0);
  }, 900_000);
});

describe('exploratory graph analysis (EGAnet)', () => {
  it('?EGA (wmt2[, 7:24]): dimensions, membership, network and loadings equal native EGAnet', async () => {
    const wmt = await load('EGAnet', 'wmt2');
    const vars = Array.from({ length: 18 }, (_, i) => `wmt${i + 1}`); // (wmt2[, 7:24])
    const r = await egaR(wmt, {
      vars,
      model: 'glasso',
      algorithm: 'walktrap',
      corr: 'auto',
      boot: { samples: 0, seed: 1 },
    });
    expect(r.dims).toBe(ref.ega.dims);
    expect(r.membership).toEqual(ref.ega.membership);
    close(r.weights, ref.ega.weights, 4);
    close(r.loadings, ref.ega.loadings, 3);
    // (the revised loadings by name: EGAnet before 2.0.7 computed the original ones by default)
    const script = await egaScriptR(wmt, {
      vars,
      model: 'glasso',
      algorithm: 'walktrap',
      corr: 'auto',
      boot: { samples: 0, seed: 1 },
    });
    expect(script).toContain('net.loads(ega, loading.method = "revised")$std');
  }, 900_000);

  it('?EGA’s data with the TMFG network: dimensions, membership, network and loadings equal native EGAnet', async () => {
    const wmt = await load('EGAnet', 'wmt2');
    const r = await egaR(wmt, {
      vars: Array.from({ length: 18 }, (_, i) => `wmt${i + 1}`),
      model: 'TMFG',
      algorithm: 'walktrap',
      corr: 'auto',
      boot: { samples: 0, seed: 1 },
    });
    expect(r.dims).toBe(modes.tmfg.dims);
    expect(r.membership).toEqual(modes.tmfg.membership);
    close(r.weights, modes.tmfg.weights, 6);
    close(r.loadings, modes.tmfg.loadings, 6);
  }, 900_000);

  it('the community algorithm, the correlation and the bootstrap reach EGAnet: equal to EGA and bootEGA run directly', async () => {
    const wmt = await load('EGAnet', 'wmt2');
    const vars = Array.from({ length: 18 }, (_, i) => `wmt${i + 1}`);
    const direct = (args: string, B: number) =>
      withR(['jsonlite', 'EGAnet'], { common: commonR }, (webR) =>
        callJson(
          webR,
          `suppressPackageStartupMessages(library(EGAnet))
           d <- wmt2[, 7:24]
           e <- EGA(d, ${args}, plot.EGA = FALSE)
           b <- if (${B} > 0) bootEGA(d, iter = ${B}, seed = 3, ${args}, ncores = 1, plot.itemStability = FALSE, plot.typicalStructure = FALSE, verbose = FALSE)
           ps_json(list(dims = e$n.dim, membership = I(unname(as.numeric(e$wc))), w = I(unname(e$network)),
             freq = if (${B} > 0) I(unname(as.numeric(b$frequency$Frequency))) else NULL,
             freqDims = if (${B} > 0) I(unname(as.numeric(as.character(b$frequency[[1]])))) else NULL))`,
          null,
        ),
      ) as Promise<{
        dims: number;
        membership: number[];
        w: number[][];
        freq?: number[];
        freqDims?: number[];
      }>;
    for (const [algorithm, corr] of [
      ['louvain', 'pearson'],
      ['leiden', 'spearman'],
      ['walktrap', 'spearman'],
    ] as const) {
      const r = await egaR(wmt, {
        vars,
        model: 'glasso',
        algorithm,
        corr,
        boot: { samples: 0, seed: 1 },
      });
      const d = await direct(`model = "glasso", algorithm = "${algorithm}", corr = "${corr}"`, 0);
      const label = `${algorithm}, ${corr}`;
      expect(r.dims, label).toBe(d.dims);
      expect(r.membership, label).toEqual(d.membership);
      close(r.weights, d.w, 10);
      const script = await egaScriptR(wmt, {
        vars,
        model: 'glasso',
        algorithm,
        corr,
        boot: { samples: 0, seed: 1 },
      });
      expect(script).toContain(`algorithm = "${algorithm}", corr = "${corr}"`);
    }
    // (wmt2's items are binary, where Spearman's correlation is Pearson's: the correlation is checked on bfi's
    // six-point items, where they differ)
    const bfi = await load('psych', 'bfi');
    const items = ['A1', 'A2', 'A3', 'A4', 'A5', 'C1', 'C2', 'C3', 'C4', 'C5'];
    const rows = Array.from({ length: 300 }, (_, i) => i);
    const sub: Dataset = {
      names: items,
      cols: items.map((n) => Float64Array.from(rows, (i) => bfi.cols[bfi.names.indexOf(n)][i])),
    };
    const nets: number[][][] = [];
    for (const corr of ['pearson', 'spearman'] as const) {
      const r = await egaR(sub, {
        vars: items,
        model: 'glasso',
        algorithm: 'walktrap',
        corr,
        boot: { samples: 0, seed: 1 },
      });
      const d = (await withR(['jsonlite', 'EGAnet'], { common: commonR }, (webR) =>
        callJson(
          webR,
          `suppressPackageStartupMessages(library(EGAnet)); data(bfi, package = "psych")
           d <- bfi[1:300, ${JSON.stringify(items).replace('[', 'c(').replace(']', ')')}]
           e <- EGA(d, model = "glasso", algorithm = "walktrap", corr = "${corr}", plot.EGA = FALSE)
           ps_json(list(w = I(unname(e$network))))`,
          null,
        ),
      )) as { w: number[][] };
      close(r.weights, d.w, 10);
      nets.push(r.weights);
    }
    const gap = Math.max(
      ...nets[0].flatMap((row, i) => row.map((v, j) => Math.abs(v - nets[1][i][j]))),
    );
    expect(gap).toBeGreaterThan(1e-3);
    const rb = await egaR(wmt, {
      vars,
      model: 'glasso',
      algorithm: 'walktrap',
      corr: 'pearson',
      boot: { samples: 10, seed: 3 },
    });
    // (walktrap: webR's igraph 2.3.1 and desktop R's 2.3.4 split some bootstrap samples differently with Louvain,
    // so its bootstrap frequencies differ between the engines while each equals bootEGA run in its own engine)
    const db = await direct('model = "glasso", algorithm = "walktrap", corr = "pearson"', 10);
    expect(rb.samples).toBe(10);
    const want = db.freqDims!.map((k, i) => ({ dims: k, share: expect.closeTo(db.freq![i], 10) }));
    expect([...rb.frequency!].sort((x, y) => x.dims - y.dims)).toEqual(
      want.sort((x, y) => x.dims - y.dims),
    );
  }, 1_200_000);

  it('bootEGA: dimension frequencies and item stability', async () => {
    const wmt = await load('EGAnet', 'wmt2');
    const r = await egaR(wmt, {
      vars: Array.from({ length: 18 }, (_, i) => `wmt${i + 1}`),
      model: 'glasso',
      algorithm: 'walktrap',
      corr: 'auto',
      boot: { samples: 20, seed: 1 },
    });
    expect(r.frequency!.reduce((s, f) => s + f.share, 0)).toBeCloseTo(1, 6);
    expect(r.itemStability).toHaveLength(18);
    r.itemStability!.forEach((v) => expect(v).toBeGreaterThanOrEqual(0));
  }, 900_000);
});
