// The Bayesian SEM card's INLAvaan engine in R (webR; or desktop R with
// PS_NATIVE_R=1) against the native check (scripts/validation/inlavaan.R, which
// found the app equal to direct INLAvaan calls): INLAvaan's ?acfa example
// (Holzinger & Swineford, unit variances) and its ?asem example as the home
// screen opens it (Political Democracy, labels a, b, c). Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { exampleModel, PACKAGE_EXAMPLES } from '../examples/packages';
import { makeCovariancesExplicit, newId, toSpec, type ModelState } from '../model/project';
import { parseLavaanSyntax } from '../model/syntax';
import { cite, near } from '../validation/record';
import { rCall } from './bridge';
import { bsemR, bsemScriptR, type BsemOptions, type BsemResult } from './bsem';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'inlavaan', 'reference.json'),
    'utf8',
  ),
) as Record<string, any>;
const dataset = async (name: string): Promise<Dataset> => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'lavaan', name, na: [] },
    'lavaan',
  );
  return {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
};
const key = (p: { lhs: string; op: string; rhs: string }) =>
  p.op === '~~' && p.lhs > p.rhs ? `${p.rhs}~~${p.lhs}` : `${p.lhs}${p.op}${p.rhs}`;
/** Every posterior summary and fit measure as the native run recorded it (webR's arithmetic differs in the last digits). */
function same(r: BsemResult, want: { parameters: any[]; fit: Record<string, number> }) {
  expect(r.parameters).toHaveLength(want.parameters.length);
  for (const w of want.parameters) {
    const p = r.parameters.find((x) => key(x) === key(w))!;
    for (const k of ['mean', 'sd', 'median', 'low', 'high'] as const)
      expect(Math.abs(p[k]! - w[k]) / Math.max(1, Math.abs(w[k])), `${key(w)} ${k}`).toBeLessThan(
        1e-5,
      );
  }
  for (const k of ['ppp', 'dic', 'pDic', 'margLogLik', 'waic', 'looic', 'brmsea', 'bcfi'])
    expect(
      Math.abs(r.fit[k as 'dic']! - want.fit[k]) / Math.max(1, Math.abs(want.fit[k])),
      k,
    ).toBeLessThan(1e-3);
}
const O: BsemOptions = {
  engine: 'inlavaan',
  identification: 'unit',
  chains: 3,
  burnin: 500,
  sample: 1000,
};

describe('Bayesian SEM by INLAvaan', () => {
  it('?acfa: Holzinger & Swineford with unit factor variances, as natively', async () => {
    const F = (name: string, indicators: string[]) => ({
      id: newId('c'),
      name,
      type: 'factor' as const,
      mode: 'A' as const,
      indicators,
      x: 0,
      y: 0,
      side: 'left' as const,
    });
    const m: ModelState = makeCovariancesExplicit({
      constructs: [
        F('visual', ['x1', 'x2', 'x3']),
        F('textual', ['x4', 'x5', 'x6']),
        F('speed', ['x7', 'x8', 'x9']),
      ],
      paths: [],
      moderations: [],
    });
    const r = await bsemR(
      await dataset('HolzingerSwineford1939'),
      toSpec(m),
      'casewise',
      O,
      1234,
      0.95,
    );
    same(r, ref.acfa);
    expect(r.engine.package).toBe('INLAvaan');
    expect(r.converged).toBe(true);
    expect(r.intervals).toBe('marginals');
    expect(r.diagnostics!.nmadMax).toBeLessThan(0.1);
    expect(r.maxRhat).toBeNull();
  }, 900_000);
  it('?asem: the home screen’s example opens the card as the help page fits it, as natively', async () => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'inlavaan-poldem')!;
    const { kind: _k, ...o } = ex.panel as { kind: 'bsem' } & BsemOptions;
    expect(o).toEqual({ ...O, identification: 'marker' });
    const data = await dataset('PoliticalDemocracy');
    const r = await bsemR(data, toSpec(exampleModel(ex)), 'casewise', o, 1234, 0.95);
    same(r, ref.asem);
    // (the equal loadings: labels a, b, c in 1960 and 1965)
    const a = r.parameters.filter((p) => p.label === 'a');
    expect(a).toHaveLength(2);
    expect(a[0].mean).toBe(a[1].mean);
    expect(r.fit.ppp).toBeGreaterThan(0.3);
    const script = await bsemScriptR(data, toSpec(exampleModel(ex)), 'casewise', o, 1234, 0.95);
    expect(script).toMatch(/library\(INLAvaan\)/);
    expect(script).toMatch(
      /fit <- asem\(model, data = data, auto\.cov\.y = FALSE, std\.lv = FALSE, dp = dp, nsamp = 1000, verbose = FALSE\)/,
    );
  }, 900_000);
  // Jamil & Rue (2026), arXiv:2604.00671, section 2: summary(fit) of Bollen's Political Democracy model (no labels,
  // six residual covariances), INLAvaan 0.3.3. The loadings, regressions and variances are the skew-normal
  // marginals' summaries, with no random draw: equal to the printed digits. The residual covariances come from
  // 1,000 copula draws (no seed printed): within Monte Carlo error.
  it('Jamil & Rue (2026): the Political Democracy posterior summaries as printed', async () => {
    cite({
      label:
        'Jamil, H., & Rue, H. (2026). INLAvaan: fast approximate Bayesian structural equation modelling in R. arXiv:2604.00671, section 2: summary() of the Political Democracy model',
      url: 'https://arxiv.org/abs/2604.00671',
    });
    const syntax = [
      'ind60 =~ x1 + x2 + x3',
      'dem60 =~ y1 + y2 + y3 + y4',
      'dem65 =~ y5 + y6 + y7 + y8',
      'dem60 ~ ind60',
      'dem65 ~ ind60 + dem60',
      'y1 ~~ y5',
      'y2 ~~ y4 + y6',
      'y3 ~~ y7',
      'y4 ~~ y8',
      'y6 ~~ y8',
    ].join('\n');
    const r = await bsemR(
      await dataset('PoliticalDemocracy'),
      toSpec(parseLavaanSyntax(syntax).model),
      'casewise',
      { ...O, identification: 'marker' },
      1234,
      0.95,
    );
    // [lhs, op, rhs, estimate, SD, 2.5%, 97.5%]
    const printed: [string, string, string, number, number, number, number][] = [
      ['ind60', '=~', 'x2', 2.221, 0.148, 1.951, 2.534],
      ['ind60', '=~', 'x3', 1.841, 0.156, 1.548, 2.161],
      ['dem60', '=~', 'y2', 1.312, 0.196, 0.954, 1.722],
      ['dem60', '=~', 'y3', 1.092, 0.153, 0.808, 1.41],
      ['dem60', '=~', 'y4', 1.327, 0.166, 1.033, 1.683],
      ['dem65', '=~', 'y6', 1.227, 0.181, 0.904, 1.614],
      ['dem65', '=~', 'y7', 1.32, 0.169, 1.02, 1.684],
      ['dem65', '=~', 'y8', 1.316, 0.176, 1.007, 1.696],
      ['dem60', '~', 'ind60', 1.452, 0.398, 0.69, 2.254],
      ['dem65', '~', 'ind60', 0.548, 0.238, 0.091, 1.025],
      ['dem65', '~', 'dem60', 0.845, 0.1, 0.662, 1.053],
      ['x1', '~~', 'x1', 0.09, 0.022, 0.053, 0.138],
      ['x2', '~~', 'x2', 0.132, 0.067, 0.03, 0.283],
      ['x3', '~~', 'x3', 0.509, 0.101, 0.341, 0.735],
      ['y1', '~~', 'y1', 2.138, 0.527, 1.246, 3.302],
      ['y2', '~~', 'y2', 7.805, 1.455, 5.354, 11.034],
      ['y3', '~~', 'y3', 5.5, 1.083, 3.71, 7.939],
      ['y4', '~~', 'y4', 3.32, 0.811, 1.917, 5.085],
      ['y5', '~~', 'y5', 2.598, 0.554, 1.677, 3.837],
      ['y6', '~~', 'y6', 5.264, 0.974, 3.622, 7.425],
      ['y7', '~~', 'y7', 3.712, 0.803, 2.371, 5.502],
      ['y8', '~~', 'y8', 3.443, 0.754, 2.154, 5.103],
      ['ind60', '~~', 'ind60', 0.46, 0.09, 0.311, 0.663],
      ['dem60', '~~', 'dem60', 3.918, 0.942, 2.354, 6.028],
      ['dem65', '~~', 'dem65', 0.265, 0.189, 0.026, 0.721],
    ];
    for (const [lhs, op, rhs, est, sd, lo, hi] of printed) {
      const p = r.parameters.find((x) => key(x) === key({ lhs, op, rhs }));
      expect(p, `${lhs} ${op} ${rhs}`).toBeDefined();
      const name = `${lhs} ${op} ${rhs}`;
      near(`${name}: estimate`, p!.mean, est, 0.0011);
      near(`${name}: SD`, p!.sd, sd, 0.0011);
      near(`${name}: 2.5%`, p!.low, lo, 0.0011);
      near(`${name}: 97.5%`, p!.high, hi, 0.0011);
    }
    const covariances: [string, string, number, number][] = [
      ['y1', 'y5', 0.696, 0.387],
      ['y2', 'y4', 1.293, 0.722],
      ['y2', 'y6', 2.164, 0.755],
      ['y3', 'y7', 0.905, 0.645],
      ['y4', 'y8', 0.346, 0.477],
      ['y6', 'y8', 1.364, 0.574],
    ];
    // (1,000 draws: the Monte Carlo SE of a mean is SD/√1000, about .03 SD; 3 of them allowed)
    for (const [a, b, est, sd] of covariances) {
      const p = r.parameters.find((x) => key(x) === key({ lhs: a, op: '~~', rhs: b }))!;
      near(`${a} ~~ ${b}: estimate (draws)`, p.mean, est, 0.1 * sd);
      near(`${a} ~~ ${b}: SD (draws)`, p.sd, sd, 0.1 * sd);
    }
  }, 900_000);
});
