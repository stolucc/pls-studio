// The GLMM card's negative binomial and zero-inflated negative binomial families against GLMMadaptive run natively
// (scripts/validation/glmm.R) on its vignette's simulated data: fixed effects, the zero part, the random-intercept
// variance, the dispersion and the log-likelihood. (Poisson, ZIP and binomial: examples mplus-ex6.6, ex6.7, glmmadaptive-cbpp.)
// Also a cross-level interaction term with uncorrelated random effects (R's ||) on a simulated binary outcome, by
// GLMMadaptive and by the card's other engine, lme4's glmer with the Laplace approximation.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { glmmR, type GlmmFamily, type GlmmInput } from './glmm';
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
