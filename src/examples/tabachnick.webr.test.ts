// Tabachnick & Fidell, Using Multivariate Statistics: the examples (tabachnick.ts) on the book's own SPSS files (read
// by R; the tests read them from the cache that npm run data:fetch fills) against the output the book prints.

import { hoelterCn, incrementalIndices } from '../components/results/CbTabs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estimateCb, type LisrelC2 } from '../engine/cbsem';
import { toSpec } from '../model/project';
import { rScript } from '../rengine/bridge';
import { cbRequest, estimateCbLavaan } from '../rengine/lavaan';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { against, example as exampleCheck, near, same } from '../validation/record';
import { exampleModel, PACKAGE_EXAMPLES } from './packages';
import { exampleTestData } from './testData';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

/** LISREL's three printed decimals. */
const TOL = 0.0005 + 1e-9;

const example = (id: string) => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === id);
  if (!ex) throw new Error(`No example ${id}`);
  return ex;
};

// Table 14.15: the loadings (LISREL LAMBDA-X) with their standard errors.
const T1415: [string, string, number, number][] = [
  ['VERBAL', 'INFO', 2.212, 0.201],
  ['VERBAL', 'COMP', 2.048, 0.212],
  ['VERBAL', 'ARITH', 1.304, 0.173],
  ['VERBAL', 'SIMIL', 2.238, 0.226],
  ['VERBAL', 'VOCAB', 2.257, 0.202],
  ['VERBAL', 'DIGIT', 1.056, 0.213],
  ['PERFORM', 'PICTCOMP', 1.747, 0.244],
  ['PERFORM', 'PARANG', 1.257, 0.226],
  ['PERFORM', 'BLOCK', 1.851, 0.223],
  ['PERFORM', 'OBJECT', 1.609, 0.237],
  ['PERFORM', 'CODING', 0.208, 0.256],
];

// Table 14.13: LISREL 8's indices from the normal-theory WLS χ² (C2), as printed (RMSEA to four decimals).
const T1413_C2: [Exclude<keyof LisrelC2, 'independence' | 'saturated'>, number, number][] = [
  ['chisq', 71.045, TOL],
  ['pvalue', 0.00454, 0.000005 + 1e-9],
  ['rmsea', 0.0612, 0.00005 + 1e-9],
  ['rmseaLow', 0.0342, 0.00005 + 1e-9],
  ['rmseaHigh', 0.0859, 0.00005 + 1e-9],
  ['rmseaP', 0.221, TOL],
  ['ncp', 28.045, TOL],
  ['ncpLow', 8.745, TOL],
  ['ncpHigh', 55.235, TOL],
  ['aic', 117.045, TOL],
  ['caic', 212.835, TOL],
  ['ecvi', 0.673, TOL],
  ['ecviLow', 0.562, TOL],
  ['ecviHigh', 0.829, TOL],
  ['f0', 0.161, TOL],
  ['f0Low', 0.0503, 0.00005 + 1e-9],
  ['f0High', 0.317, TOL],
];
const checkC2 = (c2: LisrelC2 | undefined, who: string) => {
  expect(c2, `${who}: C2`).toBeDefined();
  for (const [k, v, tol] of T1413_C2) near(`${k} (C2, ${who})`, c2![k], v, tol);
  // The independence and saturated models' AIC, CAIC and ECVI.
  near(`independence AIC (${who})`, c2!.independence!.aic, 538.237, TOL);
  near(`independence CAIC (${who})`, c2!.independence!.caic, 584.05, TOL);
  near(`independence ECVI (${who})`, c2!.independence!.ecvi, 3.093, TOL);
  near(`saturated AIC (${who})`, c2!.saturated.aic, 132, TOL);
  near(`saturated CAIC (${who})`, c2!.saturated.caic, 406.876, TOL);
  near(`saturated ECVI (${who})`, c2!.saturated.ecvi, 0.759, TOL);
};
// LISREL's NFI and PNFI, from the minimum fit function χ² and the independence model's.
const checkPnfi = (
  fit: { chisq: number; df: number; baselineChisq: number; baselineDf: number },
  who: string,
) => {
  const idx = incrementalIndices(fit)!;
  near(`NFI (${who})`, idx.nfi, 0.864, TOL);
  near(`PNFI (${who})`, idx.pnfi, 0.675, TOL);
  near(`IFI (${who})`, idx.ifi, 0.942, TOL);
  near(`RFI (${who})`, idx.rfi, 0.826, TOL);
  // LISREL's Critical N: Hoelter's CN at α = .01.
  near(`CN (${who})`, hoelterCn(fit.chisq, fit.df, 175, 0.01)!, 168.123, 0.005);
};

describe('Tabachnick & Fidell, chapter 14: two-factor CFA of the WISC (LISREL)', () => {
  it('lavaan reproduces Tables 14.13 and 14.15', async () => {
    const id = 'tabachnick-ch14-wisc';
    const ex = example(id);
    exampleCheck(id, { title: ex.title, method: 'CB-SEM', packages: ['lavaan'], definition: ex });
    against({
      label:
        'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., section 14.6.1, Tables 14.13 and 14.15: the LISREL output printed in the book',
      url: 'https://www.pearson.com/en-gb/subject-catalog/p/using-multivariate-statistics-pearson-new-international-edition/P200000005532/9781292034546',
      level: 'published',
    });
    const r = await estimateCbLavaan(
      exampleTestData(ex)!,
      toSpec(exampleModel(ex)),
      'casewise',
      'ML',
      'product',
    );
    expect(r.converged).toBe(true);
    same('N', r.n, 175);
    same('df', r.fit.df, 43);
    near('minimum fit function χ²', r.fit.chisq, 70.236, TOL);
    same('independence model df', r.fit.baselineDf, 55);
    near('independence model χ²', r.fit.baselineChisq, 516.237, TOL);
    near('RMR', r.fit.rmr!, 0.468, TOL);
    for (const [lhs, rhs, est, se] of T1415) {
      const e = r.estimates.find((p) => p.op === '=~' && p.lhs === lhs && p.rhs === rhs);
      expect(e, `${lhs} =~ ${rhs}`).toBeDefined();
      near(`${lhs} =~ ${rhs}`, e!.est, est, TOL);
      near(`SE of ${lhs} =~ ${rhs}`, e!.se!, se, TOL);
    }
    checkC2(r.fit.c2, 'lavaan');
    checkPnfi(r.fit, 'lavaan');
    // The exported script reports C2 with lavaan's own test.
    const script = await rScript(
      'ps_cb',
      cbRequest(exampleTestData(ex)!, toSpec(exampleModel(ex)), 'casewise', 'ML', 'product'),
      'lavaan',
    );
    expect(script).toContain('lavTest(fit, test = "browne.residual.nt.model")');
    expect(script).toContain('likelihood = "wishart"');
  }, 600_000);

  it('the built-in engine reproduces them, and lavaan’s fit with the Wishart likelihood', async () => {
    const ex = example('tabachnick-ch14-wisc');
    const data = exampleTestData(ex)!;
    const spec = toSpec(exampleModel(ex));
    const r = estimateCb(data, spec, 'casewise', 'ML');
    expect(r.converged).toBe(true);
    same('N', r.n, 175);
    same('df', r.fit.df, 43);
    near('minimum fit function χ²', r.fit.chisq, 70.236, TOL);
    near('independence model χ²', r.fit.baselineChisq, 516.237, TOL);
    near('RMR', r.fit.rmr!, 0.468, TOL);
    for (const [lhs, rhs, est, se] of T1415) {
      const e = r.estimates.find((p) => p.op === '=~' && p.lhs === lhs && p.rhs === rhs);
      expect(e, `${lhs} =~ ${rhs}`).toBeDefined();
      near(`${lhs} =~ ${rhs}`, e!.est, est, TOL);
      near(`SE of ${lhs} =~ ${rhs}`, e!.se!, se, TOL);
    }
    checkC2(r.fit.c2, 'built-in');
    checkPnfi(r.fit, 'built-in');
    // Every fit measure as lavaan's with likelihood = "wishart" (RMSEA, the log-likelihood and AIC/BIC included).
    const l = await estimateCbLavaan(data, spec, 'casewise', 'ML', 'product');
    for (const k of [
      'chisq',
      'pvalue',
      'baselineChisq',
      'cfi',
      'tli',
      'rmsea',
      'rmseaLow',
      'rmseaHigh',
      'rmseaP',
      'srmr',
      'rmr',
      'logl',
      'aic',
      'bic',
    ] as const)
      near(`${k}, as lavaan`, r.fit[k]!, l.fit[k]!, 1e-4 * Math.max(1, Math.abs(l.fit[k]!)));
  }, 600_000);
});
