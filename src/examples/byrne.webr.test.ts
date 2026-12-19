// Byrne (2012), Structural Equation Modeling with Mplus: the examples (byrne.ts) on the book's own data files
// (Routledge's companion archive, read with the book's FORMAT statements; the tests read them from the cache that
// npm run data:fetch fills) against the Mplus output the book prints: three decimals. Each through lavaan and, where
// it estimates the model, the built-in engine.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estimateCb, type CbEstimator, type CbFit } from '../engine/cbsem';
import { DEFAULT_SETTINGS, toSpec } from '../model/project';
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
  const est = estimator ?? ({ ...DEFAULT_SETTINGS, ...ex.settings }.estimator as CbEstimator);
  return engine === 'lavaan'
    ? estimateCbLavaan(data, spec, 'casewise', est, 'product')
    : estimateCb(data, spec, 'casewise', est);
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
