// Published results: values printed in sources independent of this code and of
// its fixture pipeline, reproduced by the app's engines on the same data. The
// fixtures in src/engine/__fixtures__ come from native R runs by the same
// author; these numbers were printed by other people with other software.
//
//   Hair, Hult, Ringle, Sarstedt, Danks & Ray (2021), Partial Least Squares
//   Structural Equation Modeling (PLS-SEM) Using R (Springer, open access,
//   doi:10.1007/978-3-030-80519-7): the corporate reputation models on
//   corp_rep_data (N = 344, -99 missing, mean replacement), chapters 4, 6 and 8.
//   The same models and data are the SmartPLS case study of the authors'
//   Primer on PLS-SEM.
//
//   Monecke & Leisch (2012), semPLS: Structural Equation Modeling Using Partial
//   Least Squares, Journal of Statistical Software 48(3), pp. 16-17
//   (doi:10.18637/jss.v048.i03): the ECSI model on mobi (N = 250), Mode A,
//   centroid scheme, path coefficients and loadings. (Tenenhaus et al. 2005,
//   Fig. 2, fitted the same model to unstandardised indicators, which the app
//   does not do; plspm with scaled = FALSE reproduces that figure.)
//
// Run with npm run test:webr.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ipma } from '../engine/ipma';
import { bootstrapPls } from '../engine/bootstrap';
import { estimatePls } from '../engine/pls';
import type { Dataset, ModelSpec, PlsOptions, PlsResult } from '../engine/types';
import { exampleModel, PACKAGE_EXAMPLES } from '../examples/packages';
import { DEFAULT_SETTINGS, toSpec } from '../model/project';
import { against, cite, example, near } from '../validation/record';
import { bootstrapR, ipmaR } from './analyses';
import { rCall } from './bridge';
import { estimatePlsR, type PlsPackage } from './pls';
import { compareR, ctaR, groupsR } from './plsx';
import { fimixR } from './segment';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

async function load(pkg: 'seminr', name: string, na: number[] = []): Promise<Dataset> {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: pkg, name, na },
    pkg,
  );
  return {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
}

type Engine = PlsPackage | 'built-in';
const ENGINES: Engine[] = ['seminr', 'cSEM', 'built-in'];
async function estimate(
  engine: Engine,
  data: Dataset,
  spec: ModelSpec,
  options: PlsOptions,
): Promise<PlsResult> {
  return engine === 'built-in'
    ? estimatePls(data, spec, options)
    : estimatePlsR(data, spec, options, engine);
}
const options = (scheme: PlsOptions['scheme']): PlsOptions => ({
  scheme,
  consistent: false,
  missing: 'mean',
  tolerance: 1e-9,
  maxIter: 1000,
});

/** Printed to three decimals: the estimate must round to the printed value. */
const printed = (actual: number | null | undefined, expected: number, what: string) =>
  expect(actual, what).toBeCloseTo(expected, 3);

function checks(r: PlsResult) {
  const at = (n: string) => {
    const i = r.constructs.indexOf(n);
    if (i < 0) throw new Error(`no construct ${n}`);
    return i;
  };
  const ind = (n: string) => {
    const i = r.indicators.findIndex((x) => x.name === n);
    if (i < 0) throw new Error(`no indicator ${n}`);
    return i;
  };
  return {
    at,
    paths: (p: Record<string, number>) => {
      for (const [k, b] of Object.entries(p)) {
        const [f, t] = k.split(' -> ');
        printed(r.pathCoef[at(f)][at(t)], b, k);
      }
    },
    r2: (p: Record<string, number>) => {
      for (const [k, v] of Object.entries(p)) printed(r.rSquared[at(k)], v, `R² ${k}`);
    },
    total: (p: Record<string, number>) => {
      for (const [k, b] of Object.entries(p)) {
        const [f, t] = k.split(' -> ');
        printed(r.totalEffects[at(f)][at(t)], b, `total ${k}`);
      }
    },
    fSquare: (p: Record<string, number>) => {
      for (const [k, b] of Object.entries(p)) {
        const [f, t] = k.split(' -> ');
        printed(r.fSquare[at(f)][at(t)], b, `f² ${k}`);
      }
    },
    loadings: (p: Record<string, number>) => {
      for (const [k, v] of Object.entries(p)) printed(r.loadings[ind(k)], v, `loading ${k}`);
    },
    quality: (
      p: Record<string, { alpha: number; rhoA: number; rhoC: number; sqrtAve: number }>,
    ) => {
      for (const [k, q] of Object.entries(p)) {
        const got = r.quality[at(k)];
        printed(got.alpha, q.alpha, `α ${k}`);
        printed(got.rhoA, q.rhoA, `ρA ${k}`);
        printed(got.rhoC, q.rhoC, `ρC ${k}`);
        printed(Math.sqrt(got.ave), q.sqrtAve, `√AVE ${k}`);
      }
    },
    cor: (p: Record<string, number>) => {
      for (const [k, v] of Object.entries(p)) {
        const [a, b] = k.split(' ~ ');
        printed(r.constructCor[at(a)][at(b)], v, `cor ${k}`);
      }
    },
  };
}

describe('Hair et al. (2021), PLS-SEM Using R: corporate reputation', () => {
  let data: Dataset;
  beforeAll(async () => {
    data = await load('seminr', 'corp_rep_data', [-99]);
  });

  // Chapter 3-4: the simple model (Fig. 3.2), reflective COMP, LIKE and CUSL, single-item CUSA.
  const simple: ModelSpec = {
    constructs: [
      { name: 'COMP', mode: 'A', indicators: ['comp_1', 'comp_2', 'comp_3'] },
      { name: 'LIKE', mode: 'A', indicators: ['like_1', 'like_2', 'like_3'] },
      { name: 'CUSA', mode: 'A', indicators: ['cusa'] },
      { name: 'CUSL', mode: 'A', indicators: ['cusl_1', 'cusl_2', 'cusl_3'] },
    ],
    paths: [
      { from: 'COMP', to: 'CUSA' },
      { from: 'COMP', to: 'CUSL' },
      { from: 'LIKE', to: 'CUSA' },
      { from: 'LIKE', to: 'CUSL' },
      { from: 'CUSA', to: 'CUSL' },
    ],
  };

  describe.each(ENGINES)('simple model, %s', (engine) => {
    it('reproduces the reliability, validity and loading values of chapter 4', async () => {
      const r = await estimate(engine, data, simple, options('path'));
      expect(r.n).toBe(344);
      const c = checks(r);
      // Section 4.6, Fig. 4.5: "rhoA values of 0.832 (COMP), 0.839 (CUSL), and 0.836 (LIKE) ... Cronbach's alpha (0.776 for COMP,
      // 0.831 for CUSL, and 0.831 for LIKE) and the composite reliability rhoc (0.865 for COMP, 0.899 for CUSL, and 0.899 for LIKE)";
      // Fig. 4.7: "the square roots of the AVEs ... COMP (0.825), CUSL (0.865), and LIKE (0.864)".
      c.quality({
        COMP: { alpha: 0.776, rhoA: 0.832, rhoC: 0.865, sqrtAve: 0.825 },
        CUSL: { alpha: 0.831, rhoA: 0.839, rhoC: 0.899, sqrtAve: 0.865 },
        LIKE: { alpha: 0.831, rhoA: 0.836, rhoC: 0.899, sqrtAve: 0.864 },
      });
      // Fig. 4.7: COMP's correlations "0.645, 0.436, and 0.450" with LIKE, CUSA and CUSL.
      c.cor({ 'COMP ~ LIKE': 0.645, 'COMP ~ CUSA': 0.436, 'COMP ~ CUSL': 0.45 });
      // Section 4.6: "comp_2 (loading, 0.798) ... cusl_2 (loading, 0.917)".
      c.loadings({ comp_2: 0.798, cusl_2: 0.917 });
    }, 600_000);

    // The book specifies the constructs as seminr Mode A composites (composite(), mode_A by
    // default) and reports α, ρA, ρC and the AVE for them: drawn as composites with Mode A
    // weights, every engine reports the printed values (cSEM itself gives ρA = 1 and no α, ρC
    // or AVE for composites by default; the bridge computes them).
    it('reports the reliabilities of the constructs drawn as Mode A composites, as the book does', async () => {
      const composites: ModelSpec = {
        ...simple,
        constructs: simple.constructs.map((k) => ({ ...k, type: 'composite' as const })),
      };
      const r = await estimate(engine, data, composites, options('path'));
      checks(r).quality({
        COMP: { alpha: 0.776, rhoA: 0.832, rhoC: 0.865, sqrtAve: 0.825 },
        CUSL: { alpha: 0.831, rhoA: 0.839, rhoC: 0.899, sqrtAve: 0.865 },
        LIKE: { alpha: 0.831, rhoA: 0.836, rhoC: 0.899, sqrtAve: 0.864 },
      });
    }, 600_000);
  });

  // Chapters 5-6: the extended model (Fig. 5.3), the app's "Corporate reputation (PLS-SEM primer)" example.
  describe.each(ENGINES)('extended model, %s', (engine) => {
    it('reproduces the path coefficients, R², total effects and f² of chapter 6', async () => {
      const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-corprep')!;
      const spec = toSpec(exampleModel(ex));
      expect(spec.constructs.filter((k) => k.mode === 'B').map((k) => k.name)).toEqual([
        'QUAL',
        'PERF',
        'CSOR',
        'ATTR',
      ]);
      const r = await estimate(engine, data, spec, options('path'));
      expect(r.n).toBe(344);
      const c = checks(r);
      // Section 6.6, Fig. 6.5 (original estimates named in the text) and section 7.6 (COMP -> CUSL 0.006, LIKE -> CUSL 0.344).
      c.paths({
        'QUAL -> COMP': 0.43,
        'QUAL -> LIKE': 0.38,
        'CSOR -> COMP': 0.059,
        'CSOR -> LIKE': 0.178,
        'LIKE -> CUSA': 0.436,
        'LIKE -> CUSL': 0.344,
        'CUSA -> CUSL': 0.505,
        'COMP -> CUSL': 0.006,
      });
      // Fig. 6.7: "The R2 values of COMP (0.631), CUSL (0.562), and LIKE (0.558) ... CUSA (0.292)".
      c.r2({ COMP: 0.631, CUSL: 0.562, LIKE: 0.558, CUSA: 0.292 });
      // Fig. 6.6: "QUAL has the strongest total effect on CUSL (0.248), followed by CSOR (0.105), ATTR (0.101), and PERF (0.089)".
      c.total({
        'QUAL -> CUSL': 0.248,
        'CSOR -> CUSL': 0.105,
        'ATTR -> CUSL': 0.101,
        'PERF -> CUSL': 0.089,
      });
      // Fig. 6.8: "LIKE has a medium effect size of 0.159 on CUSA and of 0.138 on CUSL ... COMP has no effect on CUSA (0.018) or CUSL (0.000)".
      c.fSquare({
        'LIKE -> CUSA': 0.159,
        'LIKE -> CUSL': 0.138,
        'COMP -> CUSA': 0.018,
        'COMP -> CUSL': 0.0,
      });
    }, 600_000);
  });

  // Chapter 8: the extended model with switching costs (SC, four reflective items) moderating CUSA -> CUSL, the
  // interaction term built by the two-stage approach (section 8.7).
  describe.each(ENGINES)('moderated model, %s', (engine) => {
    it('reproduces the simple effect, the interaction effect and SC’s HTMT values of chapter 8', async () => {
      const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-corprep')!;
      const base = toSpec(exampleModel(ex));
      const spec: ModelSpec = {
        ...base,
        constructs: [
          ...base.constructs,
          {
            name: 'SC',
            type: 'composite',
            mode: 'A',
            indicators: ['switch_1', 'switch_2', 'switch_3', 'switch_4'],
          },
        ],
        paths: [...base.paths, { from: 'SC', to: 'CUSL' }],
        moderations: [{ from: 'CUSA', moderator: 'SC', to: 'CUSL', method: 'two_stage' }],
      };
      const r = await estimate(engine, data, spec, options('path'));
      expect(r.n).toBe(344);
      const c = checks(r);
      // Section 8.7: "the interaction term (CUSA*SC) has a negative effect on CUSL of −0.071, whereas the simple
      // effect of CUSA on CUSL is 0.467".
      const m = r.moderations.find((x) => x.from === 'CUSA' && x.moderator === 'SC');
      expect(m, 'the CUSA × SC term').toBeDefined();
      const int = r.pathCoef[m!.construct][c.at('CUSL')];
      if (engine === 'cSEM') {
        // cSEM has no two-stage approach: it forms the product of the construct scores within its own
        // estimation, and says so; its simple effect is .465 and the interaction −.0715 (−.072), not the two-stage
        // .467 and −.071.
        expect(m!.method).toBe('csem_scores');
        expect(r.pathCoef[c.at('CUSA')][c.at('CUSL')]).toBeCloseTo(0.4652, 4);
        expect(int).toBeCloseTo(-0.0715, 4);
      } else {
        expect(m!.method ?? 'two_stage').toBe('two_stage');
        c.paths({ 'CUSA -> CUSL': 0.467 });
        printed(int, -0.071, 'CUSA × SC -> CUSL');
      }
      // "SC exhibits increased HTMT values only with COMP (0.850) and LIKE (0.802)".
      const htmt = (a: string, b: string) => {
        const [i, j] = [c.at(a), c.at(b)];
        return i > j ? r.htmt[i][j] : r.htmt[j][i];
      };
      printed(htmt('SC', 'COMP'), 0.85, 'HTMT SC, COMP');
      printed(htmt('SC', 'LIKE'), 0.802, 'HTMT SC, LIKE');
    }, 600_000);
  });

  // Chapter 6, section 6.6 (model comparisons): the extended model (Model 1) against two alternatives,
  // Model 2 adding QUAL, PERF, CSOR and ATTR -> CUSA, Model 3 adding them -> CUSA and -> CUSL too:
  // "BIC values ... for CUSA ... Model 1 (-102.206), Model 2 (-93.965), and Model 3 (-97.401)" and
  // "BIC-based Akaike weights for Model 1 (0.904), Model 2 (0.015), and Model 3 (0.082)".
  // seminr has no model-selection criteria; the app's comparison card computes them with cSEM.
  it('model comparison (ch. 6): BIC of CUSA and its Akaike weights for three models', async () => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-corprep')!;
    const model1 = toSpec(exampleModel(ex));
    const antecedents = ['QUAL', 'PERF', 'CSOR', 'ATTR'];
    const model2: ModelSpec = {
      ...model1,
      paths: [...model1.paths, ...antecedents.map((from) => ({ from, to: 'CUSA' }))],
    };
    const model3: ModelSpec = {
      ...model2,
      paths: [...model2.paths, ...antecedents.map((from) => ({ from, to: 'CUSL' }))],
    };
    const r = await compareR(data, model1, model2, options('path'), 1, [model3]);
    const bic = (crit: { criterion: string; byConstruct: Record<string, number> }[]) =>
      crit.find((k) => k.criterion === 'BIC')!.byConstruct.CUSA;
    printed(bic(r.criteria), -102.206, 'BIC CUSA, Model 1');
    printed(bic(r.criteriaAlt), -93.965, 'BIC CUSA, Model 2');
    printed(bic(r.criteriaOthers[0]), -97.401, 'BIC CUSA, Model 3');
    const w = r.bicWeights.find((x) => x.construct === 'CUSA')!.weights;
    expect(w).toHaveLength(3);
    printed(w[0], 0.904, 'weight, Model 1');
    printed(w[1], 0.015, 'weight, Model 2');
    printed(w[2], 0.082, 'weight, Model 3');
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    // one CVPAT per alternative, each against Model 1
    expect(r.cvpatOthers).toHaveLength(1);
    expect(r.cvpatOthers[0].p).toBeGreaterThanOrEqual(0);
  }, 900_000);

  // Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 2, section on nonlinear
  // effects: the quadratic effect of CUSA on CUSL, two-stage and standardised, path weighting, mean
  // replacement: "CUSL = 0.467 · CUSA − 0.046 CUSA²" (Exhibit 2.23).
  describe.each(ENGINES)('quadratic effect, %s', (engine) => {
    it('reproduces the linear and quadratic effects of Advanced Issues chapter 2', async () => {
      const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-corprep')!;
      const base = toSpec(exampleModel(ex));
      const spec: ModelSpec = {
        ...base,
        moderations: [{ from: 'CUSA', moderator: 'CUSA', to: 'CUSL', method: 'two_stage' }],
      };
      const r = await estimate(engine, data, spec, options('path'));
      expect(r.n).toBe(344);
      const c = checks(r);
      const m = r.moderations.find((x) => x.from === 'CUSA' && x.moderator === 'CUSA');
      expect(m, 'the CUSA × CUSA term').toBeDefined();
      const quad = r.pathCoef[m!.construct][c.at('CUSL')];
      if (engine === 'cSEM') {
        // cSEM forms the square of the construct scores within its own estimation (no two-stage approach):
        // .4654 and −.0462, the quadratic effect as printed, the linear one .002 lower.
        expect(m!.method).toBe('csem_scores');
        expect(r.pathCoef[c.at('CUSA')][c.at('CUSL')]).toBeCloseTo(0.4654, 4);
        printed(quad, -0.046, 'CUSA² -> CUSL');
      } else {
        c.paths({ 'CUSA -> CUSL': 0.467 });
        printed(quad, -0.046, 'CUSA² -> CUSL');
      }
    }, 600_000);
  });

  // Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, ch. 2: corporate reputation (REPU) as a
  // higher-order construct of COMP and LIKE by repeated indicators, the factor weighting scheme (SmartPLS 3).
  describe.each(['seminr', 'cSEM'] as const)(
    'higher-order REPU (repeated indicators), %s',
    (engine) => {
      const hcm = (direction: 'reflective' | 'formative', mode: 'A' | 'B'): ModelSpec => {
        const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-corprep')!;
        const base = toSpec(exampleModel(ex));
        const antecedents = ['QUAL', 'PERF', 'CSOR', 'ATTR'];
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
            ...antecedents.map((f) => ({ from: f, to: 'REPU' })),
            // Exhibit 2.13: the antecedents' indirect paths via the dimensions (the formative set-up's total effects)
            ...(direction === 'formative'
              ? antecedents.flatMap((f) => [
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
      const opts = { ...options('factor'), hocApproach: 'repeated' as const };

      it('reflective-reflective (Exhibit 2.10): loadings on the dimensions, paths, R² and the dimensions’ quality', async () => {
        const r = await estimate(engine, data, hcm('reflective', 'A'), opts);
        expect(r.n).toBe(344);
        const c = checks(r);
        // "the HCM’s loadings are 0.914 for LIKE and 0.891 for COMP" (paths REPU -> dimension)
        c.paths({ 'REPU -> LIKE': 0.914, 'REPU -> COMP': 0.891 });
        for (const [k, v] of [
          ['LIKE', 0.914],
          ['COMP', 0.891],
        ] as const) {
          const h = r.higherOrder!.find((x) => r.constructs[x.component] === k)!;
          printed(h.loading, v, `loading of ${k}`);
        }
        expect(r.hasPath[c.at('REPU')][c.at('COMP')]).toBe(true);
        expect(r.hasPath[c.at('COMP')][c.at('REPU')]).toBe(false);
        // "QUAL (0.444) and PERF (0.228) ... CSOR (0.130) and ATTR (0.142) ... REPU ... CSUA (0.527), which is in turn
        // strongly related to CUSL (0.527) ... REPU and CUSL ... (0.308)"; R² 0.715, 0.277, 0.543.
        c.paths({
          'QUAL -> REPU': 0.444,
          'PERF -> REPU': 0.228,
          'CSOR -> REPU': 0.13,
          'ATTR -> REPU': 0.142,
          'REPU -> CUSA': 0.527,
          'CUSA -> CUSL': 0.527,
          'REPU -> CUSL': 0.308,
        });
        c.r2({ REPU: 0.715, CUSA: 0.277, CUSL: 0.543 });
        // LIKE: AVE 0.747, ρC 0.899, α 0.831; COMP: AVE 0.691, ρC 0.870, α 0.776; HTMT COMP-LIKE 0.780 (Exhibit 2.11).
        for (const [k, q] of [
          ['LIKE', { ave: 0.747, rhoC: 0.899, alpha: 0.831 }],
          ['COMP', { ave: 0.691, rhoC: 0.87, alpha: 0.776 }],
        ] as const) {
          const got = r.quality[c.at(k)];
          printed(got.ave, q.ave, `AVE ${k}`);
          printed(got.rhoC, q.rhoC, `ρC ${k}`);
          printed(got.alpha, q.alpha, `α ${k}`);
        }
        const [i, j] = [c.at('COMP'), c.at('LIKE')];
        printed(i > j ? r.htmt[i][j] : r.htmt[j][i], 0.78, 'HTMT COMP, LIKE');
      }, 600_000);

      it('reflective-formative, extended (Exhibits 2.13 and 2.14): total effects on REPU and the VIFs', async () => {
        const r = await estimate(engine, data, hcm('formative', 'A'), opts);
        const c = checks(r);
        // "the two LOCs have highly similar effects on REPU (0.522 for COMP and 0.583 for LIKE) ... QUAL has the
        // strongest effect (0.444), followed by PERF (0.227), ATTR (0.142), and CSOR (0.132)".
        c.total({
          'COMP -> REPU': 0.522,
          'LIKE -> REPU': 0.583,
          'QUAL -> REPU': 0.444,
          'PERF -> REPU': 0.227,
          'ATTR -> REPU': 0.142,
          'CSOR -> REPU': 0.132,
        });
        // "the VIF values of COMP (2.719) and LIKE (2.296) ... the VIF value of QUAL is relatively high (4.202)"
        for (const [k, v] of [
          ['COMP', 2.719],
          ['LIKE', 2.296],
          ['QUAL', 4.202],
        ] as const)
          printed(r.vifInner?.[c.at(k)][c.at('REPU')], v, `VIF ${k} -> REPU`);
      }, 600_000);
    },
  );

  it('the example as it opens (its own settings: seminr, path scheme, mean replacement) reproduces chapter 6', async () => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-corprep')!;
    example(ex.id, { title: ex.title, method: 'PLS-SEM', packages: ['seminr'], definition: ex });
    against({
      label:
        'Hair, Hult, Ringle, Sarstedt, Danks & Ray (2021), PLS-SEM Using R, chapter 6 (printed)',
      url: 'https://doi.org/10.1007/978-3-030-80519-7',
      level: 'published',
    });
    const st = { ...DEFAULT_SETTINGS, ...ex.settings };
    const r = await estimatePlsR(
      data,
      toSpec(exampleModel(ex)),
      {
        scheme: st.scheme,
        consistent: st.consistent,
        missing: st.missing,
        tolerance: 10 ** -st.stopExp,
        maxIter: st.maxIter,
      },
      st.plsPackage,
    );
    const c = checks(r);
    c.paths({
      'QUAL -> COMP': 0.43,
      'QUAL -> LIKE': 0.38,
      'CSOR -> COMP': 0.059,
      'CSOR -> LIKE': 0.178,
      'LIKE -> CUSA': 0.436,
      'LIKE -> CUSL': 0.344,
      'CUSA -> CUSL': 0.505,
      'COMP -> CUSL': 0.006,
    });
    c.r2({ COMP: 0.631, CUSL: 0.562, LIKE: 0.558, CUSA: 0.292 });
    c.total({
      'QUAL -> CUSL': 0.248,
      'CSOR -> CUSL': 0.105,
      'ATTR -> CUSL': 0.101,
      'PERF -> CUSL': 0.089,
    });
    c.fSquare({
      'LIKE -> CUSA': 0.159,
      'LIKE -> CUSL': 0.138,
      'COMP -> CUSA': 0.018,
      'COMP -> CUSL': 0.0,
    });
  }, 600_000);

  // Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 3: the IPMA of
  // the extended model for CUSL in SmartPLS 3, indicators rescaled from their 1-7 scale.
  // Exhibit 3.28: construct performances; Exhibit 3.30: importance and performance of QUAL's
  // indicators. Exhibit 3.28 prints QUAL's performance as 64.228: the converged estimate is
  // 64.226 in cSEM at every tolerance and convergence criterion, and from the printed rescaled
  // weights and indicator performances, so that one value is checked to ±.003.
  // Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 3, Exhibit 3.8:
  // SmartPLS 3's CTA-PLS of CSOR, PERF and QUAL (5000 samples, α = .10, Bonferroni within the
  // block). Its tetrad values use the covariances divided by N; its intervals are the bootstrap
  // mean ± z·SE (each printed CI adj. equals M ± z·SE, e.g. QUAL 4: .479 ± 2.808 × .143 =
  // [.079, .880]). SmartPLS picks its non-redundant tetrads by an undocumented rule, so the
  // values are compared on the tetrads both lists contain.
  it('reproduces SmartPLS’s tetrad values (Advanced Issues chapter 3, Exhibit 3.8)', async () => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-corprep')!;
    const spec = toSpec(exampleModel(ex));
    const r = await ctaR(data, spec, 'mean', {
      samples: 200,
      seed: 1,
      alpha: 0.1,
      covariance: 'ml',
      interval: 'mean',
    });
    expect(r.covariance).toBe('ml');
    const book: Record<string, number> = {
      'csor_1, csor_2, csor_3, csor_4': -0.148,
      'csor_1, csor_2, csor_4, csor_3': 0.078,
      'csor_1, csor_2, csor_3, csor_5': -0.002,
      'csor_1, csor_3, csor_5, csor_2': -0.101,
      'csor_1, csor_3, csor_4, csor_5': -0.012,
      'perf_1, perf_2, perf_3, perf_4': -0.073,
      'perf_1, perf_2, perf_4, perf_3': -0.038,
      'perf_1, perf_2, perf_3, perf_5': -0.019,
      'perf_1, perf_3, perf_5, perf_2': -0.032,
      'perf_1, perf_3, perf_4, perf_5': 0.091,
      'qual_1, qual_2, qual_3, qual_4': 0.159,
      'qual_1, qual_2, qual_4, qual_3': 0.223,
      'qual_1, qual_2, qual_3, qual_5': 0.483,
      'qual_1, qual_3, qual_5, qual_2': -0.346,
      'qual_1, qual_2, qual_3, qual_6': 0.384,
      'qual_1, qual_2, qual_3, qual_7': 0.266,
      'qual_1, qual_2, qual_3, qual_8': 0.116,
      'qual_1, qual_2, qual_5, qual_4': -0.027,
      'qual_1, qual_2, qual_7, qual_4': 0.163,
      'qual_1, qual_2, qual_8, qual_4': -0.274,
      'qual_1, qual_5, qual_6, qual_2': 0.137,
      'qual_1, qual_5, qual_7, qual_2': 0.087,
      'qual_1, qual_6, qual_8, qual_2': -0.172,
      'qual_1, qual_3, qual_7, qual_8': 0.05,
      'qual_1, qual_4, qual_6, qual_7': -0.123,
      'qual_1, qual_5, qual_6, qual_8': 0.054,
      'qual_1, qual_5, qual_7, qual_8': 0.077,
      'qual_2, qual_3, qual_6, qual_4': 0.248,
      'qual_2, qual_3, qual_5, qual_7': 0.484,
      'qual_2, qual_6, qual_7, qual_5': 0.095,
    };
    const all = r.blocks.flatMap((b) => b.tetrads);
    const shared = all.filter((t) => t.tetrad in book);
    expect(shared.length, 'tetrads in both lists').toBeGreaterThanOrEqual(5);
    for (const t of shared) printed(t.est, book[t.tetrad], t.tetrad);
    expect(r.blocks.map((b) => [b.construct, b.tetrads.length])).toEqual([
      ['QUAL', 20],
      ['PERF', 5],
      ['CSOR', 5],
    ]);
    // The interval as SmartPLS: symmetric about the bootstrap mean, half-width z(1 − α/(2m))·SE.
    for (const b of r.blocks) {
      const z = b.tetrads.length === 5 ? 2.3263 : 2.807;
      for (const t of b.tetrads) {
        expect((t.high - t.low) / 2, t.tetrad).toBeCloseTo(z * t.se, 2);
      }
    }
  }, 600_000);

  // Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 4: SmartPLS 3's
  // MICOM and permutation test of the extended model by service type (codes 1 and 2; 125 and 219
  // customers in seminr's corp_rep_data, whose code 1 the printed results take as group 1). The
  // deterministic columns: Exhibit 4.11 (original correlations c), Exhibit 4.12 (original mean and
  // variance differences) and Exhibit 4.14 (each group's path coefficients). SmartPLS replaces
  // missing values by each group's means, computes c on the pooled data standardised as a whole
  // and divides step 3's variances by n; cSEM's conventions give LIKE → CUSL .204 / .425 and the
  // variance differences .0035 larger.
  it('reproduces SmartPLS’s MICOM and group paths (Advanced Issues chapter 4)', async () => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-corprep')!;
    const spec = toSpec(exampleModel(ex));
    const cfg = { group: 'servicetype', approaches: ['Chin' as const], samples: 20, seed: 1 };
    const r = await groupsR(data, spec, options('path'), { ...cfg, convention: 'smartpls' });
    const g = (k: string) => r.groups.find((x) => x.group === k)!;
    expect([g('1').n, g('2').n]).toEqual([125, 219]);
    const path = (k: string, from: string, to: string) =>
      g(k).paths.find((p) => p.from === from && p.to === to)!.est;
    const exhibit414: [string, string, number, number][] = [
      ['ATTR', 'COMP', 0.163, 0.049],
      ['ATTR', 'LIKE', 0.245, 0.133],
      ['COMP', 'CUSA', 0.214, 0.108],
      ['COMP', 'CUSL', 0.136, -0.062],
      ['CSOR', 'COMP', -0.026, 0.091],
      ['CSOR', 'LIKE', 0.096, 0.199],
      ['CUSA', 'CUSL', 0.599, 0.44],
      ['LIKE', 'CUSA', 0.365, 0.476],
      ['LIKE', 'CUSL', 0.205, 0.424],
      ['PERF', 'COMP', 0.21, 0.305],
      ['PERF', 'LIKE', -0.002, 0.172],
      ['QUAL', 'COMP', 0.535, 0.418],
      ['QUAL', 'LIKE', 0.501, 0.336],
    ];
    for (const [from, to, a, b] of exhibit414) {
      printed(path('1', from, to), a, `${from} → ${to}, group 1`);
      printed(path('2', from, to), b, `${from} → ${to}, group 2`);
    }
    const exhibit411 = {
      ATTR: 0.993,
      COMP: 0.998,
      CSOR: 0.985,
      CUSL: 1,
      LIKE: 1,
      PERF: 0.979,
      QUAL: 0.961,
    };
    for (const [k, v] of Object.entries(exhibit411)) printed(r.micom.c[k], v, `c ${k}`);
    const mean = {
      ATTR: -0.064,
      COMP: 0.06,
      CSOR: 0.072,
      CUSA: -0.097,
      CUSL: -0.06,
      LIKE: -0.054,
      PERF: -0.023,
      QUAL: -0.01,
    };
    const variance = {
      ATTR: 0.19,
      COMP: 0.135,
      CSOR: -0.106,
      CUSA: 0.23,
      CUSL: -0.07,
      LIKE: 0.012,
      PERF: 0.038,
      QUAL: 0.154,
    };
    for (const [k, v] of Object.entries(mean)) printed(r.micom.mean.statistic[k], v, `mean ${k}`);
    for (const [k, v] of Object.entries(variance))
      printed(r.micom.variance.statistic[k], v, `variance ${k}`);
    expect(r.micom.runs).toBe(20);
    for (const p of Object.values(r.micom.cP)) expect(p).toBeGreaterThanOrEqual(0);
    // cSEM's conventions differ in the third decimal: the convention reaches R.
    const c = await groupsR(data, spec, options('path'), { ...cfg, convention: 'csem' });
    const like = c.groups.map(
      (x) => x.paths.find((p) => p.from === 'LIKE' && p.to === 'CUSL')!.est,
    );
    printed(like[0], 0.204, 'cSEM LIKE → CUSL, group 1');
    printed(like[1], 0.425, 'cSEM LIKE → CUSL, group 2');
    printed(c.micom.variance.statistic.QUAL, 0.158, 'cSEM variance QUAL');
  }, 900_000);

  // Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 5: FIMIX-PLS of
  // the extended model on the 336 cases left after casewise deletion. FIMIX starts at random, so
  // only the one-segment solution is deterministic: Exhibit 5.10's LnL −1,406.86 with 17 parameters
  // (13 paths and 4 residual variances) and its criteria, with the card's SmartPLS conventions;
  // Exhibit 5.15's full-data paths.
  it('reproduces the one-segment FIMIX-PLS fit and the full-data paths (Advanced Issues chapter 5)', async () => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-corprep')!;
    const spec = toSpec(exampleModel(ex));
    const casewise = { ...options('path'), missing: 'casewise' as const };
    const fx = { classes: [1], nrep: 1, seed: 1, intercepts: false };
    const r = await fimixR(data, spec, casewise, { ...fx, convention: 'smartpls' });
    expect(r.n).toBe(336);
    const one = r.models.find((m) => m.k === 1)!.criteria;
    expect(one.npar).toBe(17);
    const exhibit510 = {
      logLik: -1406.86,
      AIC: 2847.72,
      AIC3: 2864.72,
      AIC4: 2881.72,
      BIC: 2912.61,
      CAIC: 2929.61,
      MDL5: 3308.18,
    };
    for (const [k, v] of Object.entries(exhibit510)) {
      expect(one[k as keyof typeof exhibit510], k).toBeCloseTo(v, 1);
    }
    // flexmix's conventions: scores standardised with n − 1, error variances divided by n − p.
    const flexmix = await fimixR(data, spec, casewise, fx);
    expect(flexmix.models[0].criteria.logLik).toBeCloseTo(-1404.891, 2);
    const full = await estimate('cSEM', data, spec, casewise);
    expect(full.n).toBe(336);
    const at = (n: string) => full.constructs.indexOf(n);
    const exhibit515: [string, string, number][] = [
      ['ATTR', 'COMP', 0.085],
      ['ATTR', 'LIKE', 0.159],
      ['COMP', 'CUSA', 0.135],
      ['COMP', 'CUSL', 0.011],
      ['CSOR', 'COMP', 0.057],
      ['CSOR', 'LIKE', 0.19],
      ['CUSA', 'CUSL', 0.51],
      ['LIKE', 'CUSA', 0.445],
      ['LIKE', 'CUSL', 0.334],
      ['PERF', 'COMP', 0.295],
      ['PERF', 'LIKE', 0.116],
      ['QUAL', 'COMP', 0.431],
      ['QUAL', 'LIKE', 0.378],
    ];
    for (const [from, to, v] of exhibit515) {
      printed(full.pathCoef[at(from)][at(to)], v, `${from} → ${to}`);
    }
  }, 900_000);

  describe.each(['cSEM', 'built-in'] as const)('importance-performance map, %s', (engine) => {
    it('reproduces the construct and QUAL indicator IPMA of Advanced Issues chapter 3', async () => {
      const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-corprep')!;
      const spec = toSpec(exampleModel(ex));
      const io = { target: 'CUSL', rescale: true, min: 1, max: 7 };
      const r =
        engine === 'cSEM'
          ? await ipmaR(data, spec, options('path'), io)
          : ipma(data, spec, options('path'), io);
      const perf = (n: string) => r.constructs.find((c) => c.name === n)!.performance;
      const imp = (n: string) => r.constructs.find((c) => c.name === n)!.importance;
      printed(r.targetPerformance, 72.377, 'CUSL performance');
      const shown = {
        PERF: 63.616,
        CSOR: 49.445,
        ATTR: 60.969,
        COMP: 67.725,
        LIKE: 57.541,
        CUSA: 74.004,
      };
      for (const [k, v] of Object.entries(shown)) printed(perf(k), v, `${k} performance`);
      expect(Math.abs(perf('QUAL') - 64.228), 'QUAL performance').toBeLessThan(0.003);
      // Importance on CUSL (unstandardized total effects of the rescaled scores).
      for (const k of ['QUAL', 'PERF', 'CSOR', 'ATTR', 'COMP', 'LIKE', 'CUSA']) {
        expect(Number.isFinite(imp(k)), k).toBe(true);
      }
      const q = (i: number) => r.indicators.find((x) => x.name === `qual_${i}`)!;
      const importance = [0.051, 0.01, 0.025, -0.001, 0.039, 0.091, 0.052, 0.047];
      const performance = [67.539, 56.202, 68.023, 56.88, 66.86, 65.407, 56.638, 63.953];
      importance.forEach((v, i) => printed(q(i + 1).importance, v, `qual_${i + 1} importance`));
      performance.forEach((v, i) => printed(q(i + 1).performance, v, `qual_${i + 1} performance`));
      // SmartPLS warns about qual_4's weight of -0.005 (standardized); the app lists it too.
      expect(r.negativeWeights).toEqual(['qual_4']);
    }, 600_000);
  });
});

// Hair, Hult, Ringle & Sarstedt (2022), A Primer on PLS-SEM, 3rd ed. (SmartPLS 4), Exhibits 6.18 and 6.19: the
// extended corporate reputation model's path coefficients and total effects with bootstrap t values and 95% percentile
// intervals from 10,000 bootstrap samples. Both sides are random draws: a percentile limit of 10,000 draws has a Monte
// Carlo SD of about 0.027·SE (√(.025·.975/10⁴) over the normal density at z = 1.96, per unit of SE), so the limits
// must agree within 3·√2 of that plus the printed rounding; a t value's SE has a relative SD of 1/√(2·10⁴).
describe('Hair et al. (2022), Primer on PLS-SEM, 3rd ed.: bootstrap of the extended corporate reputation model', () => {
  it('path coefficients and total effects: t values and 95% percentile intervals of Exhibits 6.18 and 6.19', async () => {
    cite({
      label:
        'Hair, J. F., Hult, G. T. M., Ringle, C. M., & Sarstedt, M. (2022). A Primer on Partial Least Squares Structural Equation Modeling (PLS-SEM), 3rd ed. SAGE: Exhibits 6.18 and 6.19',
      url: 'https://search.worldcat.org/isbn/9781544396408',
    });
    const data = await load('seminr', 'corp_rep_data', [-99]);
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-corprep')!;
    const spec = toSpec(exampleModel(ex));
    const boot = { samples: 10_000, seed: 2022, confidence: 0.95, interval: 'percentile' as const };
    // The R card (seminr) and the built-in engine, each with its own random draws. seminr's bootstrap needs worker
    // processes, which R in the browser cannot start (the card says so): it runs in desktop R only.
    const runs: [string, ReturnType<typeof bootstrapPls>][] = [
      ['built-in', bootstrapPls(data, spec, options('path'), boot)],
    ];
    if (process.env.PS_NATIVE_R) {
      runs.push([
        'seminr',
        await bootstrapR(
          data,
          spec,
          { kind: 'plsBoot', pkg: 'seminr', options: options('path'), boot },
          () => '',
        ),
      ]);
    } else {
      await expect(
        bootstrapR(
          data,
          spec,
          { kind: 'plsBoot', pkg: 'seminr', options: options('path'), boot },
          () => '',
        ),
      ).rejects.toThrow(/worker processes/);
    }
    const exhibit618: Record<string, [number, number, number, number]> = {
      'ATTR:COMP': [0.086, 1.579, -0.019, 0.194],
      'ATTR:LIKE': [0.167, 2.666, 0.037, 0.284],
      'COMP:CUSA': [0.146, 2.173, 0.015, 0.275],
      'COMP:CUSL': [0.006, 0.103, -0.101, 0.113],
      'CSOR:COMP': [0.059, 1.086, -0.044, 0.169],
      'CSOR:LIKE': [0.178, 3.2, 0.067, 0.288],
      'CUSA:CUSL': [0.505, 11.96, 0.419, 0.583],
      'LIKE:CUSA': [0.436, 7.381, 0.316, 0.55],
      'LIKE:CUSL': [0.344, 6.207, 0.236, 0.454],
      'PERF:COMP': [0.295, 4.457, 0.168, 0.428],
      'PERF:LIKE': [0.117, 1.684, -0.013, 0.259],
      'QUAL:COMP': [0.43, 6.4, 0.3, 0.562],
      'QUAL:LIKE': [0.38, 5.834, 0.26, 0.515],
    };
    const exhibit619: Record<string, [number, number, number, number]> = {
      'ATTR:CUSA': [0.085, 2.817, 0.024, 0.144],
      'ATTR:CUSL': [0.101, 2.74, 0.026, 0.172],
      'CSOR:CUSA': [0.086, 3.142, 0.034, 0.143],
      'CSOR:CUSL': [0.105, 3.107, 0.042, 0.175],
      'PERF:CUSA': [0.094, 2.454, 0.021, 0.172],
      'PERF:CUSL': [0.089, 2.034, 0.005, 0.177],
      'QUAL:CUSA': [0.228, 6.189, 0.161, 0.306],
    };
    for (const [engine, r] of runs)
      for (const [group, table] of [
        ['path', exhibit618],
        ['total', exhibit619],
      ] as const) {
        for (const [k, [est, t, low, high]] of Object.entries(table)) {
          const s = r.stats.find((x) => x.key === `${group}:${k}`);
          if (!s) throw new Error(`${engine}: no bootstrap row ${group}:${k}`);
          const what = `${engine}: ${group} ${k.replace(':', ' → ')}`;
          near(`${what}: estimate`, s.original, est, 0.0005);
          near(`${what}: t`, s.t, t, 0.0005 + (3 * Math.SQRT2 * Math.abs(t)) / Math.sqrt(2e4), {
            monteCarlo: true,
          });
          const lim = 0.0005 + 3 * Math.SQRT2 * 0.027 * s.sd;
          near(`${what}: 2.5% limit`, s.ciLow, low, lim, { monteCarlo: true });
          near(`${what}: 97.5% limit`, s.ciHigh, high, lim, { monteCarlo: true });
        }
      }
  }, 1_800_000);
});

describe('Monecke & Leisch (2012), semPLS: ECSI on mobi', () => {
  // The app's "Mobile phone satisfaction (ECSI)" example (seminr's Mode A model), with the paper's centroid scheme.
  // seminr offers only the path and factorial schemes, so it is not run here.
  describe.each(ENGINES.filter((e) => e !== 'seminr'))('%s', (engine) => {
    it('reproduces the printed path coefficients and loadings (pp. 16-17)', async () => {
      const data = await load('seminr', 'mobi');
      const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-mobi')!;
      const spec = toSpec(exampleModel(ex));
      const r = await estimate(engine, data, spec, options('centroid'));
      expect(r.n).toBe(250);
      const c = checks(r);
      c.paths({
        'Image -> Expectation': 0.505,
        'Expectation -> Quality': 0.557,
        'Expectation -> Value': 0.051,
        'Quality -> Value': 0.557,
        'Image -> Satisfaction': 0.179,
        'Expectation -> Satisfaction': 0.064,
        'Quality -> Satisfaction': 0.513,
        'Value -> Satisfaction': 0.192,
        'Satisfaction -> Complaints': 0.526,
        'Image -> Loyalty': 0.195,
        'Satisfaction -> Loyalty': 0.483,
        'Complaints -> Loyalty': 0.071,
      });
      c.loadings({
        IMAG1: 0.743,
        IMAG2: 0.601,
        IMAG3: 0.578,
        IMAG4: 0.768,
        IMAG5: 0.744,
        CUEX1: 0.771,
        CUEX2: 0.687,
        CUEX3: 0.612,
        PERQ1: 0.803,
        PERQ2: 0.637,
        PERQ3: 0.784,
        PERQ4: 0.769,
        PERQ5: 0.756,
        PERQ6: 0.775,
        PERQ7: 0.779,
        PERV1: 0.904,
        PERV2: 0.938,
        CUSA1: 0.799,
        CUSA2: 0.846,
        CUSA3: 0.852,
        CUSCO: 1.0,
        CUSL1: 0.814,
        CUSL2: 0.219,
        CUSL3: 0.917,
      });
    }, 600_000);
  });
});
