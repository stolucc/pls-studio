// The power analysis card equals semPower called directly in desktop R (scripts/validation/sempower.R): the help pages'
// a priori, post hoc and compromise examples, the power to detect a parameter of the canvas model against
// semPower.powerLav, and the RMSEA equivalence test against dynamic::equivTest and lavaan's RMSEA interval. The power
// for the RMSEA tests of close and not-close fit equals semTools::findRMSEApower, and n_max the printed Table 2 of
// Hancock & Feng (2026) (scripts/validation/rmseaFitNmax.R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { toSpec, type ModelState } from '../model/project';
import { powerAnalysis, powerInput } from '../analyses/power';
import { examplePanels, PACKAGE_EXAMPLES, panelPreset } from '../examples/packages';
import { against, example, near, same } from '../validation/record';
import { rCall } from './bridge';
import { powerR, powerScriptR, type PowerModel } from './power';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'power', 'reference.json'), 'utf8'),
);
const fitNmax = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'power', 'fit-nmax.json'), 'utf8'),
);
const F = (name: string, indicators: string[]) => ({
  id: name,
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const HS: ModelState = {
  constructs: [
    F('visual', ['x1', 'x2', 'x3']),
    F('textual', ['x4', 'x5', 'x6']),
    F('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [],
  moderations: [],
  correlations: [
    { id: 'k1', kind: 'construct', a: 'visual', b: 'textual' },
    { id: 'k2', kind: 'construct', a: 'visual', b: 'speed' },
    { id: 'k3', kind: 'construct', a: 'textual', b: 'speed' },
  ],
};
let model: PowerModel;
beforeAll(async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'lavaan', name: 'HolzingerSwineford1939', na: [] },
    'lavaan',
  );
  const data: Dataset = {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
  model = { data, spec: toSpec(HS), missing: 'casewise', estimator: 'ML' };
}, 600_000);

describe('power analysis (semPower)', () => {
  it('a priori, post hoc and compromise power equal the help pages’ examples run natively', async () => {
    const a = await powerR(
      { analysis: 'apriori', alpha: 0.05, measure: 'RMSEA', effect: 0.05, df: 200, power: 0.95 },
      null,
    );
    expect(a.n).toBe(ref.apriori.requiredN);
    expect(a.power).toBeCloseTo(ref.apriori.impliedPower, 10);
    expect(a.ncp).toBeCloseTo(ref.apriori.impliedNCP, 10);
    expect(a.chiCrit).toBeCloseTo(ref.apriori.chiCrit, 8);
    expect(a.mc).toBeCloseTo(ref.apriori.mc, 10);
    // The power curve passes through the required N with its implied power.
    expect(a.curve!.n.length).toBeGreaterThan(10);
    const p = await powerR(
      { analysis: 'posthoc', alpha: 0.05, measure: 'RMSEA', effect: 0.05, df: 200, n: 250 },
      null,
    );
    expect(p.power).toBeCloseTo(ref.posthoc.power, 10);
    expect(p.ncp).toBeCloseTo(ref.posthoc.ncp, 10);
    const at = p.curve!.n.indexOf(250);
    if (at >= 0) expect(p.curve!.power[at]).toBeCloseTo(ref.posthoc.power, 10);
    const c = await powerR(
      {
        analysis: 'compromise',
        alpha: 0.05,
        measure: 'RMSEA',
        effect: 0.08,
        df: 200,
        n: 250,
        abratio: 1,
      },
      null,
    );
    expect(c.chiCrit).toBeCloseTo(ref.compromise.chiCrit, 6);
    expect(c.alpha! / ref.compromise.impliedAlpha).toBeCloseTo(1, 6);
    expect(c.curve).toBeUndefined();
    const g = await powerR(
      {
        analysis: 'apriori',
        alpha: 0.05,
        measure: 'AGFI',
        effect: 0.95,
        df: 100,
        p: 20,
        power: 0.8,
      },
      null,
    );
    expect(g.n).toBe(ref.agfi.requiredN);
    expect(g.fmin).toBeCloseTo(ref.agfi.fmin, 10);
    const script = await powerScriptR(
      { analysis: 'apriori', alpha: 0.05, measure: 'RMSEA', effect: 0.05, df: 200, power: 0.95 },
      null,
    );
    expect(script).toContain(
      'pw <- semPower.aPriori(effect = 0.05, effect.measure = "RMSEA", alpha = 0.05, power = 0.95, df = 200)',
    );
  }, 600_000);

  it('each effect measure and the alpha/beta ratio reach semPower: one misfit stated five ways needs one N', async () => {
    // One misfit on 50 df with 20 observed variables: RMSEA .06, so F0 = df * RMSEA^2 (Steiger's definition),
    // Mc = exp(-F0 / 2) (McDonald), GFI = p / (p + 2 F0) and AGFI = 1 - p(p + 1) / (2 df) * (1 - GFI).
    const df = 50;
    const p = 20;
    const f0 = df * 0.06 ** 2;
    const gfi = p / (p + 2 * f0);
    const stated = {
      RMSEA: 0.06,
      F0: f0,
      Mc: Math.exp(-f0 / 2),
      GFI: gfi,
      AGFI: 1 - ((p * (p + 1)) / (2 * df)) * (1 - gfi),
    } as const;
    const ns: number[] = [];
    for (const [measure, effect] of Object.entries(stated)) {
      const r = await powerR(
        {
          analysis: 'apriori',
          alpha: 0.05,
          measure: measure as keyof typeof stated,
          effect,
          df,
          p,
          power: 0.8,
        },
        null,
      );
      expect(r.fmin, measure).toBeCloseTo(f0, 8);
      ns.push(r.n!);
      const script = await powerScriptR(
        {
          analysis: 'apriori',
          alpha: 0.05,
          measure: measure as keyof typeof stated,
          effect,
          df,
          p,
          power: 0.8,
        },
        null,
      );
      expect(script).toContain(`effect.measure = "${measure}"`);
    }
    expect(new Set(ns).size).toBe(1);
    // The alpha/beta ratio: the compromise analysis returns the ratio it was asked for, and a larger ratio a larger alpha.
    const ratios = [0.5, 1, 4];
    const alphas: number[] = [];
    for (const abratio of ratios) {
      const c = await powerR(
        {
          analysis: 'compromise',
          alpha: 0.05,
          measure: 'RMSEA',
          effect: 0.06,
          df,
          n: 150,
          abratio,
        },
        null,
      );
      expect(c.abratio).toBeCloseTo(abratio, 6);
      expect(c.alpha! / c.beta!).toBeCloseTo(abratio, 6);
      alphas.push(c.alpha!);
    }
    expect(alphas[0]).toBeLessThan(alphas[1]);
    expect(alphas[1]).toBeLessThan(alphas[2]);
  }, 600_000);

  it('the power to detect a covariance of the canvas model equals semPower.powerLav', async () => {
    const param = { lhs: 'visual', op: '~~' as const, rhs: 'textual', value: 0 };
    const a = await powerR(
      { analysis: 'parameter', alpha: 0.05, type: 'apriori', power: 0.8, param },
      model,
    );
    expect(a.estimate).toBeCloseTo(ref.parameter.estimate, 6);
    expect(a.n).toBe(ref.parameter.apriori.requiredN);
    expect(a.fmin).toBeCloseTo(ref.parameter.apriori.fmin, 8);
    expect(a.power).toBeCloseTo(ref.parameter.apriori.impliedPower, 8);
    expect(a.df).toBe(1);
    expect(a.sampleN).toBe(301);
    const p = await powerR(
      { analysis: 'parameter', alpha: 0.05, type: 'posthoc', n: 100, param },
      model,
    );
    expect(p.power).toBeCloseTo(ref.parameter.posthoc.power, 8);
    expect(p.ncp).toBeCloseTo(ref.parameter.posthoc.ncp, 6);
    await expect(
      powerR(
        {
          analysis: 'parameter',
          alpha: 0.05,
          type: 'posthoc',
          n: 100,
          param: { ...param, rhs: 'nope' },
        },
        model,
      ),
    ).rejects.toThrow(/not in the model/);
    await expect(
      powerR(
        {
          analysis: 'parameter',
          alpha: 0.05,
          type: 'posthoc',
          n: 100,
          param: { lhs: 'visual', op: '~', rhs: 'textual', value: 0 },
        },
        model,
      ),
    ).rejects.toThrow(/not a free parameter/);
    expect(
      await powerScriptR(
        { analysis: 'parameter', alpha: 0.05, type: 'apriori', power: 0.8, param },
        model,
      ),
    ).toContain('fit0 <- lavaan(pt0, sample.cov = Sigma');
  }, 600_000);

  it('the RMSEA equivalence test: the T-size RMSEA is lavaan’s 90% upper limit; the cutoffs dynamic::equivTest’s', async () => {
    const e = ref.equivalence;
    const m = await powerR({ analysis: 'equivalence', alpha: 0.05, source: 'model' }, model);
    expect(m.chisq).toBeCloseTo(e.chisq, 6);
    expect(m.rmsea).toBeCloseTo(e.rmsea, 8);
    expect(m.rmseaT).toBeCloseTo(e.rmseaUpper90, 6);
    expect(Number(m.rmseaT!.toFixed(3))).toBe(e.dynamicRmseaT);
    expect(m.cutoffs!.map((x) => Number(x.toFixed(3)))).toEqual(e.dynamicCutoffs);
    expect(m.verdict).toBe('mediocre');
    const manual = await powerR(
      { analysis: 'equivalence', alpha: 0.05, source: 'manual', chisq: e.chisq, df: e.df, n: e.n },
      null,
    );
    expect(manual.rmseaT).toBeCloseTo(m.rmseaT!, 10);
    // T below its df's alpha-quantile: no noncentrality, a T-size RMSEA of zero.
    expect(
      (
        await powerR(
          { analysis: 'equivalence', alpha: 0.05, source: 'manual', chisq: 5, df: 24, n: 301 },
          null,
        )
      ).rmseaT,
    ).toBe(0);
  }, 600_000);

  it('power for the RMSEA tests of close and not-close fit equals semTools::findRMSEApower', async () => {
    const f = fitNmax.rmseaFit;
    for (const test of ['close', 'notclose'] as const) {
      const x = f[test];
      const r = await powerR(
        {
          analysis: 'rmseafit',
          alpha: 0.05,
          test,
          e0: x.e0,
          ea: x.ea,
          df: x.df,
          type: 'apriori',
          power: 0.8,
        },
        null,
      );
      // The smallest N with the target power: semTools' power at it reaches .80, at one fewer it does not.
      expect(r.n).toBe(x.n);
      expect(r.power).toBeCloseTo(x.power, 10);
      expect(x.powerBelow).toBeLessThan(0.8);
      expect(r.ncp0).toBeCloseTo((x.n - 1) * x.df * x.e0 ** 2, 10);
      expect(r.engine.package).toBe('stats');
    }
    const ph = f.posthoc;
    const r = await powerR(
      {
        analysis: 'rmseafit',
        alpha: 0.05,
        test: 'notclose',
        e0: ph.e0,
        ea: ph.ea,
        df: ph.df,
        type: 'posthoc',
        n: ph.n,
      },
      null,
    );
    expect(r.power).toBeCloseTo(ph.power, 10);
    expect(r.curve!.n.length).toBeGreaterThan(10);
    // εa on the wrong side of ε0 is refused.
    await expect(
      powerR(
        {
          analysis: 'rmseafit',
          alpha: 0.05,
          test: 'close',
          e0: 0.05,
          ea: 0.01,
          df: 10,
          type: 'posthoc',
          n: 200,
        },
        null,
      ),
    ).rejects.toThrow(/close fit needs the alternative RMSEA above/);
  }, 600_000);

  it('n_max reproduces Hancock & Feng’s (2026) Table 2 and their covariate example', async () => {
    const t2 = fitNmax.nmax;
    const gammas = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
    for (const [i, gamma] of gammas.entries()) {
      const r = await powerR({ analysis: 'nmax', alpha: 0.05, power: 0.8, gamma, rho: 0.7 }, null);
      expect(r.lambda).toBeCloseTo(t2.lambda, 6);
      expect(r.grid!.rho).toEqual(t2.rho);
      const printed = [...t2.printed[i]];
      // The paper prints 783 for γ = .1, ρ = 0; its eq. 6 gives 781.96, so 782.
      if (gamma === 0.1) printed[9] = 782;
      expect(r.grid!.n).toEqual(printed);
      expect(r.n).toBe(printed[2]);
    }
    const ex = t2.covariateExample;
    const c = await powerR(
      { analysis: 'nmax', alpha: 0.05, power: 0.8, gamma: ex.gamma, rho: ex.rho },
      null,
    );
    expect(c.nExact).toBeCloseTo(ex.nExact, 2);
    expect(c.n).toBe(ex.n);
    const script = await powerScriptR(
      { analysis: 'nmax', alpha: 0.05, power: 0.8, gamma: 0.3, rho: 0.7 },
      null,
    );
    expect(script).toContain('n_max_at <- function(r) lambda / -log(1 - gamma^2 * (1 - r^2)) + 1');
    // (a target power at or below alpha has no noncentrality: refused with a reason, not uniroot's error)
    await expect(
      powerR({ analysis: 'nmax', alpha: 0.05, power: 0.05, gamma: 0.3, rho: 0.7 }, null),
    ).rejects.toThrow(/target power must be above alpha/);
  }, 600_000);
});

// The home-screen example: each card as the example opens it, the df from the Holzinger & Swineford CFA (24).
it('the power-planning example’s cards equal semTools and Hancock & Feng’s Table 2', async () => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'hancock-power-planning')!;
  example(ex.id, { title: ex.title, method: 'Analyses', packages: ['stats'], definition: ex });
  against({
    label:
      'semTools::findRMSEApower and Hancock & Feng (2026), Table 2, scripts/validation/rmseaFitNmax.R',
    script: 'scripts/validation/rmseaFitNmax.R',
    level: 'native',
  });
  const [fit, nmax] = examplePanels(ex).map(
    (panel) => powerAnalysis.parseOptions(panelPreset(panel))!,
  );
  const ctx = { cb: { fit: { df: 24 } } } as unknown as Parameters<typeof powerInput>[1];
  const f = await powerR(powerInput(fit, ctx), null);
  same('df of the Holzinger & Swineford CFA', f.df!, 24);
  // semTools: the power at N reaches .80 and at N − 1 does not (desktop: N = 422).
  same('N for the test of not-close fit', f.n!, 422);
  near('its power (semTools: 0.8007516578; at 421, 0.7993636817)', f.power!, 0.8007516578, 1e-8);
  const at301 = await powerR(powerInput({ ...fit, fitType: 'posthoc', n: 301 }, ctx), null);
  near('power at the data’s N = 301 (semTools: 0.5852045)', at301.power!, 0.5852045, 1e-6);
  const n = await powerR(powerInput(nmax, ctx), null);
  same('n_max for γ = .30, |ρ| ≤ .70 (the paper: 169)', n.n!, 169);
  same('Table 2 row for γ = .30', n.grid!.n.join(' '), fitNmax.nmax.printed[2].join(' '));
}, 600_000);

// Hancock & French (2013), "Power analysis in structural equation modeling", in Hancock & Mueller (eds.), SEM: A Second
// Course, 2nd ed., Table 4.1: the N an α = .05 test of not-close fit (ε0 = .05) needs for power .70, .80 and .90 when
// the model's RMSEA is ε1 = .00, .02 or .04, df 5 to 250 (from MacCallum, Browne & Sugawara's 1996 programs).
it('the test of not-close fit reproduces Hancock & French’s Table 4.1', async () => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'hancock-power-planning')!;
  example(ex.id, { title: ex.title, method: 'Analyses', packages: ['stats'], definition: ex });
  against({
    label:
      'Hancock & French (2013), in Hancock & Mueller (eds.), Structural Equation Modeling: A Second Course, 2nd ed., Table 4.1',
    level: 'published',
  });
  // df: [ε1 = .00 at power .70, .80, .90; ε1 = .02 …; ε1 = .04 …]
  const TABLE: [number, number[]][] = [
    [5, [929, 1099, 1354, 1379, 1707, 2234, 9616, 12568, 17328]],
    [10, [586, 690, 842, 821, 997, 1273, 4930, 6406, 8786]],
    [15, [452, 530, 644, 616, 741, 934, 3364, 4349, 5936]],
    [20, [377, 441, 535, 505, 604, 756, 2579, 3319, 4510]],
    [30, [294, 343, 414, 386, 458, 567, 1789, 2285, 3081]],
    [50, [217, 252, 303, 278, 328, 402, 1150, 1451, 1933]],
    [65, [186, 216, 259, 237, 278, 339, 924, 1158, 1532]],
    [70, [178, 207, 248, 226, 266, 323, 870, 1088, 1236]],
    [100, [145, 168, 201, 183, 213, 258, 655, 811, 917]],
    [150, [116, 134, 160, 144, 168, 202, 481, 590, 662]],
    [250, [88, 101, 120, 108, 125, 150, 333, 403, 450]],
  ];
  // The book's last column (ε1 = .04, power .90) from df = 70 on is wrong: it falls below what MacCallum et al.'s
  // formula gives (df 70: 1,436, not 1,236; df 250: 511, not 450), and at df 75 it is below the column for power
  // .80 at df 70. These cells are checked against the formula (R's qchisq/pchisq, scripts below) instead.
  // Table 4.2's df = 1 column: the noncentrality an α = .05 test needs for each power (n_max's λ).
  for (const [power, lambda] of [
    [0.1, 0.43],
    [0.5, 3.84],
    [0.7, 6.17],
    [0.8, 7.85],
    [0.9, 10.51],
    [0.95, 12.99],
  ] as const) {
    const r = await powerR({ analysis: 'nmax', alpha: 0.05, power, gamma: 0.3, rho: 0.7 }, null);
    near(`λ for power ${power}, df 1 (Table 4.2)`, r.lambda!, lambda, 0.005);
  }
  const FORMULA: Record<number, number> = { 70: 1436, 100: 1059, 150: 760, 250: 511 };
  for (const [df, row] of TABLE) {
    let k = 0;
    for (const ea of [0, 0.02, 0.04])
      for (const power of [0.7, 0.8, 0.9]) {
        const r = await powerR(
          {
            analysis: 'rmseafit',
            alpha: 0.05,
            test: 'notclose',
            e0: 0.05,
            ea,
            df,
            type: 'apriori',
            power,
          },
          null,
        );
        const printed = row[k++];
        if (ea === 0.04 && power === 0.9 && df >= 70) {
          expect(r.n, `df ${df}, ε1 ${ea}, power ${power} (formula)`).toBe(FORMULA[df]);
          expect(printed).toBeLessThan(FORMULA[df]);
        } else same(`N, df ${df}, ε1 = ${ea}, power ${power}`, r.n!, printed);
      }
  }
}, 900_000);
