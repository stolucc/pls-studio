// Henseler (2021), Composite-Based Structural Equation Modeling, ch. 7 tutorial (pp. 163-170): Bergami & Bagozzi's
// (2000) model of organizational identification (305 South Korean employees; the data ship with cSEM as
// BergamiBagozzi2000) estimated by consistent PLS in ADANCO 2.3.1 (factorial inner weighting, stop criterion 1e-6).
// Four common factors (PLSc, Mode A corrected for attenuation) and gender as a single-indicator composite. ADANCO's
// HTML report (Figures 7.5, 7.7, 7.8, 7.9) prints the AVE, rho_A, Joreskog's rho, Cronbach's alpha, R², adjusted
// R², every path with its indirect and total effect and f², the construct correlations, and the text gives the
// largest HTMT (0.7532, identification and love). ADANCO is independent of the packages the app calls. Both the
// built-in engine and the R engine (cSEM and seminr) are compared, to the printed four decimals.
// Run with npm run test:webr.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset, PlsResult } from '../engine/types';
import { estimatePls } from '../engine/pls';
import { newId, toSpec, type Construct, type ModelState } from '../model/project';
import { rCall } from '../rengine/bridge';
import { estimatePlsR } from '../rengine/pls';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { near, same } from '../validation/record';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const BLOCKS: [string, string[]][] = [
  ['OrgPres', ['cei1', 'cei2', 'cei3', 'cei4', 'cei5', 'cei6', 'cei7', 'cei8']],
  ['OrgIden', ['ma1', 'ma2', 'ma3', 'ma4', 'ma5', 'ma6']],
  ['AffLove', ['orgcmt1', 'orgcmt2', 'orgcmt3', 'orgcmt7']],
  ['AffJoy', ['orgcmt5', 'orgcmt8']],
];
function model(): ModelState {
  const cs: Construct[] = [
    ...BLOCKS.map(([name, indicators]) => ({
      id: newId('c'),
      name,
      type: 'factor' as const,
      mode: 'A' as const,
      indicators,
      x: 0,
      y: 0,
      side: 'left' as const,
    })),
    {
      id: newId('c'),
      name: 'Gender',
      type: 'composite',
      mode: 'B',
      indicators: ['gender'],
      x: 0,
      y: 0,
      side: 'left',
    },
  ];
  const id = (n: string) => cs.find((c) => c.name === n)!.id;
  const P = (from: string, to: string) => ({ id: newId('p'), from: id(from), to: id(to) });
  return {
    constructs: cs,
    paths: [
      P('OrgPres', 'OrgIden'),
      P('OrgPres', 'AffLove'),
      P('OrgIden', 'AffLove'),
      P('Gender', 'AffLove'),
      P('OrgPres', 'AffJoy'),
      P('OrgIden', 'AffJoy'),
      P('Gender', 'AffJoy'),
    ],
    moderations: [],
  };
}

// ADANCO 2.3.1's report (Henseler 2021, Figures 7.5, 7.7, 7.8 and 7.9)
const BOOK = {
  ave: { OrgPres: 0.5884, OrgIden: 0.4994, AffLove: 0.4522, AffJoy: 0.433 },
  rhoA: { OrgPres: 0.9221, OrgIden: 0.8624, AffLove: 0.7686, AffJoy: 0.615 },
  rhoC: { OrgPres: 0.9192, OrgIden: 0.8555, AffLove: 0.7672, AffJoy: 0.6008 },
  alpha: { OrgPres: 0.9198, OrgIden: 0.8544, AffLove: 0.7664, AffJoy: 0.5918 },
  // (Figure 7.8; the text on p. 168 gives 0.3513 for AffJoy, the figure 0.3515)
  r2: { OrgIden: 0.1634, AffLove: 0.6196, AffJoy: 0.3515 },
  adjR2: { OrgIden: 0.1606, AffLove: 0.6159, AffJoy: 0.345 },
  // from, to, beta, indirect (null: none), total, f²
  effects: [
    ['OrgPres', 'OrgIden', 0.4042, null, 0.4042, 0.1953],
    ['OrgPres', 'AffLove', 0.2037, 0.2712, 0.475, 0.0909],
    ['OrgPres', 'AffJoy', -0.1469, -0.2029, -0.3498, 0.0277],
    ['OrgIden', 'AffLove', 0.671, null, 0.671, 0.99],
    ['OrgIden', 'AffJoy', -0.502, null, -0.502, 0.325],
    ['Gender', 'AffLove', -0.1508, null, -0.1508, 0.0595],
    ['Gender', 'AffJoy', 0.1489, null, 0.1489, 0.034],
  ] as const,
  cor: [
    ['OrgIden', 'OrgPres', 0.4042],
    ['AffLove', 'OrgPres', 0.4649],
    ['AffJoy', 'OrgPres', -0.3399],
    ['Gender', 'OrgPres', 0.0665],
    ['AffLove', 'OrgIden', 0.7524],
    ['AffJoy', 'OrgIden', -0.5604],
    ['Gender', 'OrgIden', 0.0066],
    ['AffJoy', 'AffLove', -0.7165],
    ['Gender', 'AffLove', -0.1328],
    ['Gender', 'AffJoy', 0.1358],
  ] as const,
  htmtMax: 0.7532,
};
// (four printed decimals: half a unit in the last place, plus a little for ADANCO's stop criterion of 1e-6)
const TOL = 0.00006;

let data: Dataset;
beforeAll(async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'cSEM', name: 'BergamiBagozzi2000', na: [] },
    'cSEM',
  );
  data = {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
}, 600_000);

// ADANCO (and cSEM) take f² from regressions on the full model's construct
// correlations. seminr, and the built-in engine by default, re-estimate the
// model without the path (Hair et al.), which gives other values; those are
// checked against each other below, not against the book.
function check(label: string, r: PlsResult, bookF2 = true) {
  const k = (n: string) => r.constructs.indexOf(n);
  same(`${label}: N`, r.n, 305);
  same(`${label}: PLSc`, String(r.consistent), 'true');
  for (const [n, v] of Object.entries(BOOK.ave))
    near(`${label}: AVE ${n}`, r.quality[k(n)].ave, v, TOL);
  for (const [n, v] of Object.entries(BOOK.rhoA))
    near(`${label}: rho_A ${n}`, r.quality[k(n)].rhoA, v, TOL);
  for (const [n, v] of Object.entries(BOOK.rhoC))
    near(`${label}: rho_C ${n}`, r.quality[k(n)].rhoC, v, TOL);
  for (const [n, v] of Object.entries(BOOK.alpha))
    near(`${label}: Cronbach's alpha ${n}`, r.quality[k(n)].alpha, v, TOL);
  for (const [n, v] of Object.entries(BOOK.r2))
    near(`${label}: R² ${n}`, r.rSquared[k(n)]!, v, TOL);
  for (const [n, v] of Object.entries(BOOK.adjR2))
    near(`${label}: adjusted R² ${n}`, r.adjRSquared[k(n)]!, v, TOL);
  for (const [from, to, beta, indirect, total, f2] of BOOK.effects) {
    const what = `${label}: ${from} → ${to}`;
    near(`${what}, path`, r.pathCoef[k(from)][k(to)], beta, TOL);
    near(`${what}, total effect`, r.totalEffects[k(from)][k(to)], total, TOL);
    if (indirect !== null)
      near(`${what}, indirect effect`, r.indirectEffects[k(from)][k(to)], indirect, TOL);
    if (bookF2) near(`${what}, f²`, r.fSquare[k(from)][k(to)]!, f2, TOL);
  }
  for (const [a, b, v] of BOOK.cor)
    near(`${label}: r(${a}, ${b})`, r.constructCor[k(a)][k(b)], v, TOL);
  near(
    `${label}: HTMT of OrgIden and AffLove (the largest)`,
    Math.abs(r.htmt[k('AffLove')][k('OrgIden')] ?? r.htmt[k('OrgIden')][k('AffLove')]!),
    BOOK.htmtMax,
    TOL,
  );
  const all = r.htmt.flat().filter((v): v is number => typeof v === 'number');
  near(`${label}: the largest HTMT`, Math.max(...all.map(Math.abs)), BOOK.htmtMax, TOL);
}

// Figure 6.4 (ADANCO 2.3.1, the same model and settings): goodness of fit, d_G with log base 10
const FIT = {
  saturated: { srmr: 0.0551, dULS: 0.7018, dG: 0.4701 },
  estimated: { srmr: 0.059, dULS: 0.8048, dG: 0.4824 },
};

function checkFit(label: string, r: PlsResult) {
  expect(r.definitions?.dG).toBe('log10');
  for (const w of ['saturated', 'estimated'] as const)
    for (const d of ['srmr', 'dULS', 'dG'] as const)
      near(`${label}: ${w} ${d}`, r.fit[w][d], FIT[w][d], TOL);
}

describe('Henseler (2021), ch. 6: the model’s fit, as ADANCO 2.3.1 reports it (Figure 6.4)', () => {
  it('the built-in engine, d_G in base 10', () => {
    checkFit(
      'built-in',
      estimatePls(data, toSpec(model()), { scheme: 'factor', consistent: true, dG: 'log10' }),
    );
  });
  it('the R engine (cSEM), d_G in base 10', async () => {
    const r = await estimatePlsR(
      data,
      toSpec(model()),
      {
        scheme: 'factor',
        consistent: true,
        maxIter: 300,
        tolerance: 1e-7,
        missing: 'casewise',
        dG: 'log10',
      },
      'cSEM',
    );
    checkFit('cSEM', r);
  }, 600_000);
});

describe('Henseler (2021), ch. 7: Bergami & Bagozzi (2000) by PLSc, as ADANCO 2.3.1 reports it', () => {
  it('the built-in engine, f² by regression on the scores', () => {
    const r = estimatePls(data, toSpec(model()), {
      scheme: 'factor',
      consistent: true,
      fSquare: 'regression',
    });
    check('built-in', r);
    expect(r.definitions?.fSquare).toBe('regression');
  });
  it('the built-in engine by default re-estimates without the path, as seminr does', async () => {
    const own = estimatePls(data, toSpec(model()), { scheme: 'factor', consistent: true });
    check('built-in (re-estimate)', own, false);
    expect(own.definitions?.fSquare).toBe('reestimate');
    const sem = await estimatePlsR(
      data,
      toSpec(model()),
      { scheme: 'factor', consistent: true, maxIter: 300, tolerance: 1e-7, missing: 'casewise' },
      'seminr',
    );
    const k = (r: PlsResult, n: string) => r.constructs.indexOf(n);
    let differs = 0;
    for (const [from, to, , , , f2] of BOOK.effects) {
      const a = own.fSquare[k(own, from)][k(own, to)]!;
      const b = sem.fSquare[k(sem, from)][k(sem, to)]!;
      near(`re-estimate f² ${from} → ${to}: built-in vs seminr`, a, b, 1e-4);
      if (Math.abs(a - f2) > TOL) differs++;
    }
    // The two definitions really differ here (OrgPres → AffLove: .0968 vs .0909)
    expect(differs).toBeGreaterThan(0);
  }, 600_000);
  it.each(['cSEM', 'seminr'] as const)(
    'the R engine: %s',
    async (pkg) => {
      const r = await estimatePlsR(
        data,
        toSpec(model()),
        { scheme: 'factor', consistent: true, maxIter: 300, tolerance: 1e-7, missing: 'casewise' },
        pkg,
      );
      check(pkg, r, pkg === 'cSEM');
      expect(r.warnings ?? []).toEqual([]);
    },
    600_000,
  );
});
