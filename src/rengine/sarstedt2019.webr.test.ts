// Sarstedt, Hair, Cheah, Becker & Ringle (2019), "How to specify, estimate, and validate higher-order constructs in
// PLS-SEM", Australasian Marketing Journal 27(3), 197–211: the corporate-reputation model on the Malaysian sample
// (N = 347), with reputation (REPU) a second-order construct of competence (COMP) and likeability (LIKE). The data
// are the authors' (www.pls-sem.com → Downloads → Other Files and Sample Projects, "CR Data Msia 361-ND1"; not kept
// in this repository, no licence): put them at .cache/sarstedt2019/cr_msia.csv to run the check.
//
// The paper's reliability and HTMT of REPU (eqs. 1–9) are worked by hand from rounded intermediate values (r = 0.665,
// loadings 0.897 and 0.927, weights 0.503 and 0.592), so they are matched to 0.0015; everything read off SmartPLS to
// three decimals is matched to 0.0006.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import type { ModelSpec, PlsOptions } from '../engine/types';
import { exampleModel, PACKAGE_EXAMPLES } from '../examples/packages';
import { DATA_CACHE } from '../examples/testData';
import { toSpec } from '../model/project';
import { cite, near } from '../validation/record';
import { estimatePlsR } from './pls';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

const FILE = join(DATA_CACHE, 'sarstedt2019', 'cr_msia.csv');
const OK = existsSync(FILE);
const SOURCE = {
  label:
    'Sarstedt, Hair, Cheah, Becker & Ringle (2019), Australasian Marketing Journal 27(3), 197–211',
  url: 'https://doi.org/10.1016/j.ausmj.2019.05.003',
};

beforeAll(async () => {
  if (OK) await startTestRuntime();
}, 300_000);
afterAll(stopTestRuntime);

const ANTECEDENTS = ['QUAL', 'PERF', 'CSOR', 'ATTR'];
const spec = (
  direction: 'reflective' | 'formative',
  mode: 'A' | 'B',
  extended = false,
): ModelSpec => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-corprep')!;
  const base = toSpec(exampleModel(ex));
  return {
    constructs: [
      ...base.constructs,
      {
        name: 'REPU',
        mode,
        type: 'composite',
        indicators: [],
        components: ['COMP', 'LIKE'],
        ...(direction === 'reflective' ? { hocDirection: 'reflective' as const } : {}),
      },
    ],
    paths: [
      ...ANTECEDENTS.map((f) => ({ from: f, to: 'REPU' })),
      // (reflective-formative, repeated indicators: the antecedents also reach the dimensions, Fig. 8)
      ...(extended
        ? ANTECEDENTS.flatMap((f) => [
            { from: f, to: 'COMP' },
            { from: f, to: 'LIKE' },
          ])
        : []),
      { from: 'REPU', to: 'CUSA' },
      { from: 'REPU', to: 'CUSL' },
      { from: 'CUSA', to: 'CUSL' },
    ],
  };
};
const options = (hocApproach: 'repeated' | 'two_stage'): PlsOptions =>
  ({
    scheme: 'path',
    consistent: false,
    missing: 'mean',
    tolerance: 1e-7,
    maxIter: 1000,
    hocApproach,
  }) as PlsOptions;
const data = () => parseCsv(readFileSync(FILE, 'utf8')).dataset;

// Table A2's structural estimates of a two-stage column
const tableA2 = (
  q: (w: string) => string,
  r: Awaited<ReturnType<typeof estimatePlsR>>,
  w: number[],
  r2: number[],
) => {
  const at = (c: string) => r.constructs.indexOf(c);
  const R = at('REPU');
  ANTECEDENTS.forEach((f, i) => near(q(`${f} → REPU`), r.pathCoef[at(f)][R], w[i], 6e-4));
  near(q('REPU → CUSA'), r.pathCoef[R][at('CUSA')], w[4], 6e-4);
  near(q('REPU → CUSL'), r.pathCoef[R][at('CUSL')], w[5], 6e-4);
  near(q('CUSA → CUSL'), r.pathCoef[at('CUSA')][at('CUSL')], w[6], 6e-4);
  ['REPU', 'CUSA', 'CUSL'].forEach((c, i) => near(q(`R² ${c}`), r.rSquared[at(c)]!, r2[i], 6e-4));
};

describe.skipIf(!OK)('Sarstedt et al. (2019): higher-order constructs in PLS-SEM', () => {
  for (const pkg of ['seminr', 'cSEM'] as const) {
    it(`reflective-reflective, repeated indicators (${pkg}): Fig. 6 and Tables 3–4`, async () => {
      cite(SOURCE);
      const r = await estimatePlsR(data(), spec('reflective', 'A'), options('repeated'), pkg);
      const at = (c: string) => r.constructs.indexOf(c);
      const R = at('REPU');
      expect(r.n).toBe(347);
      const q = (w: string) => `RR repeated ${pkg}: ${w}`;
      const paths: [string, number][] = [
        ['QUAL', 0.467],
        ['PERF', 0.156],
        ['CSOR', 0.155],
        ['ATTR', 0.194],
      ];
      for (const [f, b] of paths) near(q(`${f} → REPU`), r.pathCoef[at(f)][R], b, 6e-4);
      near(q('REPU → CUSA'), r.pathCoef[R][at('CUSA')], 0.553, 6e-4);
      near(q('REPU → CUSL'), r.pathCoef[R][at('CUSL')], 0.31, 6e-4);
      near(q('CUSA → CUSL'), r.pathCoef[at('CUSA')][at('CUSL')], 0.535, 6e-4);
      near(q('R² REPU'), r.rSquared[R]!, 0.734, 6e-4);
      near(q('R² CUSA'), r.rSquared[at('CUSA')]!, 0.306, 6e-4);
      near(q('R² CUSL'), r.rSquared[at('CUSL')]!, 0.565, 6e-4);
      const h = (c: string) =>
        r.higherOrder!.find((x) => x.construct === R && x.component === at(c))!;
      near(q('loading COMP'), h('COMP').loading, 0.897, 6e-4);
      near(q('loading LIKE'), h('LIKE').loading, 0.927, 6e-4);
      near(q('weight COMP (eq. 7)'), h('COMP').weight, 0.503, 6e-4);
      near(q('weight LIKE (eq. 7)'), h('LIKE').weight, 0.592, 6e-4);
      // Reliability and convergent validity from the dimensions' scores (eqs. 1–6), Table 3
      near(q('alpha REPU'), r.quality[R].alpha, 0.799, 1.5e-3);
      near(q('rho_A REPU'), r.quality[R].rhoA, 0.814, 1.5e-3);
      near(q('rho_C REPU'), r.quality[R].rhoC, 0.908, 1.5e-3);
      near(q('AVE REPU'), r.quality[R].ave, 0.832, 1.5e-3);
      // HTMT from the items' correlations with the dimensions' scores (eqs. 8–9), Table 4
      const ht = (c: string) => r.htmt[Math.max(R, at(c))][Math.min(R, at(c))]!;
      near(q('HTMT REPU–CUSA'), ht('CUSA'), 0.613, 1.5e-3);
      near(q('HTMT REPU–CUSL'), ht('CUSL'), 0.722, 1.5e-3);
      expect(r.htmt[Math.max(R, at('COMP'))][Math.min(R, at('COMP'))]).toBeNull();
      // The first-order constructs keep their own measures (Table 3): COMP and LIKE
      near(q('alpha COMP'), r.quality[at('COMP')].alpha, 0.773, 6e-4);
      near(q('rho_C LIKE'), r.quality[at('LIKE')].rhoC, 0.904, 6e-4);
      expect((r.notes ?? []).join(' ')).toMatch(/REPU are computed from its dimensions' scores/);
    }, 900_000);
  }

  it('reflective-reflective, disjoint two-stage (seminr): Fig. 7', async () => {
    cite(SOURCE);
    const r = await estimatePlsR(data(), spec('reflective', 'A'), options('two_stage'), 'seminr');
    const at = (c: string) => r.constructs.indexOf(c);
    const R = at('REPU');
    const h = (c: string) =>
      r.higherOrder!.find((x) => x.construct === R && x.component === at(c))!;
    near('RR two-stage: loading COMP', h('COMP').loading, 0.904, 6e-4);
    near('RR two-stage: loading LIKE', h('LIKE').loading, 0.923, 6e-4);
    near('RR two-stage: alpha REPU', r.quality[R].alpha, 0.802, 6e-4);
    near('RR two-stage: rho_A REPU', r.quality[R].rhoA, 0.808, 6e-4);
    near('RR two-stage: rho_C REPU', r.quality[R].rhoC, 0.91, 6e-4);
    near('RR two-stage: AVE REPU', r.quality[R].ave, 0.834, 6e-4);
    tableA2(
      (w) => `RR two-stage: ${w}`,
      r,
      [0.468, 0.157, 0.154, 0.195, 0.553, 0.308, 0.536],
      [0.736, 0.306, 0.564],
    );
  }, 900_000);

  for (const pkg of ['seminr', 'cSEM'] as const) {
    it(`reflective-formative, extended repeated indicators (${pkg}): Fig. 8`, async () => {
      cite(SOURCE);
      const r = await estimatePlsR(data(), spec('formative', 'B', true), options('repeated'), pkg);
      const at = (c: string) => r.constructs.indexOf(c);
      const R = at('REPU');
      const q = (w: string) => `RF repeated ${pkg}: ${w}`;
      const h = (c: string) =>
        r.higherOrder!.find((x) => x.construct === R && x.component === at(c))!;
      near(q('weight LIKE'), h('LIKE').weight, 0.867, 6e-4);
      near(q('weight COMP'), h('COMP').weight, 0.157, 6e-4);
      const tot: [string, number][] = [
        ['QUAL', 0.432],
        ['CSOR', 0.223],
        ['ATTR', 0.192],
        ['PERF', 0.074],
      ];
      for (const [f, b] of tot)
        near(q(`total effect ${f} → REPU`), r.totalEffects[at(f)][R], b, 6e-4);
      near(q('REPU → CUSA'), r.pathCoef[R][at('CUSA')], 0.569, 6e-4);
      // (Table A2 prints 0.355; the text, p. 11, says 0.320)
      near(q('REPU → CUSL'), r.pathCoef[R][at('CUSL')], 0.355, 6e-4);
      near(q('R² CUSA'), r.rSquared[at('CUSA')]!, 0.323, 6e-4);
      near(q('R² CUSL'), r.rSquared[at('CUSL')]!, 0.584, 6e-4);
      near(q('CUSA → CUSL'), r.pathCoef[at('CUSA')][at('CUSL')], 0.504, 6e-4);
    }, 900_000);
  }

  it('reflective-formative, disjoint two-stage (seminr): Fig. 9', async () => {
    cite(SOURCE);
    const r = await estimatePlsR(data(), spec('formative', 'B'), options('two_stage'), 'seminr');
    const at = (c: string) => r.constructs.indexOf(c);
    const R = at('REPU');
    const h = (c: string) =>
      r.higherOrder!.find((x) => x.construct === R && x.component === at(c))!;
    near('RF two-stage: weight COMP', h('COMP').weight, 0.386, 6e-4);
    near('RF two-stage: weight LIKE', h('LIKE').weight, 0.7, 6e-4);
    tableA2(
      (w) => `RF two-stage: ${w}`,
      r,
      [0.457, 0.135, 0.172, 0.196, 0.561, 0.331, 0.52],
      [0.717, 0.315, 0.574],
    );
  }, 900_000);
});
