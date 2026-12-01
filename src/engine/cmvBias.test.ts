// The common method bias calculator (engine/cmvBias.ts) against Siemsen, Roth & Oliveira (2010), Organizational
// Research Methods 13(3): the worked numbers in the text (b ≈ .69 for 32% method variance), and the paper's model
// simulated natively with 2,000,000 cases a case (scripts/validation/siemsen2010.R → __fixtures__/cmvBias). The
// simulated slopes carry sampling error of about .001.

import { describe, expect, it } from 'vitest';
import { cmvBiasAnalysis, type CmvBiasResult } from '../analyses/cmvBias';
import { CARD_VALIDITY } from '../examples/cards/validity';
import { examplePanels, panelPreset } from '../examples/packages';
import { against, example, near, same } from '../validation/record';
import sim from './__fixtures__/cmvBias/siemsen2010.json';
import {
  deflationPoint,
  interactionDeflation,
  linearCmv,
  linearCmvProblem,
  loadingOf,
  quadraticDeflation,
  shareOf,
} from './cmvBias';

const B = 0.69;
const one = (bx: number, bz: number) => linearCmv({ sigma: [[1]], rz: [0.3], b: [bx], bz });
const two = (rxy: number, rxz: number, ryz: number) =>
  linearCmv({
    sigma: [
      [1, rxy],
      [rxy, 1],
    ],
    rz: [rxz, ryz],
    b: [B, B],
    bz: B,
  });

describe('Siemsen, Roth & Oliveira (2010): the worked numbers', () => {
  it('converts method variance and loadings (Technical Appendix): 32% is b ≈ .69, b = 1/3 is 10%', () => {
    near('b for 32% method variance', loadingOf(0.32), 0.69, 0.005);
    near('method share of b = 1/3', shareOf(1 / 3), 0.1, 1e-12);
    near('round trip', shareOf(loadingOf(0.27)), 0.27, 1e-12);
  });
  it('bivariate, a1 = .3: .524 with equal method variance, .48 with b_X = 1/3, .36 with b_Z = 1/3; r .41', () => {
    near(
      'equal 32% method variance: observed slope',
      one(loadingOf(0.32), loadingOf(0.32)).observedSlopes[0],
      0.524,
      0.0005,
    );
    near('b_X = 1/3: observed slope', one(1 / 3, B).observedSlopes[0], 0.48, 0.005);
    near('b_Z = 1/3: observed slope', one(B, 1 / 3).observedSlopes[0], 0.36, 0.005);
    near('the observed correlation, b_X = 1/3', one(1 / 3, B).observedR!, 0.41, 0.005);
    near('the observed correlation, b_Z = 1/3', one(B, 1 / 3).observedR!, 0.41, 0.005);
  });
  it('two predictors: .23 becomes .34 (all correlations .3); .06 becomes .15 (C[Y,Z] = C[X,Y] = .5)', () => {
    near('true slope, correlations .3', two(0.3, 0.3, 0.3).trueSlopes[0], 0.23, 0.005);
    near('observed slope, correlations .3', two(0.3, 0.3, 0.3).observedSlopes[0], 0.34, 0.005);
    // the paper prints .06 and .15, truncated: .0667 and .157
    const u = two(0.5, 0.3, 0.5);
    near('true slope, unequal correlations', u.trueSlopes[0], 0.0667, 0.0005);
    near('observed slope, unequal correlations', u.observedSlopes[0], 0.157, 0.001);
  });
  it('Equation 16 / 18 for uncorrelated predictors, and Figure 2’s .40 for one predictor with b = .8 and no true effect', () => {
    const b = [0.5, 0.7];
    const bz = 0.6;
    const rz = [0.3, 0.4];
    const r = linearCmv({
      sigma: [
        [1, 0],
        [0, 1],
      ],
      rz,
      b,
      bz,
    });
    const denom = 1 + b[0] ** 2 + b[1] ** 2;
    const inner = bz - b[0] * rz[0] - b[1] * rz[1];
    near(
      'Equation 18, first slope',
      r.observedSlopes[0] - r.trueSlopes[0],
      (b[0] * inner) / denom,
      1e-12,
    );
    near(
      'Equation 18, second slope',
      r.observedSlopes[1] - r.trueSlopes[1],
      (b[1] * inner) / denom,
      1e-12,
    );
    near(
      'Figure 2, K = 1',
      linearCmv({ sigma: [[1]], rz: [0], b: [0.8], bz: 0.8 }).observedSlopes[0],
      0.4,
      0.011,
    );
  });
  it('K* = 1 / r: at r = .2 five predictors, at r = .33 three, give no bias', () => {
    same5(0.2, 5);
    same5(1 / 3, 3);
    expect(deflationPoint(0.2)).toBeCloseTo(5, 12);
    function same5(r: number, k: number) {
      const eye = Array.from({ length: k }, (_, i) =>
        Array.from({ length: k }, (_, j) => (i === j ? 1 : 0)),
      );
      const x = linearCmv({ sigma: eye, rz: Array(k).fill(r), b: Array(k).fill(B), bz: B });
      near(`no bias at K = ${k}, r = ${fmt(r)}`, x.observedSlopes[0] - x.trueSlopes[0], 0, 1e-12);
    }
  });
  it('quadratic: the true effect is 2.17 times the observed one; interaction: 2.55 times (b = .69, C[X,Y] = .3)', () => {
    near('quadratic deflation', quadraticDeflation(B), 2.17, 0.01);
    near('interaction deflation', interactionDeflation(B, B, 0.3), 2.55, 0.005);
  });
  it('refuses impossible latent correlations', () => {
    expect(
      linearCmvProblem({
        sigma: [
          [1, 0.9],
          [0.9, 1],
        ],
        rz: [0.9, -0.9],
      }),
    ).toMatch(/R² ≥ 1/);
    expect(
      linearCmvProblem({
        sigma: [
          [1, 1.2],
          [1.2, 1],
        ],
        rz: [0.1, 0.1],
      }),
    ).toMatch(/positive definite/);
    expect(linearCmvProblem({ sigma: [[1]], rz: [0.3] })).toBeNull();
  });
});

const fmt = (x: number) => x.toFixed(2);

describe('the paper’s model simulated natively (2,000,000 cases a case)', () => {
  const cases: [
    string,
    ReturnType<typeof linearCmv>,
    { observed: number[] | number; r?: unknown },
  ][] = [
    ['bivariate, equal', one(B, B), sim.bivariate],
    ['bivariate, b_X = 1/3', one(1 / 3, B), sim.bivariate_bx],
    ['bivariate, b_Z = 1/3', one(B, 1 / 3), sim.bivariate_bz],
    ['two predictors, correlations .3', two(0.3, 0.3, 0.3), sim.trivariate],
    ['two predictors, unequal', two(0.5, 0.3, 0.5), sim.trivariate_unequal],
  ];
  it('linear slopes and the observed correlation', () => {
    for (const [label, plim, s] of cases) {
      const obs = ([] as number[]).concat(s.observed);
      obs.forEach((v, i) =>
        near(`${label}: observed slope ${i + 1}`, plim.observedSlopes[i], v, 0.003),
      );
      if (typeof s.r === 'number')
        near(`${label}: observed correlation`, plim.observedR!, s.r, 0.003);
    }
    const eye = Array.from({ length: 5 }, (_, i) =>
      Array.from({ length: 5 }, (_, j) => (i === j ? 1 : 0)),
    );
    const five = linearCmv({ sigma: eye, rz: Array(5).fill(0.2), b: Array(5).fill(B), bz: B });
    sim.five.observed.forEach((v, i) =>
      near(`five predictors: observed slope ${i + 1}`, five.observedSlopes[i], v, 0.003),
    );
  });
  it('quadratic and interaction terms: the true coefficient over the deflation', () => {
    near(
      'quadratic: observed coefficient',
      0.2 / quadraticDeflation(B),
      sim.quadratic.observed,
      0.003,
    );
    near(
      'interaction: observed coefficient',
      0.2 / interactionDeflation(B, B, 0.3),
      sim.interaction.observed,
      0.003,
    );
  });
});

// The home screen's example: its five cards run as the Run button runs them, against the paper's worked numbers.
it('siemsen-cmv-bias: the five cards give the paper’s worked numbers', async () => {
  const e = CARD_VALIDITY.find((x) => x.id === 'siemsen-cmv-bias')!;
  example(e.id, { title: e.title, method: 'Measurement', packages: [], definition: e });
  against({
    label:
      'Siemsen, Roth & Oliveira (2010), Organizational Research Methods 13(3): the worked numbers in the text (b = .69 for 32% method variance)',
    level: 'published',
  });
  const results: CmvBiasResult[] = [];
  for (const p of examplePanels(e)) {
    const o = cmvBiasAnalysis.parseOptions({
      ...cmvBiasAnalysis.defaults({} as never),
      ...panelPreset(p),
    })!;
    expect(cmvBiasAnalysis.blocked(o, {} as never)).toBeNull();
    results.push(await cmvBiasAnalysis.run(o, {} as never, () => {}));
  }
  const [bi, biX, multi, quad, inter] = results;
  same(
    'cards',
    results.map((r) => r.model).join(', '),
    'linear, linear, linear, quadratic, interaction',
  );
  // (the paper's .524 is b = .686 exactly, √(.32 / .68); the card's b = .69 gives .526)
  near('one predictor: observed slope', bi.rows[0].observedSlope!, 0.524, 0.002);
  near('one predictor: bias', bi.rows[0].observedSlope! - bi.rows[0].trueSlope!, 0.224, 0.002);
  near('b_X = 1/3: observed slope', biX.rows[0].observedSlope!, 0.48, 0.005);
  near('two predictors: true slope', multi.rows[0].trueSlope!, 0.23, 0.005);
  near('two predictors: observed slope', multi.rows[0].observedSlope!, 0.34, 0.005);
  near('quadratic: true / observed', quad.deflation!, 2.17, 0.01);
  near('interaction: true / observed', inter.deflation!, 2.55, 0.005);
});
