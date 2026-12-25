// Agresti, A. (2010), Analysis of Ordinal Categorical Data (2nd ed.), Section 3.4.4, Tables 3.3–3.4: mental
// impairment (well, mild, moderate, impaired) of 40 adults on a life-events index and SES (1 high, 0 low), a
// cumulative logit model fitted by SAS PROC LOGISTIC. The regression card fits it by MASS::polr, which writes
// logit P(Y <= j) = zeta_j - x'b where SAS writes alpha_j + x'beta, so its coefficients and their limits are SAS's
// with the sign changed; the thresholds are SAS's intercepts. Checked: the estimates and standard errors (4
// decimals), the profile-likelihood limits of the coefficients, each term's likelihood-ratio test and SAS's score
// test of the proportional-odds assumption, χ²(4) = 2.3255, p .6761. The same data as frequency weights (one row per
// distinct case) must give the same tests.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near, same } from '../validation/record';
import { regressionR, regressionScriptR, type RegressionInput } from './regression';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const SOURCE = {
  label:
    'Agresti, A. (2010). Analysis of Ordinal Categorical Data (2nd ed.), Section 3.4.4, Tables 3.3–3.4 (mental impairment by life events and SES)',
  url: 'https://dx.doi.org/10.1002/9780470594001',
};

// Table 3.3, subjects 1–40: impairment (1 well … 4 impaired), SES, life events
const IMPAIRMENT = [
  ...Array(12).fill(1),
  ...Array(12).fill(2),
  ...Array(7).fill(3),
  ...Array(9).fill(4),
];
const SES = [
  1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 0, 1, 1,
  1, 0, 0, 0, 1, 0, 0,
];
const LIFE = [
  1, 9, 4, 3, 2, 0, 1, 3, 3, 7, 1, 2, 5, 6, 3, 1, 8, 2, 5, 5, 9, 3, 3, 1, 0, 4, 3, 9, 6, 4, 3, 8, 2,
  7, 5, 4, 4, 8, 8, 9,
];
const mental: Dataset = {
  names: ['impairment', 'ses', 'life'],
  cols: [Float64Array.from(IMPAIRMENT), Float64Array.from(SES), Float64Array.from(LIFE)],
};

const input: RegressionInput = {
  outcome: 'impairment',
  predictors: ['life', 'ses'],
  categorical: [],
  interactions: [],
  family: 'ordinal',
  link: 'logistic',
  trials: '',
  weights: '',
  se: 'model',
  cluster: '',
  confidence: 0.95,
};

describe('Agresti (2010), Table 3.4: a cumulative logit model for mental impairment', () => {
  it('reproduces the estimates, profile limits, likelihood-ratio tests and the score test of proportional odds', async () => {
    cite(SOURCE);
    const r = await regressionR(mental, { ...input, ciMethod: 'profile' });
    same('interval method', r.ciMethod ?? '', 'profile');
    const term = (t: string) => r.coefficients.find((c) => c.term === t)!;
    // (SAS: life -0.3189 (0.1210), ses 1.1112 (0.6109); polr's sign is the opposite)
    near('life', term('life').est, 0.3189, 6e-5);
    near('life SE', term('life').se, 0.121, 6e-5);
    near('ses', term('ses').est, -1.1112, 6e-5);
    near('ses SE', term('ses').se, 0.6109, 6e-5);
    // profile-likelihood 95% limits (SAS: life -0.5718, -0.0920; ses -0.0641, 2.3471)
    near('life lower', term('life').ciLow, 0.092, 6e-5);
    near('life upper', term('life').ciHigh, 0.5718, 1e-4);
    near('ses lower', term('ses').ciLow, -2.3471, 1e-4);
    near('ses upper', term('ses').ciHigh, 0.0641, 6e-5);
    // the thresholds are SAS's intercepts
    [
      [-0.2819, 0.6423],
      [1.2128, 0.6607],
      [2.2094, 0.721],
    ].forEach(([est, se], j) => {
      near(`threshold ${j + 1}`, r.thresholds[j].est, est, 6e-5);
      near(`threshold ${j + 1} SE`, r.thresholds[j].se, se, 6e-5);
    });
    // LR statistics: life 7.78 (p .0053), ses 3.43 (p .0641)
    const lr = (t: string) => r.termTests!.find((x) => x.term === t)!;
    near('LR life', lr('life').stat, 7.78, 6e-3);
    same('LR life df', lr('life').df, 1);
    near('LR life p', lr('life').p, 0.0053, 6e-5);
    near('LR ses', lr('ses').stat, 3.43, 6e-3);
    near('LR ses p', lr('ses').p, 0.0641, 6e-5);
    // Score test for the proportional odds assumption: 2.3255 on 4 df, p .6761
    near('score test', r.equalSlopes!.stat, 2.3255, 1e-4);
    same('score test df', r.equalSlopes!.df, 4);
    near('score test p', r.equalSlopes!.p, 0.6761, 6e-5);
  }, 600_000);

  it('keeps Wald limits by default, and gives the same tests from frequency weights', async () => {
    const wald = await regressionR(mental, input);
    same('interval method', wald.ciMethod ?? '', 'wald');
    const life = wald.coefficients.find((c) => c.term === 'life')!;
    near('Wald lower', life.ciLow, life.est - 1.959963985 * life.se, 1e-9);
    // one row per distinct (impairment, ses, life) with its count
    const key = IMPAIRMENT.map((y, i) => `${y},${SES[i]},${LIFE[i]}`);
    const counts = new Map<string, number>();
    key.forEach((k) => counts.set(k, (counts.get(k) ?? 0) + 1));
    const rows = [...counts.entries()].map(([k, n]) => [...k.split(',').map(Number), n]);
    expect(rows.length).toBeLessThan(40);
    const grouped: Dataset = {
      names: ['impairment', 'ses', 'life', 'n'],
      cols: [0, 1, 2, 3].map((j) => Float64Array.from(rows, (r) => r[j])),
    };
    const w = await regressionR(grouped, { ...input, weights: 'n' });
    near('weighted score test', w.equalSlopes!.stat, wald.equalSlopes!.stat, 1e-8);
    near('weighted LR life', w.termTests![0].stat, wald.termTests![0].stat, 1e-6);
    // the exported script carries the tests and, when chosen, the profile limits
    const script = await regressionScriptR(mental, { ...input, ciMethod: 'profile' });
    expect(script).toContain('drop1(fit, test = "Chisq")');
    expect(script).toContain('confint(fit, level = 0.95)');
  }, 600_000);
});
