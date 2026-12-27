// Robust ML (rsem; Yuan & Zhang 2012) in webR equals rsem.lavaan in desktop R
// (scripts/validation/rsem.R). Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { toSpec, type ModelState } from '../model/project';
import { rCall } from './bridge';
import { cite } from '../validation/record';
import { cbScoresR, estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'rsem', 'reference.json'), 'utf8'),
);
const C = (id: string, inds: string[]) => ({
  id,
  name: id,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: inds,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const model: ModelState = {
  constructs: [
    C('visual', ['x1', 'x2', 'x3']),
    C('textual', ['x4', 'x5', 'x6']),
    C('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [],
  moderations: [],
  correlations: [
    { id: 'a', kind: 'construct', a: 'visual', b: 'textual' },
    { id: 'b', kind: 'construct', a: 'visual', b: 'speed' },
    { id: 'c', kind: 'construct', a: 'textual', b: 'speed' },
  ],
};

describe('robust ML (rsem)', () => {
  it('estimates, robust SEs, TRML and case weights equal rsem.lavaan (missing values by EM)', async () => {
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'lavaan', name: 'HolzingerSwineford1939', na: [] },
      'lavaan',
    );
    const hs: Dataset = {
      names: raw.names,
      cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    };
    const x1 = hs.cols[hs.names.indexOf('x1')].slice();
    x1[2] = NaN;
    x1[9] = NaN;
    const data: Dataset = { ...hs, cols: hs.cols.map((c, k) => (hs.names[k] === 'x1' ? x1 : c)) };
    const r = await estimateCbLavaan(data, toSpec(model), 'fiml', 'RML');
    expect(r.n).toBe(301);
    for (const [k, v] of Object.entries(ref.loadings as Record<string, number>)) {
      const [l, i] = k.split(' ');
      const e = r.estimates.find((x) => x.op === '=~' && x.lhs === l && x.rhs === i)!;
      expect(e.est, k).toBeCloseTo(v, 6);
      expect(e.se!, `${k} robust se`).toBeCloseTo(ref.se[k], 6);
    }
    expect(r.fit.chisqScaled).toBeCloseTo(ref.trml.stat, 5);
    expect(r.fit.pvalueScaled).toBeCloseTo(ref.trml.p, 10);
    const low = r
      .caseWeights!.rows.map((row, i) => ({ row, w: r.caseWeights!.weights[i] }))
      .sort((a, b) => a.w - b.w)
      .slice(0, 5);
    expect(low.map((x) => x.row)).toEqual(ref.lowest.rows);
    low.forEach((x, i) => expect(x.w).toBeCloseTo(ref.lowest.weights[i], 8));
    await expect(cbScoresR(data, toSpec(model), 'fiml', 'RML', 'regression')).rejects.toThrow(
      /not available with robust ML/,
    );
  }, 600_000);

  // Yuan & Zhang (2012), section 4 and Appendix B: Mardia's open/closed-book scores (rsem's mardiamv25), Vectors and
  // Statistics missing for the 31 lowest Algebra scores; Algebra joins the robust EM as an auxiliary variable but not
  // the model (13): marker loadings, free factor means, the indicators' intercepts fixed at 0. Appendix B prints rsem's
  // estimates to seven digits. Their robust SEs and test statistics came from EQS 6.1 (Appendix C, case weights handed
  // to EQS), not from rsem's own formula (11) that rsem 0.5 and the app use: the estimates are compared with the paper,
  // the SEs and TRML with rsem.lavaan called directly (scripts/validation/rsem.R). For λ42 the paper's SE is .024, rsem's
  // .054; FIML with Algebra as a saturated correlate and robust SEs gives .042, so the paper's EQS figures are not the
  // reference here.
  it('Yuan & Zhang (2012), Appendix B: the open/closed-book example with Algebra as an auxiliary variable', async () => {
    cite({
      label:
        'Yuan, K.-H., & Zhang, Z. (2012). Robust structural equation modeling with missing data and auxiliary variables. Psychometrika, 77(4), 803–826: Table 1 and Appendix B (MH(0.10) estimates)',
      url: 'https://doi.org/10.1007/s11336-012-9282-4',
    });
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'rsem', name: 'mardiamv25', na: [] },
      'rsem',
    );
    const data: Dataset = {
      names: raw.names,
      cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    };
    const intercept0 = (indicator: string) => ({
      id: `i-${indicator}`,
      kind: 'intercept' as const,
      target: indicator,
      indicator: true,
      fixed: 0,
    });
    const m13: ModelState = {
      constructs: [C('F1', ['Mechanics', 'Vectors']), C('F2', ['Analysis', 'Statistics'])],
      paths: [],
      moderations: [],
      correlations: [{ id: 'f12', kind: 'construct', a: 'F1', b: 'F2' }],
      constant: { x: 0, y: 0 },
      means: [
        { id: 'm1', target: 'F1' },
        { id: 'm2', target: 'F2' },
      ],
      parameters: ['Mechanics', 'Vectors', 'Analysis', 'Statistics'].map(intercept0),
      auxiliary: ['Algebra'],
    };
    const r = await estimateCbLavaan(data, toSpec(m13), 'fiml', 'RML');
    expect(r.n).toBe(88);
    const est = (op: string, lhs: string, rhs: string) =>
      r.estimates.find((x) => x.op === op && x.lhs === lhs && x.rhs === rhs)!;
    // Appendix B, lines 39–49 (rsem's output, seven digits)
    const printed: [string, string, string, number][] = [
      ['~~', 'Mechanics', 'Mechanics', 180.69596],
      ['~~', 'Vectors', 'Vectors', 41.574476],
      ['~~', 'Analysis', 'Analysis', 10.545946],
      ['~~', 'Statistics', 'Statistics', 203.8073],
      ['~~', 'F1', 'F1', 87.659986],
      ['~~', 'F1', 'F2', 78.811905],
      ['~~', 'F2', 'F2', 192.69418],
      ['~1', 'F1', '', 39.447133],
      ['~1', 'F2', '', 47.191823],
      ['=~', 'F1', 'Vectors', 1.2892989],
      ['=~', 'F2', 'Statistics', 0.8755553],
    ];
    for (const [op, lhs, rhs, v] of printed) {
      const e = est(op, lhs, rhs);
      expect(e, `${lhs} ${op} ${rhs}`).toBeDefined();
      // (the EM's convergence: agreement to about one part in a million)
      expect(Math.abs(e.est - v) / Math.abs(v), `${lhs} ${op} ${rhs}`).toBeLessThan(2e-6);
      const key = `${lhs} ${op} ${rhs}`;
      expect(Math.abs(e.se! / ref.yz2012.se[key] - 1), `${key} robust se`).toBeLessThan(1e-6);
    }
    expect(r.fit.chisqScaled).toBeCloseTo(ref.yz2012.trml.stat, 5);
    expect(r.fit.df).toBe(3);
  }, 600_000);
});
