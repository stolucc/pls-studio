// The Bollen (1989) examples: valid CB-SEM projects on the book's matrices
// (their fit is checked against native lavaan and the book in the webR test),
// and the single-indicator option they need: an estimated error variance.

import { describe, expect, it } from 'vitest';
import { estimateCb } from '../engine/cbsem';
import { hoelterCn, incrementalIndices } from '../components/results/CbTabs';
import {
  DEFAULT_SETTINGS,
  parseProject,
  serializeProject,
  toSpec,
  type ModelState,
} from '../model/project';
import { validateModel } from '../model/validate';
import {
  AIR_S,
  DEM_S,
  lowerToFull,
  makeAirQualityExample,
  makeCauseExample,
  makeDemocracyPanelExample,
  makeDemocracyCfaExample,
  makeMoraleExample,
  makeSesErrorExample,
  makeSesExample,
  makeSesGroupsExample,
  makeUnionExample,
  MORALE_GROUPS,
  SES_WHITES,
} from './bollen1989';

const every = {
  ses: makeSesExample(DEFAULT_SETTINGS),
  sesError: makeSesErrorExample(DEFAULT_SETTINGS),
  sesGroups: makeSesGroupsExample(DEFAULT_SETTINGS),
  morale: makeMoraleExample(DEFAULT_SETTINGS),
  demUncorrelated: makeDemocracyCfaExample(DEFAULT_SETTINGS, 'uncorrelated'),
  demCorrelated: makeDemocracyCfaExample(DEFAULT_SETTINGS, 'correlated'),
  air: makeAirQualityExample(DEFAULT_SETTINGS),
  causeMimic: makeCauseExample(DEFAULT_SETTINGS, 'mimic'),
  causeIndex: makeCauseExample(DEFAULT_SETTINGS, 'index'),
  causeReflective: makeCauseExample(DEFAULT_SETTINGS, 'reflective'),
  union: makeUnionExample(DEFAULT_SETTINGS),
};

describe('Bollen (1989) examples', () => {
  it('reads lower triangles as the book prints them', () => {
    expect(lowerToFull([1, 2, 3], 2)).toEqual([
      [1, 2],
      [2, 3],
    ]);
    expect(() => lowerToFull([1, 2], 2)).toThrow(/Expected 3/);
    expect(SES_WHITES[4][4]).toBe(452.711);
    expect(SES_WHITES[1][4]).toBe(3.84);
    expect(MORALE_GROUPS.map((g) => g.n)).toEqual([49, 57]);
    expect(MORALE_GROUPS[1].S[6][5]).toBe(4.146);
    expect(DEM_S[7][7]).toBeCloseTo(3.246 ** 2, 9);
    expect(AIR_S[3][2]).toBe(0.312);
  });
  it('every example is a valid CB-SEM project on a matrix, laid out, fitted with N − 1 by lavaan as the book', () => {
    for (const [k, ex] of Object.entries(every)) {
      expect(
        validateModel(ex.model, ex.data, ex.settings).filter((i) => i.level === 'error'),
        k,
      ).toEqual([]);
      expect(ex.settings, k).toMatchObject({ method: 'cbsem', estimator: 'ML', engine: 'r' });
      expect(ex.model.likelihood, k).toBe('wishart');
      expect(ex.info.kind).toBe('matrix');
      expect(
        new Set(ex.model.constructs.map((c) => `${c.x},${c.y}`)).size,
        `${k}: constructs overlap`,
      ).toBe(ex.model.constructs.length);
    }
    expect(every.sesGroups.data.moments!.groups!.map((g) => [g.label, g.n])).toEqual([
      ['Blacks', 368],
      ['Whites', 432],
    ]);
    expect(every.sesGroups.model.multigroup).toMatchObject({
      structural: ['regressions'],
      meanStructure: false,
    });
    expect(every.morale.model.multigroup).toMatchObject({ invariance: 'scalar' });
    expect(every.morale.data.moments!.groups!.every((g) => g.means?.length === 7)).toBe(true);
    // Loadings equal over the waves: the same three labels in both years.
    const labels = toSpec(every.demCorrelated.model).constructs.map((c) =>
      Object.values(c.loadingLabels ?? {}).sort(),
    );
    expect(labels).toEqual([
      ['l2', 'l3', 'l4'],
      ['l2', 'l3', 'l4'],
    ]);
    expect(
      every.demCorrelated.model.correlations!.filter((k) => k.kind === 'indicator'),
    ).toHaveLength(6);
    expect(
      (every.demUncorrelated.model.correlations ?? []).filter((k) => k.kind === 'indicator'),
    ).toHaveLength(0);
  });
  it('the exactly identified status model has its three disturbance covariances; the measurement-error one none; income and prestige covary', () => {
    const pairs = (ex: typeof every.ses) => {
      const nm = new Map(ex.model.constructs.map((c) => [c.id, c.name]));
      return ex.model
        .correlations!.filter((k) => k.kind === 'construct' && !k.zero)
        .map((k) => [nm.get(k.a), nm.get(k.b)].sort().join(' ~~ '))
        .sort();
    };
    expect(pairs(every.ses)).toEqual([
      'income ~~ prestige',
      'subjIncome ~~ subjPrestige',
      'subjIncome ~~ subjStatus',
      'subjPrestige ~~ subjStatus',
    ]);
    expect(pairs(every.sesError)).toEqual(['income ~~ prestige']);
  });
  it('the built-in engine reproduces the air-quality fit (one factor, the Wishart likelihood)', () => {
    const cb = estimateCb(every.air.data, toSpec(every.air.model), 'casewise', 'ML');
    expect(cb.fit.df).toBe(2);
    // (the Wishart likelihood, N − 1, as LISREL: the built-in engine applies it since 2026-12-20)
    expect(cb.fit.chisq).toBeCloseTo(16.039, 2);
  });
});

describe('cause indicators of status (Bollen 1989, Figures 7.6 and 9.1)', () => {
  it('income and prestige are cause indicators (observed boxes), a composite, or effect indicators', () => {
    const m = every.causeMimic.model;
    const subj = m.constructs.find((c) => c.name === 'Subjective status')!;
    const causes = m.constructs.filter((c) => c.covariate).map((c) => c.name);
    expect(causes).toEqual(['income', 'prestige']);
    expect(m.paths.filter((p) => p.to === subj.id)).toHaveLength(2);
    const obj = (ex: typeof every.causeIndex) =>
      ex.model.constructs.find((c) => c.name === 'Objective status')!;
    expect(obj(every.causeIndex)).toMatchObject({
      type: 'composite',
      indicators: ['income', 'prestige'],
    });
    expect(obj(every.causeReflective)).toMatchObject({ type: 'factor' });
  });
  it('the built-in engine gives Bollen’s χ² = 26.6 on 4 df for the MIMIC and the effect-indicator form', () => {
    for (const ex of [every.causeMimic, every.causeReflective]) {
      const cb = estimateCb(ex.data, toSpec(ex.model), 'casewise', 'ML');
      expect(cb.fit.df).toBe(4);
      // (the Wishart likelihood, N − 1, as lavaan's run of the example: 26.535, the book 26.6)
      expect(cb.fit.chisq).toBeCloseTo(26.535, 2);
    }
  });
});

describe('a single indicator with an estimated error variance', () => {
  const sesError = every.sesError;
  const withError = (m: ModelState) => m.constructs.filter((c) => c.freeError).map((c) => c.name);
  it('reaches lavaan, survives a save, and only where it applies', () => {
    expect(withError(sesError.model)).toEqual(['Subjective income', 'Subjective prestige']);
    expect(
      toSpec(sesError.model)
        .constructs.filter((c) => c.freeError)
        .map((c) => c.indicators[0]),
    ).toEqual(['subjIncome', 'subjPrestige']);
    const back = parseProject(serializeProject(sesError.model, sesError.settings, null, null));
    expect(withError(back.model)).toEqual(['Subjective income', 'Subjective prestige']);
    // A known reliability wins in the spec; validation asks to choose.
    const both = {
      ...sesError.model,
      constructs: sesError.model.constructs.map((c) =>
        c.freeError ? { ...c, reliability: 0.8 } : c,
      ),
    };
    expect(toSpec(both).constructs.some((c) => c.freeError)).toBe(false);
    expect(
      validateModel(both, sesError.data, sesError.settings).some(
        (i) => i.level === 'error' && /choose one/.test(i.message),
      ),
    ).toBe(true);
  });
  it('is refused by the built-in engine, MIIV-2SLS and multi-indicator factors', () => {
    const errs = (s: typeof sesError.settings, m = sesError.model) =>
      validateModel(m, sesError.data, s)
        .filter((i) => i.level === 'error')
        .map((i) => i.message)
        .join(' | ');
    expect(errs({ ...sesError.settings, engine: 'builtin' })).toMatch(/estimated by lavaan/);
    expect(errs({ ...sesError.settings, estimator: '2SLS' })).toMatch(
      /not available with MIIV-2SLS/,
    );
    const multi = {
      ...sesError.model,
      constructs: sesError.model.constructs.map((c) =>
        c.name === 'Subjective income' ? { ...c, indicators: ['subjIncome', 'income'] } : c,
      ),
    };
    expect(errs(sesError.settings, multi)).toMatch(/single-indicator factor only/);
    expect(() => estimateCb(sesError.data, toSpec(sesError.model), 'casewise', 'ML')).toThrow(
      /estimated error variance/,
    );
  });
});

describe('union sentiment by ML, GLS and ULS (Bollen 1989, Table 4.3)', () => {
  const ex = every.union;
  // (the least-squares estimators use N − 1 themselves: the Wishart likelihood is an ML option)
  const { likelihood: _l, ...lsModel } = ex.model;
  const run = (estimator: 'ML' | 'GLS' | 'ULS', lisrel = false) =>
    estimateCb(
      ex.data,
      {
        ...toSpec(estimator === 'ML' ? ex.model : lsModel),
        ...(lisrel ? { ulsWeights: 'lisrel' as const } : {}),
      },
      'casewise',
      estimator,
    );
  const est = (cb: ReturnType<typeof run>, op: '~' | '~~', lhs: string, rhs: string) => {
    const e = cb.estimates.find(
      (x) =>
        x.op === op &&
        ((x.lhs === lhs && x.rhs === rhs) || (op === '~~' && x.lhs === rhs && x.rhs === lhs)),
    );
    expect(e, `${lhs} ${op} ${rhs}`).toBeTruthy();
    return e!.est;
  };
  // The book's columns (parameter: [lhs, op, rhs]), to its three decimals.
  const KEYS = {
    g12: ['deference', '~', 'age'],
    g22: ['activism', '~', 'age'],
    g31: ['sentiment', '~', 'years'],
    b21: ['activism', '~', 'deference'],
    b31: ['sentiment', '~', 'deference'],
    b32: ['sentiment', '~', 'activism'],
    psi11: ['deference', '~~', 'deference'],
    psi22: ['activism', '~~', 'activism'],
    psi33: ['sentiment', '~~', 'sentiment'],
    phi11: ['years', '~~', 'years'],
    phi21: ['years', '~~', 'age'],
    phi22: ['age', '~~', 'age'],
  } as const;
  const BOOK = {
    GLS: {
      g12: -0.088,
      g22: 0.058,
      g31: 0.861,
      b21: -0.288,
      b31: -0.214,
      b32: 0.853,
      psi11: 12.904,
      psi22: 8.444,
      psi33: 19.343,
      phi11: 1.014,
      phi21: 7.139,
      phi22: 214.843,
    },
    ML: {
      g12: -0.087,
      g22: 0.058,
      g31: 0.86,
      b21: -0.285,
      b31: -0.218,
      b32: 0.85,
      psi11: 12.961,
      psi22: 8.489,
      psi33: 19.454,
      phi11: 1.021,
      phi21: 7.139,
      phi22: 215.662,
    },
    ULS: {
      g12: -0.087,
      g22: 0.058,
      g31: 1.332,
      b21: -0.284,
      b31: -0.192,
      b32: 0.846,
      psi11: 12.959,
      psi22: 8.475,
      psi33: 18.838,
      phi11: 0.774,
      phi21: 7.139,
      phi22: 215.663,
    },
  };
  // Three printed decimals of estimates from a covariance matrix printed to three decimals: a few differ in the last
  // digit (ML γ31 .861 against .860, ψ22 8.488 against 8.489; ULS ψ22 8.479 against 8.475, from LISREL VI's convergence).
  const TOL = (v: number) => Math.max(0.0015, Math.abs(v) * 0.0006);
  it.each(['GLS', 'ML'] as const)('%s: every estimate as printed', (e) => {
    const cb = run(e);
    for (const [k, v] of Object.entries(BOOK[e])) {
      const [l, op, r] = KEYS[k as keyof typeof KEYS];
      expect(Math.abs(est(cb, op, l, r) - v), `${e} ${k}`).toBeLessThanOrEqual(TOL(v));
    }
    // χ² on 3 df: GLS 1.25, ML 1.26 in the book (the Wishart likelihood for ML, as LISREL)
    expect(cb.fit.df).toBe(3);
    expect(cb.fit.chisq).toBeCloseTo(e === 'GLS' ? 1.244 : 1.251, 2);
  });
  it('ULS as LISREL (each covariance weighted twice) reproduces the book; lavaan’s equal weights do not', () => {
    const lisrel = run('ULS', true);
    for (const [k, v] of Object.entries(BOOK.ULS)) {
      const [l, op, r] = KEYS[k as keyof typeof KEYS];
      expect(Math.abs(est(lisrel, op, l, r) - v), `ULS ${k}`).toBeLessThanOrEqual(
        k === 'psi22' ? 0.005 : TOL(v),
      );
    }
    // lavaan's weighting moves γ31 and φ11 away from the printed values (1.326 and .821).
    const equal = run('ULS');
    expect(Math.abs(est(equal, '~', 'sentiment', 'years') - 1.332)).toBeGreaterThan(0.004);
    expect(Math.abs(est(equal, '~~', 'years', 'years') - 0.774)).toBeGreaterThan(0.04);
  });
  it('ULS as LISREL is refused for other estimators and with groups', () => {
    const m = { ...lsModel, ulsWeights: 'lisrel' as const };
    const errs = (estimator: 'ML' | 'ULS') =>
      validateModel(m, ex.data, { ...ex.settings, estimator })
        .filter((i) => i.level === 'error')
        .map((i) => i.message);
    expect(errs('ULS')).toEqual([]);
    expect(errs('ML').join(' ')).toMatch(/LISREL’s ULS weighting applies to the ULS estimator/);
  });
});

describe('the democracy panel model: overall fit as Table 8.4 (Bollen 1989)', () => {
  const ex = makeDemocracyPanelExample(DEFAULT_SETTINGS);
  it('is a valid project with the three loadings equal over the waves', () => {
    expect(
      validateModel(ex.model, ex.data, ex.settings).filter((i) => i.level === 'error'),
    ).toEqual([]);
    const labels = toSpec(ex.model)
      .constructs.filter((c) => c.loadingLabels)
      .map((c) => Object.values(c.loadingLabels!).sort());
    expect(labels).toEqual([
      ['a', 'b', 'c'],
      ['a', 'b', 'c'],
    ]);
  });
  it('the MIMIC model of chapter 9 by the built-in engine: GFI .98, AGFI .91, Δ1 .93, Δ2 .94, ρ1 .83, ρ2 .85', () => {
    const cb = estimateCb(every.causeMimic.data, toSpec(every.causeMimic.model), 'casewise', 'ML');
    // (the baseline keeps the exogenous covariance free, as the book: 356.34 on 9 df, the book 355.59 on 9 df)
    expect(cb.fit.baselineDf).toBe(9);
    expect(cb.fit.baselineChisq).toBeCloseTo(356.34, 1);
    const idx = incrementalIndices(cb.fit)!;
    expect(cb.fit.gfi!).toBeCloseTo(0.9756, 4);
    expect(cb.fit.agfi!).toBeCloseTo(0.9086, 4);
    expect(Math.abs(idx.nfi - 0.93)).toBeLessThan(0.005);
    expect(Math.abs(idx.ifi - 0.94)).toBeLessThan(0.005);
    expect(Math.abs(idx.rfi - 0.83)).toBeLessThan(0.005);
    expect(Math.abs(cb.fit.tli - 0.85)).toBeLessThan(0.005);
  });
});

describe('Hoelter’s critical N (Bollen 1989, p. 282)', () => {
  it('the sympathy and anger CFA: (N − 1) χ²_crit / χ² + 1 = 222.7 (Bollen: 222); none without df', () => {
    // (χ² 9.5826 on 8 df, N = 138: lavaan's Wishart fit of the two factors, R 137 * qchisq(.95, 8) / χ² + 1 = 222.705)
    expect(hoelterCn(9.582563, 8, 138, 0.05)).toBeCloseTo(222.705, 2);
    expect(hoelterCn(9.582563, 8, 138, 0.01)!).toBeGreaterThan(222.705);
    expect(hoelterCn(0, 0, 138, 0.05)).toBeUndefined();
    expect(hoelterCn(3, 0, 138, 0.05)).toBeUndefined();
  });
});
