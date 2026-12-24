import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import { glmmRequest } from '../rengine/glmm';
import { glmmAnalysis as glmm, type GlmmOptions } from './glmm';
import type { AnalysisCtx } from './types';

const col = (...v: number[]) => Float64Array.from(v);
const data = {
  names: ['y', 'g', 'x', 'u1', 'u2', 'n'],
  cols: [col(0, 1, 2), col(1, 1, 2), col(0.5, 1, 2), col(0, 1, 3), col(2, 0, 1), col(3, 3, 3)],
};
const ctx: AnalysisCtx = {
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
};
const long = (o: Partial<GlmmOptions> = {}): GlmmOptions => ({
  ...glmm.defaults(ctx),
  outcome: 'y',
  cluster: 'g',
  predictors: ['x'],
  ...o,
});

describe('the GLMM card', () => {
  it('reads options from files, keeping only what fits', () => {
    expect(
      glmm.parseOptions({
        outcome: 'y',
        cluster: 'g',
        predictors: ['x'],
        slopes: ['x', 'time', 'z'],
        family: 'gamma',
        quadrature: 99,
        ziRandom: 'yes',
      }),
    ).toEqual({
      layout: 'long',
      outcome: 'y',
      cluster: 'g',
      occasions: [],
      times: [],
      predictors: ['x'],
      categorical: [],
      slopes: ['x'],
      family: 'poisson',
      ziPredictors: [],
      ziRandom: false,
      quadrature: 51,
      robust: false,
    });
    expect(
      glmm.parseOptions({
        layout: 'wide',
        occasions: ['u1', 'u2'],
        times: [0, 'a', 1],
        slopes: ['time'],
        family: 'zip',
        ziPredictors: ['time'],
        ziRandom: true,
        robust: true,
      }),
    ).toMatchObject({
      layout: 'wide',
      occasions: ['u1', 'u2'],
      times: [0, 1],
      slopes: ['time'],
      family: 'zip',
      ziPredictors: ['time'],
      ziRandom: true,
      robust: true,
    });
    expect(glmm.parseOptions('x')).toBeNull();
  });

  it('says why it cannot run', () => {
    expect(glmm.blocked(long({ outcome: '' }), ctx)).toBe(
      'Choose the outcome and the cluster column.',
    );
    expect(glmm.blocked(long({ predictors: ['g'] }), ctx)).toContain('different columns');
    expect(glmm.blocked(long({ categorical: ['x'], slopes: ['x'] }), ctx)).toBe(
      'A random slope needs a numeric predictor.',
    );
    expect(glmm.blocked(long({ predictors: ['zz'] }), ctx)).toBe('Not in the data: zz.');
    expect(glmm.blocked(long(), ctx)).toBeNull();
    const wide = long({ layout: 'wide', occasions: ['u1', 'u2'], predictors: [] });
    expect(glmm.blocked({ ...wide, occasions: ['u1'] }, ctx)).toBe(
      'Choose at least two occasions.',
    );
    expect(glmm.blocked({ ...wide, times: [0, 1, 2] }, ctx)).toBe(
      'Give one time score per occasion.',
    );
    expect(glmm.blocked(wide, ctx)).toBeNull();
  });

  it('sends R the model’s columns and only the options of its family and layout', () => {
    const r = glmmRequest(
      data,
      long({
        family: 'binomial',
        trials: 'n',
        ziPredictors: ['x'],
        ziRandom: true,
        categorical: ['x', 'q'],
      }),
    );
    expect(r).toMatchObject({
      kind: 'glmm',
      layout: 'long',
      outcome: 'y',
      cluster: 'g',
      trials: 'n',
      categorical: ['x'],
      data: { names: ['y', 'g', 'x', 'n'] },
    });
    expect(r).not.toHaveProperty('ziPredictors');
    const w = glmmRequest(
      data,
      long({
        layout: 'wide',
        occasions: ['u1', 'u2'],
        predictors: [],
        family: 'zip',
        ziPredictors: ['time'],
        ziRandom: true,
        trials: 'n',
      }),
    );
    expect(w).toMatchObject({
      layout: 'wide',
      occasions: ['u1', 'u2'],
      times: [0, 1],
      ziPredictors: ['time'],
      ziRandom: true,
      data: { names: ['u1', 'u2'] },
    });
    expect(w).not.toHaveProperty('outcome');
    expect(glmm.fingerprint(long(), ctx)).not.toBe(glmm.fingerprint(long({ predictors: [] }), ctx));
  });
  it('keeps interaction terms of predictors (categorical ones too) and the uncorrelated option, and sends them to R', () => {
    const o = glmm.parseOptions({
      outcome: 'y',
      cluster: 'g',
      predictors: ['x', 'u1', 'u2'],
      categorical: ['u2'],
      slopes: ['x'],
      interactions: [['x', 'u1'], ['x', 'u2'], ['x'], ['x', 'x'], ['x', 'zz'], 'x'],
      uncorrelated: true,
    })!;
    expect(o.interactions).toEqual([
      ['x', 'u1'],
      ['x', 'u2'],
    ]);
    expect(o.uncorrelated).toBe(true);
    expect(glmm.parseOptions({ outcome: 'y', cluster: 'g', predictors: ['x'] })).not.toHaveProperty(
      'interactions',
    );
    expect(
      glmm.parseOptions({ layout: 'wide', predictors: ['x', 'u1'], interactions: [['x', 'u1']] }),
    ).not.toHaveProperty('interactions');
    expect(glmmRequest(data, o)).toMatchObject({
      interactions: [
        ['x', 'u1'],
        ['x', 'u2'],
      ],
      uncorrelated: true,
    });
    const plain = glmmRequest(data, long());
    expect(plain).not.toHaveProperty('interactions');
    expect(plain).not.toHaveProperty('uncorrelated');
    expect(glmm.fingerprint(o, ctx)).toBe(glmm.fingerprint(o, ctx));
    const wide = long({
      layout: 'wide',
      occasions: ['u1', 'u2'],
      predictors: [],
      slopes: ['time'],
      integration: 'mplus',
      uncorrelated: true,
    });
    expect(glmm.blocked(wide, ctx)).toContain('correlated');
  });
  it('lme4’s glmer: quadrature points kept from 2 to 25, sent only to glmer, refused with random slopes', () => {
    const raw = {
      outcome: 'y',
      cluster: 'g',
      predictors: ['x'],
      family: 'binomial',
      engine: 'glmer',
    };
    expect(glmm.parseOptions(raw)).not.toHaveProperty('glmerPoints');
    const o5 = glmm.parseOptions({ ...raw, glmerPoints: 5 })!;
    expect(o5.glmerPoints).toBe(5);
    expect(glmmRequest(data, o5)).toMatchObject({ engine: 'glmer', glmerPoints: 5 });
    expect(glmm.parseOptions({ ...raw, glmerPoints: 99 })!.glmerPoints).toBe(25);
    // a saved card without the option (or with 1 point) asks for the Laplace approximation, as before
    expect(glmmRequest(data, glmm.parseOptions({ ...raw, glmerPoints: 1 })!)).not.toHaveProperty(
      'glmerPoints',
    );
    // other engines never get it
    expect(glmm.parseOptions({ ...raw, engine: undefined, glmerPoints: 5 })).not.toHaveProperty(
      'glmerPoints',
    );
    expect(glmm.blocked({ ...o5, slopes: ['x'] }, ctx)).toMatch(/random intercept only/);
    expect(glmm.blocked({ ...o5, slopes: [] }, ctx)).toBeNull();
    // the points are part of the card's fingerprint
    expect(glmm.fingerprint!(o5, ctx)).not.toBe(glmm.fingerprint!({ ...o5, glmerPoints: 7 }, ctx));
  });
  it('fits by lme4’s Laplace approximation only for binomial and Poisson outcomes in long data, without robust SEs', () => {
    const o = glmm.parseOptions({
      outcome: 'y',
      cluster: 'g',
      predictors: ['x'],
      family: 'binomial',
      engine: 'glmer',
    })!;
    expect(o.engine).toBe('glmer');
    expect(glmmRequest(data, o)).toMatchObject({ engine: 'glmer' });
    expect(glmmRequest(data, long())).not.toHaveProperty('engine');
    expect(
      glmm.parseOptions({ outcome: 'y', cluster: 'g', family: 'negbin', engine: 'glmer' }),
    ).not.toHaveProperty('engine');
    expect(
      glmm.parseOptions({
        layout: 'wide',
        occasions: ['u1', 'u2'],
        family: 'poisson',
        engine: 'glmer',
      }),
    ).not.toHaveProperty('engine');
    expect(glmm.blocked(o, ctx)).toBeNull();
    expect(glmm.blocked({ ...o, robust: true }, ctx)).toContain('GLMMadaptive');
    expect(glmm.blocked({ ...o, family: 'zip' }, ctx)).toContain('binomial and Poisson');
    expect(glmm.fingerprint(o, ctx)).not.toBe(glmm.fingerprint({ ...o, engine: undefined }, ctx));
  });
  it('fits by glmmTMB in long data with every family, a dispersion model for the negative binomial only', () => {
    const o = glmm.parseOptions({
      outcome: 'y',
      cluster: 'g',
      predictors: ['x'],
      family: 'zinb',
      engine: 'glmmTMB',
      robust: true,
      dispPredictors: ['n', 'y', 'g', 'x'],
    })!;
    expect(o.engine).toBe('glmmTMB');
    expect(o.robust).toBe(false);
    // (the outcome and the clusters cannot predict the dispersion)
    expect(o.dispPredictors).toEqual(['n', 'x']);
    const req = glmmRequest(data, o);
    expect(req).toMatchObject({ engine: 'glmmTMB', dispPredictors: ['n', 'x'] });
    // a dispersion column outside the count part is read too
    expect(req.data.names).toContain('n');
    expect(glmmRequest(data, { ...o, family: 'poisson' })).not.toHaveProperty('dispPredictors');
    expect(glmmRequest(data, { ...o, engine: undefined })).not.toHaveProperty('dispPredictors');
    expect(glmmRequest(data, { ...o, categorical: ['n'] }).dispPredictors).toEqual(['x']);
    expect(
      glmm.parseOptions({ layout: 'wide', occasions: ['u1', 'u2'], engine: 'glmmTMB' }),
    ).not.toHaveProperty('engine');
    expect(glmm.blocked(o, ctx)).toBeNull();
    expect(glmm.blocked({ ...o, robust: true }, ctx)).toContain('GLMMadaptive');
    expect(glmm.blocked({ ...o, layout: 'wide', occasions: ['u1', 'u2'] }, ctx)).toContain(
      'glmmTMB is available with long data',
    );
    expect(glmm.fingerprint(o, ctx)).not.toBe(glmm.fingerprint({ ...o, engine: undefined }, ctx));
  });
});

describe('the GLMM card’s zero-part interactions', () => {
  it('keeps terms of the zero part’s predictors, only for zero-inflated families in long data, and sends them', () => {
    const raw = {
      outcome: 'y',
      cluster: 'g',
      predictors: ['x', 'u1', 'u2'],
      categorical: ['u2'],
      family: 'zinb',
      ziPredictors: ['x', 'u2'],
      ziInteractions: [['x', 'u2'], ['x', 'u1'], ['x'], ['u2', 'u2']],
    };
    const o = glmm.parseOptions(raw)!;
    expect(o.ziInteractions).toEqual([['x', 'u2']]);
    expect(glmmRequest(data, o)).toMatchObject({ ziInteractions: [['x', 'u2']] });
    expect(glmm.parseOptions({ ...raw, family: 'poisson' })).not.toHaveProperty('ziInteractions');
    expect(glmm.parseOptions({ ...raw, layout: 'wide' })).not.toHaveProperty('ziInteractions');
    expect(glmmRequest(data, { ...o, family: 'negbin' })).not.toHaveProperty('ziInteractions');
  });
});

describe('the GLMM card’s glmmTMB-only families', () => {
  it('nbinom1 and Conway–Maxwell–Poisson need glmmTMB: kept with it, Poisson otherwise; blocked with another engine', () => {
    const raw = { outcome: 'y', cluster: 'g', predictors: ['x'], family: 'compois' };
    expect(glmm.parseOptions({ ...raw, engine: 'glmmTMB' })!.family).toBe('compois');
    expect(glmm.parseOptions({ ...raw, family: 'nbinom1', engine: 'glmmTMB' })!.family).toBe(
      'nbinom1',
    );
    expect(glmm.parseOptions(raw)!.family).toBe('poisson');
    const o = glmm.parseOptions({ ...raw, engine: 'glmmTMB' })!;
    expect(glmm.blocked!({ ...o, engine: undefined }, ctx)).toMatch(/fitted by glmmTMB/);
    expect(glmmRequest(data, { ...o, dispPredictors: ['x'] })).toMatchObject({
      family: 'compois',
      dispPredictors: ['x'],
    });
  });
});
