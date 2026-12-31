// Gonzalez-Voyer, A., & von Hardenberg, A. (2014), "An introduction to phylogenetic path analysis", chapter 8 of
// Garamszegi (ed.), Modern Phylogenetic Comparative Methods (Springer), the Rhinogradentia example: nine path models
// (Figure 8.7) of body mass (BM), nose length (NL), litter size (LS), dispersal distance (DD) and range size (RS) of
// 100 simulated species, each tested by Shipley's d-separation with PGLS and Pagel's lambda estimated by maximum
// likelihood (caper's pgls(lambda = "ML")), Table 8.1 (Fisher's C, k claims, p).
//
// The card's Pagel's-lambda option (gls with ape::corPagel, maximum likelihood) reproduces models 1-6 exactly once
// each claim's response is the one the chapter's online tutorial uses: of litter size against nose length or
// dispersal distance, litter size; of range size against litter size or dispersal distance, range size (in model 6
// against the direction of causality, as the tutorial does). piecewiseSEM's automatic choice differs for some of
// them (model 1: C 62.007 against 63.809). Models 7-9 are not reproduced by any choice of responses: the tutorial
// tests them with claims copied from model 1 whose conditioning sets miss nose length's new parent, range size
// (e.g. model 7's (NL, LS) given BM only); its own (incorrect) claims give exactly the printed 6.018, 7.699 and
// 7.362 (checked in R). The card's basis set is the correct one.
//
// The data and tree come from the book's online practical material (github.com/MPCMEvolution/MPCMArchive) without a
// licence, so they are read from .cache/gonzalezvoyer2014 (rhino.csv, rhino.tree) and the test skips without them.
// Run with npm run test:webr.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { DATA_CACHE } from '../examples/testData';
import { cite, near } from '../validation/record';
import { psemClaimPairs, psemR, type PsemStructure } from './psem';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

const DIR = join(DATA_CACHE, 'gonzalezvoyer2014');
const CSV = join(DIR, 'rhino.csv');
const TREE = join(DIR, 'rhino.tree');

/** The traits as numbers and the species (SP) as a category, matched to the tree's tips by name. */
function data(): Dataset {
  const rows = readFileSync(CSV, 'utf8')
    .split(/\r\n?|\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => line.split(','));
  const [head, ...body] = rows;
  const sp = head.indexOf('SP');
  const traits = head.filter((_, j) => j !== sp);
  return {
    names: [...traits, 'SP'],
    cols: [
      ...traits.map((t) => Float64Array.from(body.map((r) => Number(r[head.indexOf(t)])))),
      Float64Array.from(body.map((_, i) => i + 1)),
    ],
    categories: { SP: body.map((r) => r[sp]) },
  };
}

// Figure 8.7: every model has BM -> LS, BM -> NL and NL -> DD; the rest differ.
const COMMON: [string, string[]][] = [
  ['LS', ['BM']],
  ['NL', ['BM']],
  ['DD', ['NL']],
];
const MODELS: [string, string[]][][] = [
  [['RS', ['DD']]],
  [['RS', ['LS', 'DD']]],
  [['RS', ['NL']]],
  [['RS', ['BM', 'NL']]],
  [['RS', ['BM', 'NL', 'DD']]],
  [
    ['RS', ['BM']],
    ['NL', ['BM', 'RS']],
  ],
  [
    ['RS', ['BM', 'LS']],
    ['NL', ['BM', 'RS']],
  ],
  [['NL', ['BM', 'RS']]],
  [
    ['RS', ['LS']],
    ['NL', ['BM', 'RS']],
  ],
];

function structure(k: number): PsemStructure {
  const own = MODELS[k];
  const eqs = [...own, ...COMMON.filter(([y]) => !own.some(([z]) => z === y))];
  return { equations: eqs.map(([y, x]) => ({ y, x })), isolated: [], correlations: [] };
}

// The tutorial's responses: litter size against nose length or dispersal distance; range size against litter size
// or dispersal distance.
const CHAPTER: Record<string, string> = {
  'LS|NL': 'LS',
  'DD|LS': 'LS',
  'LS|RS': 'RS',
  'DD|RS': 'RS',
};

function responses(s: PsemStructure): [string, string, string][] {
  return psemClaimPairs(s).flatMap(([a, b]): [string, string, string][] => {
    const r = CHAPTER[[a, b].sort().join('|')];
    return r ? [[a, b, r]] : [];
  });
}

const run = (k: number, chosen: boolean) => {
  const s = structure(k);
  return psemR(data(), s, {
    families: {},
    standardize: 'latent.linear',
    phylo: { species: 'SP', tree: readFileSync(TREE, 'utf8'), model: 'lambda' },
    ...(chosen ? { responses: responses(s) } : {}),
  });
};

// Table 8.1: C (three decimals), k, p (three significant digits).
const TABLE: [number, number, number][] = [
  [63.809, 6, 4.52e-9],
  [62.769, 5, 1.08e-9],
  [28.973, 6, 0.004],
  [6.582, 5, 0.764],
  [5.258, 4, 0.73],
  [6.439, 5, 0.777],
];

describe.skipIf(!existsSync(CSV) || !existsSync(TREE))(
  'Gonzalez-Voyer & von Hardenberg (2014): phylogenetic path analysis of the Rhinogradentia (Table 8.1)',
  () => {
    beforeAll(startTestRuntime);
    afterAll(stopTestRuntime);
    beforeEach(() =>
      cite({
        label:
          'Gonzalez-Voyer, A., & von Hardenberg, A. (2014). An introduction to phylogenetic path analysis. In L. Z. Garamszegi (Ed.), Modern phylogenetic comparative methods and their application in evolutionary biology (pp. 201–229). Springer: Table 8.1 (rhino.csv, rhino.tree from the online practical material)',
        url: 'https://dx.doi.org/10.1007/978-3-662-43550-2_8',
      }),
    );

    it.each(TABLE.map((t, i) => [i + 1, ...t] as const))(
      'model %i: C = %f on 2 × %i df, p %f, with Pagel’s λ and the chapter’s claim responses',
      async (m, C, k, p) => {
        const r = await run(m - 1, true);
        expect(r.claims).toHaveLength(k);
        expect(r.df).toBe(2 * k);
        near(`model ${m}: Fisher's C`, r.fisherC, C, 0.0005);
        near(`model ${m}: p`, r.p!, p, p < 0.001 ? p * 0.005 + 1e-12 : 0.0005);
        expect(r.phylo?.model).toBe('lambda');
        expect(r.phylo?.lambda).toHaveLength(
          r.coefs.filter((x) => !x.correlation).length > 0 ? 4 : 0,
        );
        expect(r.warnings).toEqual([]);
      },
    );

    it('model 1 with piecewiseSEM’s own responses: litter size is the response of neither claim, C off the table', async () => {
      const auto = await run(0, false);
      const chosen = await run(0, true);
      const claim = (r: typeof auto, a: string, b: string) =>
        r.claims.find((c) => [c.y, c.x].sort().join('|') === [a, b].sort().join('|'))!;
      expect(claim(auto, 'DD', 'LS').y).toBe('DD');
      expect(claim(auto, 'NL', 'LS').y).toBe('NL');
      expect(claim(chosen, 'DD', 'LS').y).toBe('LS');
      expect(claim(chosen, 'NL', 'LS').y).toBe('LS');
      expect(claim(chosen, 'DD', 'LS').given.sort()).toEqual(['BM', 'NL']);
      // (the same claims, tested the other way round: C 62.007 against the printed 63.809)
      expect(Math.abs(auto.fisherC - 63.809)).toBeGreaterThan(1);
      near('model 1 with the chapter’s responses: Fisher’s C', chosen.fisherC, 63.809, 0.0005);
    });

    it('models 7–9: the correct basis set, not the tutorial’s (whose conditioning sets miss RS → NL)', async () => {
      for (const [m, printed] of [
        [7, 6.018],
        [8, 7.699],
        [9, 7.362],
      ] as const) {
        const r = await run(m - 1, true);
        const nlLs = r.claims.find((c) => [c.y, c.x].sort().join('|') === 'LS|NL')!;
        expect(nlLs.given.sort(), `model ${m}: (NL, LS) given NL's and LS's parents`).toEqual([
          'BM',
          'RS',
        ]);
        expect(Math.abs(r.fisherC - printed)).toBeGreaterThan(0.1);
      }
    });

    it('λ of each equation as maximum likelihood finds it (phylolm: RS ~ DD, model 1)', async () => {
      const r = await run(0, true);
      const rs = r.phylo!.lambda.find((x) => x.response === 'RS')!;
      expect(rs.lambda).toBeGreaterThan(0);
      expect(rs.lambda).toBeLessThan(1.2);
      expect(r.chisq?.reml).toBe(false);
    });
  },
);
