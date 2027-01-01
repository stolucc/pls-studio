// Wieand, S., Gail, M. H., James, B. R., & James, K. L. (1989). A family of nonparametric statistics for comparing
// diagnostic markers with paired or unpaired data. Biometrika, 76(3), 585–592: the pancreatic cancer markers CA 19-9
// (y1) and CA 125 (y2) in 90 cases and 51 controls (pancreatitis). Stata's [R] rocreg manual, example 3, estimates
// the partial AUC up to a false-positive rate of 0.5 nonparametrically (Dodd & Pepe 2003), with a case–control
// bootstrap of 1,000 samples (bseed(8378923) bootcc):
//   y1: pAUC .3932462, bootstrap std. err. .0219031, percentile 95% CI .3489107 to .4338235
//   y2: pAUC .2496732, bootstrap std. err. .0362569, percentile 95% CI .1837691 to .3224946
//   H0: equal pAUC values, p .001023 (Wald, the joint bootstrap variance)
// The data are the Fred Hutchinson Diagnostic and Biomarkers Statistical Center's wiedat2b.dta, without a licence:
// they are read from .cache/wieand1989/wiedat2b.csv (d: 1 = case), and the test is skipped without it.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { DATA_CACHE } from '../examples/testData';
import { cite, near } from '../validation/record';
import { rocR, rocScriptR, type RocInput } from './roc';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const FILE = join(DATA_CACHE, 'wieand1989', 'wiedat2b.csv');

const input = (p: Partial<RocInput>): RocInput => ({
  response: 'd',
  positive: null,
  source: 'column',
  predictor: 'y1',
  predictors: [],
  direction: '<',
  ciMethod: 'delong',
  bootN: 1000,
  cutpoint: 'youden',
  compare: 'none',
  compareMethod: 'delong',
  predictor2: '',
  group: '',
  pauc: { focus: 'specificity', from: 0.5, to: 1, correct: false, method: 'empirical' },
  seed: 8378923,
  confidence: 0.95,
  ...p,
});

describe.skipIf(!existsSync(FILE))(
  'Wieand et al. (1989), Stata’s rocreg example 3: partial AUC',
  () => {
    const data = () => parseCsv(readFileSync(FILE, 'utf8')).dataset;

    it('the empirical estimator reproduces the partial AUCs exactly; pROC’s trapezoid differs slightly', async () => {
      const d = data();
      expect(d.cols[0].length).toBe(141);
      for (const [v, pauc] of [
        ['y1', 0.3932462],
        ['y2', 0.2496732],
      ] as const) {
        const r = await rocR(d, input({ predictor: v }));
        expect(r.partial!.method).toBe('empirical');
        near(`${v}: pAUC(.5)`, r.partial!.value, pauc, 5e-8);
        const t = await rocR(
          d,
          input({ predictor: v, pauc: { ...input({}).pauc!, method: undefined } }),
        );
        expect(Math.abs(t.partial!.value - pauc)).toBeGreaterThan(2e-4);
      }
    }, 600_000);

    it('the case–control bootstrap gives Stata’s percentile intervals within Monte Carlo error', async () => {
      const d = data();
      for (const [v, lo, hi] of [
        ['y1', 0.3489107, 0.4338235],
        ['y2', 0.1837691, 0.3224946],
      ] as const) {
        const r = await rocR(d, input({ predictor: v, ciMethod: 'bootstrap' }));
        // (1,000 bootstrap samples: a percentile endpoint moves by about .005 with the seed)
        near(`${v}: lower`, r.partial!.ciLow!, lo, 0.012);
        near(`${v}: upper`, r.partial!.ciHigh!, hi, 0.012);
      }
    }, 600_000);

    it('the paired bootstrap test of the two partial AUCs gives Stata’s p within Monte Carlo error', async () => {
      const r = await rocR(
        data(),
        input({ compare: 'paired', predictor2: 'y2', compareMethod: 'bootstrap' }),
      );
      const k = r.comparison!;
      expect(k.partial).toBe(true);
      near('pAUC y1', k.aucs[0], 0.3932462, 5e-8);
      near('pAUC y2', k.aucs[1], 0.2496732, 5e-8);
      // Stata: p .001023, |z| 3.284; the bootstrap standard deviation of the difference moves with the seed
      near('|D|', Math.abs(k.statistic), 3.284, 0.3);
      expect(k.p).toBeLessThan(0.005);
    }, 600_000);

    it('Pepe (2003), Example 5.2: the trapezoid partial AUCs up to FPR .2 and their paired bootstrap test', async () => {
      cite({
        label:
          'Pepe, M. S. (2003). The statistical evaluation of medical tests for classification and prediction. Oxford University Press, Example 5.2 (pp. 109–110) and p. 125: empirical partial AUCs of CA 19-9 and CA 125 for FPF up to 0.2 (0.14 and 0.05), their difference significant on its bootstrap distribution (p < 0.001; 5000 samples)',
        url: 'https://dx.doi.org/10.1093/oso/9780198509844.001.0001',
      });
      const r = await rocR(
        data(),
        input({
          compare: 'paired',
          predictor2: 'y2',
          compareMethod: 'bootstrap',
          bootN: 5000,
          seed: 1,
          pauc: { focus: 'specificity', from: 0.8, to: 1, correct: false },
        }),
      );
      const k = r.comparison!;
      expect(k.partial).toBe(true);
      // The book prints two decimals; pROC's trapezoid gives .1427 and .0452.
      near('pAUC(0.2) CA 19-9', k.aucs[0], 0.14, 0.005);
      near('pAUC(0.2) CA 125', k.aucs[1], 0.05, 0.005);
      expect(k.p).toBeLessThan(0.001);
      // Its full AUCs: 0.86 and 0.71.
      near('AUC CA 19-9', r.auc, 0.86, 0.005);
    }, 600_000);

    it('the exported script writes the estimator out', async () => {
      const s = await rocScriptR(data(), input({ ciMethod: 'bootstrap' }));
      expect(s).toContain('placement <- vapply(cases, function(a) mean(controls >= a), 0)');
      expect(s).toContain('t1 <- 0.5');
      expect(s).not.toContain('partial <- auc(curve');
    }, 300_000);
  },
);
