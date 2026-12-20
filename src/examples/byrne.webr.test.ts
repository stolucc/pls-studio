// Byrne (2012), Structural Equation Modeling with Mplus: the examples (byrne.ts) on the book's own data files
// (Routledge's companion archive, read with the book's FORMAT statements; the tests read them from the cache that
// npm run data:fetch fills) against the Mplus output the book prints: three decimals. Each through lavaan and, where
// it estimates the model, the built-in engine.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estimateCb, type CbEstimator, type CbFit } from '../engine/cbsem';
import { DEFAULT_SETTINGS, toSpec } from '../model/project';
import { validateModel } from '../model/validate';
import { estimateCbLavaan } from '../rengine/lavaan';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { against, example as exampleCheck, near, same } from '../validation/record';
import { exampleModel, PACKAGE_EXAMPLES } from './packages';
import { exampleTestData } from './testData';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

/** Mplus's three printed decimals. */
const TOL = 0.0005 + 1e-9;

const example = (id: string) => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === id);
  if (!ex) throw new Error(`No example ${id}`);
  return ex;
};
const evidence = (id: string, what: string, packages: string[]) => {
  const ex = example(id);
  exampleCheck(id, { title: ex.title, method: 'CB-SEM', packages, definition: ex });
  against({
    label: `Byrne (2012), Structural Equation Modeling with Mplus, ${what}: the Mplus output printed in the book`,
    url: 'https://doi.org/10.4324/9780203807644',
    level: 'published',
  });
};
const run = async (id: string, engine: 'lavaan' | 'builtin', estimator?: CbEstimator) => {
  const ex = example(id);
  const data = exampleTestData(ex)!;
  // (the built-in engine estimates no mean structure and uses the expected information, as the app says when it is
  // chosen: the model without the constant and the observed-information option)
  const model = exampleModel(ex);
  const spec = toSpec(
    engine === 'lavaan'
      ? model
      : { ...model, constant: undefined, means: [], information: undefined },
  );
  const settings = { ...DEFAULT_SETTINGS, ...ex.settings };
  const est = estimator ?? (settings.estimator as CbEstimator);
  const missing = settings.missing === 'fiml' ? 'fiml' : 'casewise';
  return engine === 'lavaan'
    ? estimateCbLavaan(data, spec, missing, est, 'product')
    : estimateCb(data, spec, missing, est);
};

// Table 3.6: the loadings (F BY item) and factor covariances (F WITH F), estimate and SE.
const T36: [string, string, string, number, number][] = [
  ['F1', '=~', 'SDQ2N13', 1.083, 0.156],
  ['F1', '=~', 'SDQ2N25', 0.851, 0.125],
  ['F1', '=~', 'SDQ2N37', 0.934, 0.141],
  ['F2', '=~', 'SDQ2N16', 1.279, 0.151],
  ['F2', '=~', 'SDQ2N28', 1.247, 0.155],
  ['F2', '=~', 'SDQ2N40', 1.259, 0.159],
  ['F3', '=~', 'SDQ2N22', 0.889, 0.104],
  ['F3', '=~', 'SDQ2N34', 0.67, 0.148],
  ['F3', '=~', 'SDQ2N46', 0.843, 0.118],
  ['F4', '=~', 'SDQ2N19', 0.841, 0.058],
  ['F4', '=~', 'SDQ2N31', 0.952, 0.048],
  ['F4', '=~', 'SDQ2N43', 0.655, 0.05],
  ['F1', '~~', 'F2', 0.415, 0.078],
  ['F1', '~~', 'F3', 0.355, 0.072],
  ['F2', '~~', 'F3', 0.464, 0.08],
  ['F1', '~~', 'F4', 0.635, 0.117],
  ['F2', '~~', 'F4', 0.873, 0.134],
  ['F3', '~~', 'F4', 0.331, 0.1],
];

describe('Byrne (2012), chapter 3: four-factor CFA of academic self-concept, ML', () => {
  it.each([['lavaan' as const], ['builtin' as const]])(
    '%s reproduces Tables 3.5 and 3.6',
    async (engine) => {
      if (engine === 'lavaan')
        evidence('byrne-ch3-asc', 'chapter 3, Tables 3.5 and 3.6', ['lavaan']);
      const r = await run('byrne-ch3-asc', engine);
      expect(r.converged).toBe(true);
      const f: CbFit = r.fit;
      same('N', r.n, 265);
      same('df', f.df, 98);
      near('χ²', f.chisq, 159.112, TOL);
      same('baseline df', f.baselineDf, 120);
      near('baseline χ²', f.baselineChisq, 1703.155, TOL);
      near('CFI', f.cfi, 0.961, TOL);
      near('TLI', f.tli, 0.953, TOL);
      near('RMSEA', f.rmsea, 0.049, TOL);
      near('RMSEA, 90% CI lower', f.rmseaLow, 0.034, TOL);
      near('RMSEA, 90% CI upper', f.rmseaHigh, 0.062, TOL);
      near('Probability RMSEA <= .05', f.rmseaP, 0.556, TOL);
      if (engine === 'lavaan') {
        // (with the means: the 16 intercepts are free parameters, and Mplus's SRMR averages over them too)
        same('free parameters', f.npar, 54);
        near('log-likelihood (H0)', f.logl, -6562.678, TOL);
        near('AIC', f.aic, 13233.356, TOL);
        near('BIC', f.bic, 13426.661, TOL);
        near('SRMR', f.srmr, 0.045, TOL);
      }
      for (const [lhs, op, rhs, est, se] of T36) {
        const e = r.estimates.find(
          (p) =>
            p.op === op && ((p.lhs === lhs && p.rhs === rhs) || (p.lhs === rhs && p.rhs === lhs)),
        );
        expect(e, `${lhs} ${op} ${rhs}`).toBeDefined();
        near(`${lhs} ${op} ${rhs}`, e!.est, est, TOL);
        if (engine === 'lavaan')
          near(`SE of ${lhs} ${op} ${rhs} (observed information)`, e!.se!, se, TOL);
      }
    },
    600_000,
  );
});

describe('Byrne (2012), chapter 4: three-factor CFA of the Maslach Burnout Inventory', () => {
  it.each([['lavaan' as const], ['builtin' as const]])(
    '%s reproduces Figure 4.3: ML, and MLM with the scaled χ² as Mplus',
    async (engine) => {
      if (engine === 'lavaan') evidence('byrne-ch4-mbi', 'chapter 4, Figure 4.3', ['lavaan']);
      const ml = await run('byrne-ch4-mbi', engine, 'ML');
      expect(ml.converged).toBe(true);
      same('N', ml.n, 372);
      same('df', ml.fit.df, 206);
      near('χ² (ML)', ml.fit.chisq, 695.719, TOL);
      near('CFI (ML)', ml.fit.cfi, 0.848, TOL);
      near('TLI (ML)', ml.fit.tli, 0.83, TOL);
      near('RMSEA (ML)', ml.fit.rmsea, 0.08, TOL);
      near('RMSEA, 90% CI lower (ML)', ml.fit.rmseaLow, 0.073, TOL);
      near('RMSEA, 90% CI upper (ML)', ml.fit.rmseaHigh, 0.087, TOL);
      if (engine === 'lavaan') near('SRMR (ML, with the means)', ml.fit.srmr, 0.07, TOL);

      const mlm = await run('byrne-ch4-mbi', engine);
      expect(mlm.converged).toBe(true);
      near('χ² (MLM, Satorra–Bentler as Mplus)', mlm.fit.chisqScaled!, 588.869, TOL);
      near('scaling correction factor (MLM)', mlm.fit.scalingFactor!, 1.181, TOL);
      near('CFI (MLM)', mlm.fit.cfiScaled!, 0.858, TOL);
      near('TLI (MLM)', mlm.fit.tliScaled!, 0.841, TOL);
      near('RMSEA (MLM)', mlm.fit.rmseaScaled!, 0.071, TOL);
      if (engine === 'lavaan') near('SRMR (MLM, with the means)', mlm.fit.srmr, 0.07, TOL);
    },
    600_000,
  );
});

// Table 6.3: modification indices (ON statements) under MLM as Mplus prints them, with the expected parameter change.
const T63: [string, string, number, number][] = [
  ['F2', 'F8', 35.93, 0.109],
  ['F2', 'F11', 23.636, 0.058],
  ['F3', 'F8', 36.336, -0.133],
  ['F3', 'F10', 18.323, 2.682],
  ['F3', 'F11', 37.804, -0.079],
  ['F4', 'F10', 19.564, -3.187],
  ['F4', 'F11', 81.295, -0.141],
  ['F4', 'F12', 40.224, 0.114],
  ['F5', 'F10', 12.842, 1.657],
  ['F6', 'F8', 23.002, 2.295],
  ['F6', 'F9', 43.709, 0.53],
  ['F6', 'F12', 13.758, 0.164],
  ['F7', 'F8', 14.891, 2.235],
  ['F8', 'F1', 25.964, 0.244],
  ['F8', 'F2', 17.305, 0.161],
  ['F8', 'F9', 22.229, -0.136],
  ['F8', 'F10', 29.728, -0.117],
];
// The indices move with the convergence criterion (Mplus's is looser than lavaan's; webR's and desktop R's lavaan
// stop at slightly different points): within 0.01 of the printed value, the changes within 0.001. Two are the reverse of a path in the model
// (F3 ON F10 against F10 ON F3; F4 ON F10 against F10 ON F4): their score test is nearly singular and moves by up to
// 0.3 between runs (18.06 in webR, 18.34 in desktop R, 18.323 printed), so within 2% for them.
const RECIPROCAL = new Set(['F3 F10', 'F4 F10']);

// Table 5.4: loadings of the first-order factors (estimate, SE).
const T54: [string, string, number, number][] = [
  ['F1', 'CBDI2_1', 1.173, 0.063],
  ['F1', 'CBDI2_2', 1.178, 0.064],
  ['F1', 'CBDI2_5', 0.976, 0.07],
  ['F1', 'CBDI2_6', 0.874, 0.068],
  ['F1', 'CBDI2_7', 1.233, 0.068],
  ['F1', 'CBDI2_8', 1.034, 0.064],
  ['F1', 'CBDI2_9', 0.959, 0.075],
  ['F1', 'CBDI2_10', 0.831, 0.079],
  ['F1', 'CBDI2_14', 1.233, 0.068],
  ['F2', 'CBDI2_4', 0.884, 0.042],
  ['F2', 'CBDI2_11', 0.939, 0.041],
  ['F2', 'CBDI2_13', 0.931, 0.043],
  ['F2', 'CBDI2_17', 0.936, 0.044],
  ['F2', 'CBDI2_19', 0.807, 0.045],
];

describe('Byrne (2012), chapter 5: second-order CFA of the C-BDI-II, ordinal items, WLSMV', () => {
  it('lavaan reproduces Tables 5.3 and 5.4 with Mplus 5’s test statistic (estimated df)', async () => {
    evidence('byrne-ch5-bdi', 'chapter 5, Tables 5.3 and 5.4', ['lavaan']);
    const r = await run('byrne-ch5-bdi', 'lavaan');
    expect(r.converged).toBe(true);
    same('N', r.n, 486);
    near('χ² (mean- and variance-adjusted)', r.fit.chisqScaled!, 200.504, TOL);
    same('estimated df', r.fit.dfScaled!, 82);
    near('CFI', r.fit.cfiScaled!, 0.958, TOL);
    near('TLI', r.fit.tliScaled!, 0.987, TOL);
    near('RMSEA', r.fit.rmseaScaled!, 0.055, TOL);
    for (const [lhs, rhs, est, se] of T54) {
      const e = r.estimates.find((p) => p.op === '=~' && p.lhs === lhs && p.rhs === rhs);
      expect(e, `${lhs} =~ ${rhs}`).toBeDefined();
      near(`${lhs} =~ ${rhs}`, e!.est, est, TOL);
      near(`SE of ${lhs} =~ ${rhs}`, e!.se!, se, TOL);
    }
    // The default, Mplus 6's scaled and shifted statistic, on the model's own df.
    const ex = example('byrne-ch5-bdi');
    const d = await estimateCbLavaan(
      exampleTestData(ex)!,
      toSpec({ ...exampleModel(ex), wlsmvTest: undefined }),
      'casewise',
      'WLSMV',
      'product',
    );
    same('df (scaled and shifted)', d.fit.dfScaled!, 168);
    near('χ² (scaled and shifted)', d.fit.chisqScaled!, 337.457, TOL);
  }, 600_000);
});

describe('Byrne (2012), chapter 6: full SEM of burnout in secondary teachers, MLM', () => {
  it.each([['lavaan' as const], ['builtin' as const]])(
    '%s reproduces Table 6.2 and Table 6.3’s modification indices (as Mplus under MLM)',
    async (engine) => {
      if (engine === 'lavaan')
        evidence('byrne-ch6-burnout', 'chapter 6, Tables 6.2 and 6.3', ['lavaan']);
      const r = await run('byrne-ch6-burnout', engine);
      expect(r.converged).toBe(true);
      same('N', r.n, 1430);
      // (DEC2 loads on F1, F5 and F6: one observed variable, 32 in all)
      same('indicators', r.indicators.length, 32);
      if (engine === 'lavaan') same('free parameters', r.fit.npar, 133);
      same('df', r.fit.df, 427);
      near('χ² (MLM, Satorra–Bentler as Mplus)', r.fit.chisqScaled!, 1554.942, TOL);
      near('scaling correction factor (MLM)', r.fit.scalingFactor!, 1.117, TOL);
      near('CFI (MLM)', r.fit.cfiScaled!, 0.945, TOL);
      near('TLI (MLM)', r.fit.tliScaled!, 0.936, TOL);
      near('RMSEA (MLM)', r.fit.rmseaScaled!, 0.043, TOL);
      if (engine === 'lavaan') near('SRMR', r.fit.srmr, 0.051, TOL);
      expect(r.modindicesNote).toMatch(
        /divided by the model's scaling correction factor \(1\.117\)/,
      );
      for (const [lhs, rhs, mi, epc] of T63) {
        const m = r.modindices?.find((x) => x.op === '~' && x.lhs === lhs && x.rhs === rhs);
        expect(m, `${lhs} ON ${rhs}`).toBeDefined();
        const loose = RECIPROCAL.has(`${lhs} ${rhs}`);
        near(`MI of ${lhs} ON ${rhs}`, m!.mi, mi, loose ? 0.02 * mi : 0.01);
        near(`EPC of ${lhs} ON ${rhs}`, m!.epc, epc, loose ? 0.03 : 0.001);
      }
    },
    600_000,
  );
});

describe('Byrne (2012), chapter 7: invariance of the MBI across elementary and secondary teachers, MLM', () => {
  // Table 7.8 (InvModel.1 to 6) and the ML χ² of the configural and partially invariant models (pp. 210 and 217).
  // Each model is the example's configural model with Groups set as Byrne's input files set it.
  const fitModel = async (
    invariance: 'configural' | 'metric',
    freeF2: string[],
    opts: { residualCovariances?: boolean; structural?: boolean } = {},
  ) => {
    const ex = example('byrne-ch7-mbi-groups');
    const data = exampleTestData(ex)!;
    let model = exampleModel(ex);
    const id = (name: string) => model.constructs.find((c) => c.name === name)!.id;
    // (InvModel.5: the three common residual covariances held equal, by one label per covariance in both groups)
    if (opts.residualCovariances) {
      const label = ['r1', 'r2', 'r3'];
      const pairs = [
        ['ITEM6', 'ITEM16'],
        ['ITEM1', 'ITEM2'],
        ['ITEM10', 'ITEM11'],
      ];
      model = {
        ...model,
        correlations: (model.correlations ?? []).map((k) => {
          const j = pairs.findIndex(
            ([a, b]) => (k.a === a && k.b === b) || (k.a === b && k.b === a),
          );
          return j < 0 ? k : { ...k, byGroup: [label[j], label[j]] };
        }),
      };
    }
    model = {
      ...model,
      multigroup: {
        column: 'school',
        invariance,
        free: freeF2.map((indicator) => ({
          kind: 'loading' as const,
          construct: id('F2'),
          indicator,
        })),
        ...(opts.structural
          ? { structural: ['lv.variances' as const, 'lv.covariances' as const] }
          : {}),
      },
    };
    const r = await estimateCbLavaan(data, toSpec(model), 'casewise', 'MLM', 'product');
    expect(r.converged).toBe(true);
    return r;
  };
  const check = (
    r: { fit: CbFit },
    what: string,
    row: [number, number, number, number, number],
  ) => {
    const [chisq, df, cfi, rmsea, srmr] = row;
    same(`${what}: df`, r.fit.df, df);
    near(`${what}: χ² (MLM)`, r.fit.chisqScaled!, chisq, TOL);
    near(`${what}: CFI`, r.fit.cfiScaled!, cfi, TOL);
    near(`${what}: RMSEA`, r.fit.rmseaScaled!, rmsea, TOL);
    near(`${what}: SRMR`, r.fit.srmr, srmr, TOL);
  };

  it('the configural model (InvModel.1): Table 7.8 and the ML χ² that sums the two baseline models', async () => {
    evidence('byrne-ch7-mbi-groups', 'chapter 7, Figure 7.2 and Table 7.8', ['lavaan']);
    const r = await run('byrne-ch7-mbi-groups', 'lavaan');
    // (580 elementary and 692 secondary teachers)
    same('N, elementary', r.n, 580);
    check(r, 'InvModel.1', [958.341, 401, 0.939, 0.047, 0.051]);
    near('scaling correction factor', r.fit.scalingFactor!, 1.242, TOL);
    near('ML χ² (p. 210: 545.846 + 643.964)', r.fit.chisq, 1189.811, TOL);
    // (the cross-loading of item 11 on F1 and the residual covariances are where the groups' models differ)
    const est = (g: number, lhs: string, op: string, rhs: string) =>
      r.groups!.results[g].estimates.find((e) => e.lhs === lhs && e.op === op && e.rhs === rhs)!
        .est;
    same('F1 → ITEM11, elementary', est(0, 'F1', '=~', 'ITEM11'), 0);
    expect(est(1, 'F1', '=~', 'ITEM11')).not.toBe(0);
  }, 600_000);

  it('equal loadings (InvModel.2 to 4): the values per group stay free of the equalities', async () => {
    const m2 = await fitModel('metric', []);
    check(m2, 'InvModel.2', [1015.228, 421, 0.935, 0.047, 0.057]);
    near('InvModel.2: scaling correction factor', m2.fit.scalingFactor!, 1.239, TOL);
    // (the secondary teachers' loading of item 11 on F1, c(0, NA), estimated: not held at the elementary 0)
    const sec = m2.groups!.results[1].estimates.find(
      (e) => e.lhs === 'F1' && e.op === '=~' && e.rhs === 'ITEM11',
    )!;
    expect(Math.abs(sec.est)).toBeGreaterThan(0.1);
    const m3 = await fitModel('metric', ['ITEM11']);
    check(m3, 'InvModel.3', [989.427, 420, 0.938, 0.046, 0.054]);
    near('InvModel.3: ML χ² (p. 217)', m3.fit.chisq, 1225.406, TOL);
    near('InvModel.3: scaling correction factor (p. 217)', m3.fit.scalingFactor!, 1.239, TOL);
    const f2 = (g: number) =>
      m3.groups!.results[g].estimates.find(
        (e) => e.lhs === 'F2' && e.op === '=~' && e.rhs === 'ITEM11',
      )!.est;
    // (p. 216: the freed loading, 1.095 for elementary and 0.581 for secondary teachers)
    near('F2 → ITEM11, elementary', f2(0), 1.095, TOL);
    near('F2 → ITEM11, secondary', f2(1), 0.581, TOL);
    check(
      await fitModel('metric', ['ITEM11', 'ITEM15']),
      'InvModel.4',
      [981.189, 419, 0.939, 0.046, 0.054],
    );
  }, 900_000);

  it('equal residual covariances and factor variances and covariances (InvModel.5 and 6)', async () => {
    const m5 = await fitModel('metric', ['ITEM11', 'ITEM15'], { residualCovariances: true });
    check(m5, 'InvModel.5', [992.614, 422, 0.938, 0.046, 0.054]);
    const m6 = await fitModel('metric', ['ITEM11', 'ITEM15'], {
      residualCovariances: true,
      structural: true,
    });
    check(m6, 'InvModel.6', [1004.731, 428, 0.937, 0.046, 0.059]);
  }, 900_000);
});

describe('Byrne (2012), chapter 8: latent means of Australian and Nigerian adolescents, MLR with missing data', () => {
  // The invariance sequence of pp. 242–253 and the latent means of Table 8.5. Each model is lavaan syntax as Byrne's
  // input files set it, with the example's data and settings.
  const NONINVARIANT = [
    'F2:SDQ24',
    'F2:SDQ40',
    'F4:SDQ26',
    'F4:SDQ19',
    'F1:SDQ38',
    'F3:SDQ52',
    'F1:SDQ22',
  ];
  const I9 = ['SDQ7', 'SDQ10', 'SDQ24', 'SDQ36', 'SDQ64', 'SDQ28', 'SDQ38', 'SDQ40', 'SDQ46'];
  const I27 = [
    ...I9,
    ...['SDQ1', 'SDQ15', 'SDQ22', 'SDQ8', 'SDQ62', 'SDQ54', 'SDQ32', 'SDQ48', 'SDQ60'],
    ...['SDQ44', 'SDQ34', 'SDQ69', 'SDQ50', 'SDQ52', 'SDQ19', 'SDQ42', 'SDQ26', 'SDQ14'],
  ];
  const FACTORS: [string, string[]][] = [
    ['F1', ['SDQ1', 'SDQ8', 'SDQ15', 'SDQ22', 'SDQ38', 'SDQ46', 'SDQ54', 'SDQ62', 'SDQ32']],
    ['F2', ['SDQ3', 'SDQ10', 'SDQ24', 'SDQ32', 'SDQ40', 'SDQ48', 'SDQ56', 'SDQ64']],
    ['F3', ['SDQ7', 'SDQ14', 'SDQ28', 'SDQ36', 'SDQ44', 'SDQ52', 'SDQ60', 'SDQ69', 'SDQ38']],
    ['F4', ['SDQ5', 'SDQ19', 'SDQ26', 'SDQ34', 'SDQ42', 'SDQ50', 'SDQ58', 'SDQ66']],
  ];
  /** The model: loadings released per group (`released`), the residual covariance of 26 and 19 equal or not,
   *  intercepts released per group, and the factors' variances and means 1 and 0 in both groups or, with
   *  `means`, in the Australian group only. */
  const syntax = (o: {
    released?: string[];
    equalCovariance?: boolean;
    intercepts?: string[];
    means?: boolean;
  }) => {
    const lines = FACTORS.map(([f, items]) => {
      const terms = items.map((item, k) => {
        if (k === 0) return `NA*${item}`;
        return o.released?.includes(`${f}:${item}`) ? `c(NA, NA)*${item}` : item;
      });
      return `${f} =~ ${terms.join(' + ')}`;
    });
    lines.push(o.equalCovariance ? 'SDQ26 ~~ r*SDQ19' : 'SDQ26 ~~ SDQ19');
    lines.push('SDQ40 ~~ c(NA, 0)*SDQ24');
    for (const [f] of FACTORS) {
      lines.push(o.means ? `${f} ~~ c(1, NA)*${f}` : `${f} ~~ 1*${f}`);
      lines.push(o.means ? `${f} ~ c(0, NA)*1` : `${f} ~ 0*1`);
    }
    for (const item of o.intercepts ?? []) lines.push(`${item} ~ c(NA, NA)*1`);
    return lines.join('\n');
  };
  const modelOf = (
    invariance: 'configural' | 'metric' | 'scalar',
    o: Parameters<typeof syntax>[0],
  ) => {
    const ex = example('byrne-ch8-sdq-means');
    return exampleModel({
      ...ex,
      syntax: syntax(o),
      multigroup: { column: 'country', invariance, free: [] },
    });
  };
  const fitModel = async (
    invariance: 'configural' | 'metric' | 'scalar',
    o: Parameters<typeof syntax>[0],
  ) => {
    const ex = example('byrne-ch8-sdq-means');
    const r = await estimateCbLavaan(
      exampleTestData(ex)!,
      toSpec(modelOf(invariance, o)),
      'fiml',
      'MLR',
      'product',
    );
    expect(r.converged).toBe(true);
    return r;
  };
  const check = (
    r: { fit: CbFit },
    what: string,
    row: [number, number, number, number],
    chisqTol = TOL,
  ) => {
    const [chisq, df, cfi, rmsea] = row;
    same(`${what}: df`, r.fit.df, df);
    near(`${what}: χ² (MLR)`, r.fit.chisqScaled!, chisq, chisqTol);
    near(`${what}: CFI`, r.fit.cfiScaled!, cfi, TOL);
    near(`${what}: RMSEA`, r.fit.rmseaScaled!, rmsea, TOL);
  };

  it('the final model (Figure 8.8, nine intercepts free): fit and the Nigerian latent means of Table 8.5', async () => {
    evidence('byrne-ch8-sdq-means', 'chapter 8, Figure 8.8 and Table 8.5', ['lavaan']);
    const r = await run('byrne-ch8-sdq-means', 'lavaan');
    same('N, Australian', r.n, 497);
    check(r, 'latent means model', [1699.564, 952, 0.915, 0.04]);
    near('SRMR', r.fit.srmr, 0.057, TOL);
    const mean = (f: string) =>
      r.groups!.results[1].estimates.find((e) => e.lhs === f && e.op === '~1')!;
    const T85: [string, number, number, number][] = [
      ['F1', 0.97, 0.062, 15.527],
      ['F2', -0.097, 0.072, -1.35],
      ['F3', 0.383, 0.07, 5.509],
      ['F4', -0.167, 0.066, -2.512],
    ];
    for (const [f, est, se, z] of T85) {
      near(`${f} mean, Nigerian: estimate`, mean(f).est, est, TOL);
      near(`${f} mean, Nigerian: SE`, mean(f).se!, se, TOL);
      near(`${f} mean, Nigerian: z`, mean(f).est / mean(f).se!, z, TOL);
    }
  }, 900_000);

  it('configural model and equal loadings (pp. 242–243)', async () => {
    // (lavaan converges to 1575.4735: Mplus's 1575.474 is within its own convergence, not the last printed digit)
    check(await fitModel('configural', {}), 'configural', [1575.474, 909, 0.924, 0.039], 0.001);
    check(await fitModel('metric', {}), 'all loadings equal', [1744.821, 943, 0.909, 0.042]);
  }, 1_200_000);

  it('seven loadings released and the residual covariance equal (pp. 244–245)', async () => {
    check(
      await fitModel('metric', { released: NONINVARIANT }),
      'seven loadings released',
      [1646.326, 936, 0.919, 0.04],
    );
    check(
      await fitModel('metric', { released: NONINVARIANT, equalCovariance: true }),
      'residual covariance equal',
      [1644.489, 937, 0.92, 0.04],
      // (lavaan converges to 1644.4896 in webR and desktop R alike: within Mplus's convergence, as the configural)
      0.001,
    );
  }, 1_200_000);

  it('equal intercepts and the 27 released (pp. 247–248)', async () => {
    const base = { released: NONINVARIANT, equalCovariance: true };
    check(await fitModel('scalar', base), 'all intercepts equal', [2327.916, 969, 0.846, 0.054]);
    check(
      await fitModel('scalar', { ...base, intercepts: ['SDQ7'] }),
      'SDQ7 released',
      [2264.088, 968, 0.853, 0.053],
    );
    // (CFI: the book prints .919; the χ² and the baseline give .9198)
    const r27 = await fitModel('scalar', { ...base, intercepts: I27 });
    same('27 released: df', r27.fit.df, 942);
    near('27 released: χ² (MLR)', r27.fit.chisqScaled!, 1649.972, TOL);
    near('27 released: RMSEA', r27.fit.rmseaScaled!, 0.04, TOL);
    near('27 released: SRMR', r27.fit.srmr, 0.082, TOL);
  }, 1_200_000);

  it('the means with all 27 intercepts released are refused: F1 and F3 have no anchor (p. 252)', () => {
    const ex = example('byrne-ch8-sdq-means');
    const model = modelOf('scalar', {
      released: NONINVARIANT,
      equalCovariance: true,
      intercepts: I27,
      means: true,
    });
    const errors = validateModel(model, exampleTestData(ex)!, {
      ...DEFAULT_SETTINGS,
      ...ex.settings,
    })
      .filter((i) => i.level === 'error')
      .map((i) => i.message);
    expect(errors.filter((m) => /is not identified/.test(m))).toEqual([
      expect.stringMatching(/^The mean of F1 in group 2 is not identified/),
      expect.stringMatching(/^The mean of F3 in group 2 is not identified/),
    ]);
    // (the example's nine released intercepts leave every factor an anchor)
    const final = validateModel(exampleModel(ex), exampleTestData(ex)!, {
      ...DEFAULT_SETTINGS,
      ...ex.settings,
    });
    expect(final.filter((i) => /is not identified/.test(i.message))).toEqual([]);
  });
});

describe('Byrne (2012), chapter 9: the causal structure in calibration and validation samples, MLM', () => {
  // Tables 9.5 and 9.6 and the calibration sample's baseline model (p. 275): Mplus's MLM statistic, each group's
  // contribution to it, CFI, RMSEA and SRMR.
  const checkFit = (
    r: { fit: CbFit; groups?: { chisq?: { scaled?: number[] } } },
    what: string,
    row: [number, number, number, number, number, number],
  ) => {
    const [chisq, df, scf, cfi, rmsea, srmr] = row;
    same(`${what}: df`, r.fit.df, df);
    near(`${what}: χ² (MLM)`, r.fit.chisqScaled!, chisq, TOL);
    near(`${what}: scaling correction factor`, r.fit.scalingFactor!, scf, TOL);
    near(`${what}: CFI`, r.fit.cfiScaled!, cfi, TOL);
    near(`${what}: RMSEA`, r.fit.rmseaScaled!, rmsea, TOL);
    near(`${what}: SRMR`, r.fit.srmr, srmr, TOL);
  };

  it('loadings, intercepts and paths equal (Figure 9.9, Table 9.6), each sample’s contribution', async () => {
    evidence('byrne-ch9-causal-groups', 'chapter 9, Figure 9.9 and Tables 9.5–9.6', ['lavaan']);
    const r = await run('byrne-ch9-causal-groups', 'lavaan');
    same('N, calibration', r.n, 602);
    checkFit(r, 'equality constraints', [1554.974, 724, 1.082, 0.948, 0.044, 0.058]);
    const contrib = r.groups!.chisq!.scaled!;
    near('χ² contribution, calibration', contrib[0], 758.47, TOL);
    near('χ² contribution, validation', contrib[1], 796.504, TOL);
  }, 900_000);

  it('the configural model (Figure 9.8, Table 9.5) and the calibration baseline (p. 275)', async () => {
    const ex = example('byrne-ch9-causal-groups');
    const data = exampleTestData(ex)!;
    const model = exampleModel(ex);
    const configural = await estimateCbLavaan(
      data,
      toSpec({ ...model, multigroup: { column: 'sample', invariance: 'configural', free: [] } }),
      'casewise',
      'MLM',
      'product',
    );
    checkFit(configural, 'configural', [1497.972, 668, 1.083, 0.948, 0.045, 0.056]);
    const contrib = configural.groups!.chisq!.scaled!;
    near('configural: χ² contribution, calibration', contrib[0], 729.143, TOL);
    near('configural: χ² contribution, validation', contrib[1], 768.829, TOL);
    // (the calibration sample alone: χ² 728.213 on 334 df, CFI .950, RMSEA .044, SRMR .051)
    const sample = data.names.indexOf('sample');
    const rows = Array.from(data.cols[sample], (v) => v === 1);
    const calibration = {
      ...data,
      cols: data.cols.map((col) => Float64Array.from(col.filter((_, i) => rows[i]))),
    };
    const base = await estimateCbLavaan(
      calibration,
      toSpec({ ...model, multigroup: undefined }),
      'casewise',
      'MLM',
      'product',
    );
    same('baseline: df', base.fit.df, 334);
    near('baseline: χ² (MLM)', base.fit.chisqScaled!, 728.213, TOL);
    near('baseline: CFI', base.fit.cfiScaled!, 0.95, TOL);
    near('baseline: RMSEA', base.fit.rmseaScaled!, 0.044, TOL);
    near('baseline: SRMR', base.fit.srmr, 0.051, TOL);
  }, 900_000);
});

type MiRow = [string, '=~' | '~~', string, number, number, number];
// Table 3.9 (ML): MI, EPC and StdYX EPC
const T39: MiRow[] = [
  ['F2', '=~', 'SDQ2N07', 11.251, -0.563, -0.237],
  ['SDQ2N25', '~~', 'SDQ2N01', 17.054, 0.359, 0.319],
  ['SDQ2N31', '~~', 'SDQ2N07', 10.696, 0.305, 0.546],
  ['SDQ2N31', '~~', 'SDQ2N19', 17.819, -0.331, -0.495],
];
// Table 4.1 (MLM as Mplus: the ML index divided by the scaling correction factor, the ML changes)
const T41: MiRow[] = [
  ['F1', '=~', 'ITEM12', 35.141, -0.313, -0.335],
  ['F2', '=~', 'ITEM12', 11.992, -0.329, -0.232],
  ['F3', '=~', 'ITEM1', 24.32, 0.872, 0.231],
  ['F3', '=~', 'ITEM2', 10.741, 0.565, 0.161],
  ['F3', '=~', 'ITEM13', 10.712, -0.583, -0.152],
  ['ITEM2', '~~', 'ITEM1', 69.786, 0.613, 0.549],
  ['ITEM6', '~~', 'ITEM5', 14.552, 0.354, 0.232],
  ['ITEM7', '~~', 'ITEM4', 28.298, 0.209, 0.324],
  ['ITEM11', '~~', 'ITEM10', 32.234, 0.58, 0.525],
  ['ITEM12', '~~', 'ITEM3', 13.129, -0.255, -0.225],
  ['ITEM15', '~~', 'ITEM5', 13.19, 0.313, 0.243],
  ['ITEM16', '~~', 'ITEM6', 77.264, 0.733, 0.529],
  ['ITEM18', '~~', 'ITEM7', 10.0, -0.145, -0.211],
  ['ITEM19', '~~', 'ITEM18', 15.749, 0.25, 0.285],
  ['ITEM20', '~~', 'ITEM8', 12.029, 0.23, 0.24],
  ['ITEM20', '~~', 'ITEM13', 11.059, 0.237, 0.214],
  ['ITEM21', '~~', 'ITEM4', 11.09, 0.201, 0.201],
  ['ITEM21', '~~', 'ITEM7', 28.38, 0.263, 0.326],
];

/** The printed indices in the app's table (a covariance in either order); Mplus's looser convergence: within 0.005. */
function samePrintedMi(
  r: {
    modindices?: { lhs: string; op: string; rhs: string; mi: number; epc: number; sepc: number }[];
  },
  rows: MiRow[],
) {
  for (const [lhs, op, rhs, mi, epc, std] of rows) {
    const m = r.modindices?.find(
      (x) =>
        x.op === op &&
        ((x.lhs === lhs && x.rhs === rhs) || (op === '~~' && x.lhs === rhs && x.rhs === lhs)),
    );
    expect(m, `${lhs} ${op} ${rhs}`).toBeDefined();
    near(`MI of ${lhs} ${op} ${rhs}`, m!.mi, mi, 0.005);
    near(`EPC of ${lhs} ${op} ${rhs}`, m!.epc, epc, TOL);
    near(`StdYX EPC of ${lhs} ${op} ${rhs}`, m!.sepc, std, TOL);
  }
}

describe('Byrne (2012): modification indices of chapters 3 and 4, both engines', () => {
  it.each([['lavaan' as const], ['builtin' as const]])(
    '%s reproduces Table 3.9 (ML) and Table 4.1 (MLM as Mplus)',
    async (engine) => {
      const ch3 = await run('byrne-ch3-asc', engine);
      samePrintedMi(ch3, T39);
      const ch4 = await run('byrne-ch4-mbi', engine);
      expect(ch4.modindicesNote).toMatch(
        /divided by the model's scaling correction factor \(1\.181\)/,
      );
      samePrintedMi(ch4, T41);
    },
    600_000,
  );
});

describe('Byrne (2012), chapter 11: parallel latent growth curves, MLR with missing data', () => {
  it('lavaan reproduces Table 11.7, the fit as Mplus prints it', async () => {
    evidence('byrne-ch11-growth', 'chapter 11, Table 11.7', ['lavaan']);
    const r = await run('byrne-ch11-growth', 'lavaan');
    expect(r.converged).toBe(true);
    const f: CbFit = r.fit;
    same('df', f.df, 10);
    near('χ² (MLR, Yuan–Bentler)', f.chisqScaled!, 13.53, TOL);
    near('p', f.pvalueScaled!, 0.1955, 0.00005 + 1e-9);
    near('scaling correction factor (MLR)', f.scalingFactor!, 1.247, TOL);
    near('CFI', f.cfiScaled!, 0.993, TOL);
    near('TLI', f.tliScaled!, 0.99, TOL);
    near('RMSEA', f.rmseaScaled!, 0.03, TOL);
    // Mplus's interval and test of close fit: from the scaled χ² as an ordinary one (lavaan's own: .000 to .063, .811)
    near('RMSEA, 90% CI lower', f.rmseaScaledLow!, 0, TOL);
    near('RMSEA, 90% CI upper', f.rmseaScaledHigh!, 0.067, TOL);
    near('Probability RMSEA <= .05', f.rmseaScaledP!, 0.778, TOL);
    // Mplus's SRMR with the observed information: correlation residuals, means included (Bentler's would be .030)
    near('SRMR', f.srmr, 0.04, TOL);
  }, 600_000);
});
