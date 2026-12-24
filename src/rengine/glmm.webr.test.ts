// The GLMM card's negative binomial and zero-inflated negative binomial families against GLMMadaptive run natively
// (scripts/validation/glmm.R) on its vignette's simulated data: fixed effects, the zero part, the random-intercept
// variance, the dispersion and the log-likelihood. (Poisson, ZIP and binomial: examples mplus-ex6.6, ex6.7, glmmadaptive-cbpp.)
// Also a cross-level interaction term with uncorrelated random effects (R's ||) on a simulated binary outcome, by
// GLMMadaptive and by the card's other engine, lme4's glmer with the Laplace approximation.
// The glmmTMB engine: Brooks et al. (2017), The R Journal 9(2), the salamander model with zero inflation and a model
// for the dispersion (printed summary), and glmmTMB's own call on the same data for the other families.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { categoriesOf } from '../io';
import { cite, near, same } from '../validation/record';
import { rCall } from './bridge';
import { withR } from './runtime';
import { parseCsv } from '../engine/dataset';
import { glmmR, glmmRequest, type GlmmCoef, type GlmmFamily, type GlmmInput } from './glmm';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const FX = join(__dirname, '..', 'engine', '__fixtures__', 'glmm');
const data = parseCsv(readFileSync(join(FX, 'zinb.csv'), 'utf8')).dataset;
type Coef = { term: string; est: number; se: number };
const ref = JSON.parse(readFileSync(join(FX, 'reference.json'), 'utf8')) as Record<
  'negbin' | 'zinb' | 'uncorrelated' | 'laplace',
  {
    fixed: Coef[];
    zero: Coef[] | null;
    D: number;
    Ddiag: number[];
    logPhi: number;
    logLik: number;
    aic: number;
  }
>;
const refVersions = (
  JSON.parse(readFileSync(join(FX, 'reference.json'), 'utf8')) as { versions: { lme4: string } }
).versions;
/** GLMMadaptive's names as the card's. */
const term = (t: string) => (t === '(Intercept)' ? 'Intercept' : t.replace(':', ' × '));
const input = (family: GlmmFamily, outcome: string): GlmmInput => ({
  layout: 'long',
  outcome,
  cluster: 'id',
  occasions: [],
  times: [],
  predictors: ['female', 'time'],
  categorical: [],
  slopes: [],
  family,
  ziPredictors: family === 'zinb' ? ['female'] : [],
  ziRandom: false,
  quadrature: 11,
  robust: false,
});

describe('GLMM card (GLMMadaptive)', () => {
  it.each([
    ['negbin', 'negative binomial', 'nb'],
    ['zinb', 'zero-inflated negative binomial', 'y'],
  ] as const)(
    '%s: the %s model equals GLMMadaptive natively',
    async (family, _what, outcome) => {
      const r = await glmmR(data, input(family, outcome));
      const want = ref[family];
      expect(r.converged).toBe(true);
      expect([r.n, r.clusters]).toEqual([800, 100]);
      for (const w of want.fixed) {
        const mine = r.fixed.find((f) => f.term === term(w.term));
        expect(mine, `${w.term} (have ${r.fixed.map((f) => f.term).join(', ')})`).toBeTruthy();
        expect(mine!.est, w.term).toBeCloseTo(w.est, 5);
        expect(mine!.se, `SE of ${w.term}`).toBeCloseTo(w.se, 5);
      }
      if (want.zero)
        for (const w of want.zero) {
          const mine = r.zero?.find((f) => f.term === term(w.term));
          expect(mine, `zero part: ${w.term}`).toBeTruthy();
          expect(mine!.est, `zero part: ${w.term}`).toBeCloseTo(w.est, 5);
          expect(mine!.se, `zero part: SE of ${w.term}`).toBeCloseTo(w.se, 5);
        }
      else expect(r.zero ?? []).toEqual([]);
      expect(r.random[0].est, 'random-intercept variance').toBeCloseTo(want.D, 5);
      expect(r.logPhi!.est, 'log θ').toBeCloseTo(want.logPhi, 5);
      expect(r.logLik, 'log-likelihood').toBeCloseTo(want.logLik, 5);
      expect(r.aic, 'AIC').toBeCloseTo(want.aic, 4);
      expect(r.warnings, r.warnings.join(' | ')).toEqual([]);
    },
    900_000,
  );

  it('an interaction term and uncorrelated random effects equal GLMMadaptive natively', async () => {
    const slopes = parseCsv(readFileSync(join(FX, 'slopes.csv'), 'utf8')).dataset;
    const r = await glmmR(slopes, {
      ...input('binomial', 'y'),
      cluster: 'g',
      predictors: ['x', 'w'],
      interactions: [['x', 'w']],
      slopes: ['x'],
      uncorrelated: true,
    });
    const want = ref.uncorrelated;
    expect(r.converged).toBe(true);
    expect([r.n, r.clusters]).toEqual([1500, 60]);
    expect(r.fixed.map((f) => f.term)).toEqual(want.fixed.map((w) => term(w.term)));
    for (const w of want.fixed) {
      const mine = r.fixed.find((f) => f.term === term(w.term))!;
      expect(mine.est, w.term).toBeCloseTo(w.est, 5);
      expect(mine.se, `SE of ${w.term}`).toBeCloseTo(w.se, 5);
    }
    // (only the two variances: no covariance row)
    expect(r.random.map((x) => [x.a, x.b])).toEqual([
      ['Intercept', undefined],
      ['x', undefined],
    ]);
    r.random.forEach((x, i) => expect(x.est, `variance of ${x.a}`).toBeCloseTo(want.Ddiag[i], 5));
    expect(r.logLik, 'log-likelihood').toBeCloseTo(want.logLik, 5);
  }, 900_000);

  it('the Laplace engine equals lme4’s glmer natively, the random effects without standard errors', async () => {
    const slopes = parseCsv(readFileSync(join(FX, 'slopes.csv'), 'utf8')).dataset;
    const r = await glmmR(slopes, {
      ...input('binomial', 'y'),
      cluster: 'g',
      predictors: ['x', 'w'],
      interactions: [['x', 'w']],
      slopes: ['x'],
      uncorrelated: true,
      engine: 'glmer',
    });
    const want = ref.laplace;
    // (the reference is lme4 2.0-6, webR's; desktop R's lme4 2.1.0 lands up to 0.001 away on this model, so
    // another version is held to 2 decimals instead of 5)
    const digits = r.engine.version === refVersions.lme4 ? 5 : 2;
    expect(r.laplace).toBe(true);
    expect(r.converged).toBe(true);
    expect(r.engine.package).toBe('lme4');
    expect(r.fixed.map((f) => f.term)).toEqual(want.fixed.map((w) => term(w.term)));
    for (const w of want.fixed) {
      const mine = r.fixed.find((f) => f.term === term(w.term))!;
      expect(mine.est, w.term).toBeCloseTo(w.est, digits);
      expect(mine.se, `SE of ${w.term}`).toBeCloseTo(w.se, digits);
    }
    expect(r.random.map((x) => [x.a, x.b, x.se])).toEqual([
      ['Intercept', undefined, null],
      ['x', undefined, null],
    ]);
    r.random.forEach((x, i) =>
      expect(x.est, `variance of ${x.a}`).toBeCloseTo(want.Ddiag[i], digits),
    );
    expect(r.logLik, 'log-likelihood').toBeCloseTo(want.logLik, digits - 1);
    expect(r.aic, 'AIC').toBeCloseTo(want.aic, digits - 2);
  }, 900_000);

  it('a singular glmer fit is converged and flagged as singular, not as a failure to converge', async () => {
    // (every cluster has the same outcomes at the same x: the cluster variance is estimated at 0)
    const g: number[] = [];
    const x: number[] = [];
    const y: number[] = [];
    for (let c = 1; c <= 30; c++)
      [-1, -0.5, 0.5, 1].forEach((v, i) => {
        g.push(c);
        x.push(v);
        y.push(i % 2);
      });
    const flat = { names: ['g', 'x', 'y'], cols: [g, x, y].map((v) => Float64Array.from(v)) };
    const r = await glmmR(flat, {
      ...input('binomial', 'y'),
      cluster: 'g',
      predictors: ['x'],
      engine: 'glmer',
    });
    expect(r.converged).toBe(true);
    expect(r.singular).toBe(true);
    expect(r.random[0].est).toBeCloseTo(0, 6);
  }, 900_000);

  it('labels a text predictor’s dummies by its column and category, also when another column’s name is a prefix', async () => {
    const slopes = parseCsv(readFileSync(join(FX, 'slopes.csv'), 'utf8')).dataset;
    const x = slopes.cols[slopes.names.indexOf('x')];
    // w2: a text column (codes 1, 2: "low", "high") whose name starts with the numeric predictor w's
    const w2 = Float64Array.from(x, (v) => (v > 0 ? 2 : 1));
    const withText = {
      ...slopes,
      names: [...slopes.names, 'w2'],
      cols: [...slopes.cols, w2],
      categories: { w2: ['low', 'high'] },
    };
    const r = await glmmR(withText, {
      ...input('binomial', 'y'),
      cluster: 'g',
      predictors: ['w', 'w2', 'x'],
      categorical: ['w2'],
    });
    expect(r.fixed.map((f) => f.term)).toEqual(['Intercept', 'w', 'w2 = high', 'x']);
  }, 900_000);
});

/** glmmTMB's Salamanders (Price et al. 2016), as the app loads a package's dataset. */
async function salamanders(): Promise<Dataset> {
  const raw = await rCall<{
    names: string[];
    cols: (number | null)[][];
    levels?: Record<string, string[]>;
  }>('ps_dataset', { package: 'glmmTMB', name: 'Salamanders', na: [] }, 'glmmTMB');
  return {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    ...categoriesOf(raw.levels),
  };
}
const tmbInput = (over: Partial<GlmmInput>): GlmmInput => ({
  layout: 'long',
  outcome: 'count',
  cluster: 'site',
  occasions: [],
  times: [],
  predictors: ['mined'],
  categorical: ['mined'],
  slopes: [],
  family: 'zinb',
  ziPredictors: ['mined'],
  ziRandom: false,
  quadrature: 11,
  robust: false,
  engine: 'glmmTMB',
  ...over,
});

describe('Brooks et al. (2017): glmmTMB, the salamander model with zero inflation and a dispersion model', () => {
  beforeEach(() =>
    cite({
      label:
        'Brooks, M. E., Kristensen, K., van Benthem, K. J., Magnusson, A., Berg, C. W., Nielsen, A., Skaug, H. J., Mächler, M., & Bolker, B. M. (2017). glmmTMB balances speed and flexibility among packages for zero-inflated generalized linear mixed modeling. The R Journal, 9(2), 378-400: the summary of glmmTMB(count ~ mined + (1|site), zi = ~mined, disp = ~DOY, Salamanders, family = nbinom2)',
      url: 'https://dx.doi.org/10.32614/RJ-2017-066',
    }),
  );

  it('every printed number of the summary: fit, random-intercept variance, the three models’ coefficients', async () => {
    const d = await salamanders();
    const r = await glmmR(d, tmbInput({ dispPredictors: ['DOY'] }));
    expect(r.tmb).toBe(true);
    expect(r.converged).toBe(true);
    expect(r.engine.package).toBe('glmmTMB');
    same('observations', r.n, 644);
    same('sites', r.clusters, 23);
    // AIC 1735, BIC 1767, logLik -861, deviance 1721, df.resid 637
    near('AIC', r.aic, 1735, 0.5);
    near('BIC', r.bic, 1767, 0.5);
    near('log-likelihood', r.logLik, -861, 0.5);
    same('residual df', r.n - r.npar, 637);
    near('site variance', r.random[0].est, 0.134, 0.0005);
    const check = (tab: GlmmCoef[] | undefined, want: [string, number, number][], dp: number) =>
      want.forEach(([term, est, se]) => {
        const c = tab!.find((x) => x.term === term)!;
        near(`${term}`, c.est, est, 0.5 * 10 ** -dp + 1e-9);
        near(`SE of ${term}`, c.se, se, 0.5 * 10 ** -dp + 1e-9);
      });
    check(
      r.fixed,
      [
        ['Intercept', -0.54, 0.376],
        ['mined = no', 1.424, 0.365],
      ],
      3,
    );
    check(
      r.zero,
      [
        ['Intercept', 0.256, 0.487],
        ['mined = no', -2.244, 0.745],
      ],
      3,
    );
    check(
      r.dispersion,
      [
        ['Intercept', 0.0278, 0.3177],
        ['DOY', -0.3947, 0.1537],
      ],
      4,
    );
    expect(r.logPhi).toBeUndefined();
  }, 900_000);
});

describe('GLMM card (glmmTMB): the other families equal glmmTMB’s own call', () => {
  it.each([
    ['negbin', 'nbinom2', '', 'count ~ mined + cover + (1 | site)'],
    ['zip', 'poisson', 'mined', 'count ~ mined + cover + (1 + cover | site)'],
    ['poisson', 'poisson', '', 'count ~ mined + cover + (1 | site) + (0 + cover | site)'],
    ['nbinom1', 'nbinom1', '', 'count ~ mined + cover + (1 | site)'],
  ] as const)(
    '%s',
    async (family, fam, zi, formula) => {
      const d = await salamanders();
      const r = await glmmR(
        d,
        tmbInput({
          family,
          predictors: ['mined', 'cover'],
          slopes: family === 'zip' || family === 'poisson' ? ['cover'] : [],
          uncorrelated: family === 'poisson' || undefined,
          ziPredictors: zi ? [zi] : [],
        }),
      );
      const ref = JSON.parse(
        await withR(['jsonlite', 'glmmTMB'], {}, async (webR) =>
          webR.evalRString(
            `suppressPackageStartupMessages(library(glmmTMB))
           data(Salamanders, package = "glmmTMB")
           f <- glmmTMB(${formula}, data = Salamanders, family = ${fam}()${zi ? `, ziformula = ~ ${zi}` : ''})
           as.character(jsonlite::toJSON(list(b = unname(fixef(f)$cond), zi = unname(fixef(f)$zi),
             se = unname(sqrt(diag(vcov(f)$cond))), ll = as.numeric(logLik(f)),
             disp = if (${fam === 'poisson' ? 'FALSE' : 'TRUE'}) unname(fixef(f)$disp) else NULL), digits = NA))`,
          ),
        ),
      ) as { b: number[]; zi: number[]; se: number[]; ll: number; disp?: number[] };
      r.fixed.forEach((c, i) => {
        expect(c.est, c.term).toBeCloseTo(ref.b[i], 6);
        // (SEs to 5 decimals: the ZIP model's random slope is close to singular, and its Hessian moves by a few 1e-6
        // with the last digits of the data as they reach R)
        expect(c.se, `SE of ${c.term}`).toBeCloseTo(ref.se[i], 5);
      });
      if (zi) r.zero!.forEach((c, i) => expect(c.est, `zero ${c.term}`).toBeCloseTo(ref.zi[i], 6));
      expect(r.logLik).toBeCloseTo(ref.ll, 6);
      if (family !== 'zip' && family !== 'poisson') {
        expect(r.logPhi!.est).toBeCloseTo(ref.disp![0], 6);
      }
      // (uncorrelated: two variances, no covariance)
      expect(r.random.some((x) => x.b)).toBe(family === 'zip');
    },
    900_000,
  );

  // (Conway–Maxwell–Poisson is slow to fit; its fastest salamander model here is species × mining)
  it('compois', async () => {
    const d = await salamanders();
    const r = await glmmR(
      d,
      tmbInput({
        family: 'compois',
        predictors: ['spp', 'mined'],
        categorical: ['spp', 'mined'],
        interactions: [['spp', 'mined']],
        ziPredictors: [],
      }),
    );
    const ref = JSON.parse(
      await withR(['jsonlite', 'glmmTMB'], {}, async (webR) =>
        webR.evalRString(
          `suppressPackageStartupMessages(library(glmmTMB))
           data(Salamanders, package = "glmmTMB")
           f <- glmmTMB(count ~ spp * mined + (1 | site), data = Salamanders, family = compois())
           as.character(jsonlite::toJSON(list(b = unname(fixef(f)$cond), se = unname(sqrt(diag(vcov(f)$cond))),
             ll = as.numeric(logLik(f)), disp = unname(fixef(f)$disp)), digits = NA))`,
        ),
      ),
    ) as { b: number[]; se: number[]; ll: number; disp: number[] };
    expect(r.fixed.length).toBe(ref.b.length);
    r.fixed.forEach((c, i) => {
      expect(c.est, c.term).toBeCloseTo(ref.b[i], 5);
      expect(c.se, `SE of ${c.term}`).toBeCloseTo(ref.se[i], 4);
    });
    expect(r.logLik).toBeCloseTo(ref.ll, 5);
    expect(r.logPhi!.est).toBeCloseTo(ref.disp[0], 5);
  }, 1_800_000);

  it('refuses glmmTMB with wide data or robust standard errors, and a dispersion model elsewhere', async () => {
    const d = await salamanders();
    await expect(glmmR(d, tmbInput({ robust: true }))).rejects.toThrow(
      'without robust standard errors',
    );
    // (the request sends a dispersion model only with glmmTMB; R refuses one with another engine)
    expect(
      glmmRequest(d, tmbInput({ engine: undefined, dispPredictors: ['DOY'] })),
    ).not.toHaveProperty('dispPredictors');
    await expect(
      rCall(
        'ps_glmm',
        { ...glmmRequest(d, tmbInput({ engine: undefined })), dispPredictors: ['DOY'] },
        'GLMMadaptive',
      ),
    ).rejects.toThrow('A model for the dispersion is available with glmmTMB');
    const pois = await glmmR(
      d,
      tmbInput({ family: 'poisson', ziPredictors: [], dispPredictors: ['DOY'] }),
    );
    expect(pois.dispersion).toBeUndefined();
  }, 900_000);
});

describe('Brooks et al. (2017): the AIC table of the salamander models', () => {
  beforeEach(() =>
    cite({
      label:
        'Brooks, M. E., Kristensen, K., van Benthem, K. J., Magnusson, A., Berg, C. W., Nielsen, A., Skaug, H. J., Mächler, M., & Bolker, B. M. (2017). glmmTMB balances speed and flexibility among packages for zero-inflated generalized linear mixed modeling. The R Journal, 9(2), 378-400: the AICtab of the species × mining models (cmpm2, nbm2, nbdm2, zinbm3, pm0)',
      url: 'https://dx.doi.org/10.32614/RJ-2017-066',
    }),
  );

  it('Conway–Maxwell–Poisson, Poisson, negative binomial, with a dispersion model and zero-inflated with interactions in both parts', async () => {
    const d = await salamanders();
    const both = { predictors: ['spp', 'mined'], categorical: ['spp', 'mined'] };
    const sxm = [['spp', 'mined']];
    // pm0: count ~ spp + (1|site), poisson
    const pm0 = await glmmR(
      d,
      tmbInput({ family: 'poisson', predictors: ['spp'], categorical: ['spp'], ziPredictors: [] }),
    );
    // nbm2: count ~ spp * mined + (1|site), nbinom2
    const nbm2 = await glmmR(
      d,
      tmbInput({ family: 'negbin', ...both, interactions: sxm, ziPredictors: [] }),
    );
    // nbdm2: as nbm2 with disp = ~DOY
    const nbdm2 = await glmmR(
      d,
      tmbInput({
        family: 'negbin',
        ...both,
        interactions: sxm,
        ziPredictors: [],
        dispPredictors: ['DOY'],
      }),
    );
    // zinbm3: count ~ spp * mined + (1|site), zi = ~spp * mined, nbinom2
    const zinbm3 = await glmmR(
      d,
      tmbInput({
        family: 'zinb',
        ...both,
        interactions: sxm,
        ziPredictors: ['spp', 'mined'],
        ziInteractions: sxm,
      }),
    );
    // cmpm2: count ~ spp * mined + (1|site), compois (the best model)
    const cmpm2 = await glmmR(
      d,
      tmbInput({ family: 'compois', ...both, interactions: sxm, ziPredictors: [] }),
    );
    same('df of cmpm2', cmpm2.npar, 16);
    near('dAIC nbm2', nbm2.aic - cmpm2.aic, 0.48, 0.005);
    near('dAIC nbdm2', nbdm2.aic - cmpm2.aic, 1.99, 0.005);
    near('dAIC zinbm3', zinbm3.aic - cmpm2.aic, 6.8, 0.005);
    near('dAIC pm0', pm0.aic - cmpm2.aic, 330, 0.5);
    // df as printed: 8, 16, 17, 30
    same('df of pm0', pm0.npar, 8);
    same('df of nbm2', nbm2.npar, 16);
    same('df of nbdm2', nbdm2.npar, 17);
    same('df of zinbm3', zinbm3.npar, 30);
    // the interaction's coefficients are labelled by their dummies, in both parts
    expect(nbm2.fixed.some((c) => /^spp = \S+ × mined = no$/.test(c.term))).toBe(true);
    expect(zinbm3.zero!.some((c) => /^spp = \S+ × mined = no$/.test(c.term))).toBe(true);
  }, 1_800_000);
});
