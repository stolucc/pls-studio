// Rigdon (2013), "Partial least squares path modeling", in Hancock & Mueller (eds.), Structural Equation Modeling:
// A Second Course, 2nd ed., ch. 3: job satisfaction from teamwork, respect and performance (13 five-point items,
// N = 315), fitted by PLS Mode A and Mode B (SmartPLS 2, path weighting) and by ML (Mplus 6). The data
// (public/examples/pls/rigdon2013-jobsat.csv, scripts/validation/rigdon2013.R) have the printed correlations,
// means and SDs (Table 3.2) exactly, so the built-in PLS engine and lavaan analyse the printed matrix: Tables 3.3
// to 3.5 and the ML fit on p. 101. The matrix is printed to three decimals, so the printed results are matched
// to ±.0015. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { estimatePls } from '../engine/pls';
import { newId, toSpec, type Construct, type ModelState } from '../model/project';
import { estimateCbLavaan } from '../rengine/lavaan';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { near, same } from '../validation/record';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const data = parseCsv(
  readFileSync(
    join(__dirname, '..', '..', 'public', 'examples', 'pls', 'rigdon2013-jobsat.csv'),
    'utf8',
  ),
).dataset;

const BLOCKS: [string, string[]][] = [
  ['Teamwork', ['Q6', 'Q7', 'Q8', 'Q9']],
  ['Respect', ['Q5', 'Q14', 'Q15']],
  ['Performance', ['Q17', 'Q32', 'Q33']],
  ['Satisfaction', ['Q29', 'Q30', 'Q31']],
];
function model(type: 'factor' | 'composite', mode: 'A' | 'B'): ModelState {
  const cs: Construct[] = BLOCKS.map(([name, indicators]) => ({
    id: newId('c'),
    name,
    type,
    mode,
    indicators,
    x: 0,
    y: 0,
    side: 'left',
  }));
  const id = (n: string) => cs.find((c) => c.name === n)!.id;
  const P = (from: string, to: string) => ({ id: newId('p'), from: id(from), to: id(to) });
  return {
    constructs: cs,
    paths: [
      P('Respect', 'Performance'),
      P('Teamwork', 'Performance'),
      P('Respect', 'Satisfaction'),
      P('Performance', 'Satisfaction'),
    ],
    moderations: [],
    // (the two exogenous factors covary, as in Mplus; PLS ignores the arrow)
    ...(type === 'factor'
      ? {
          correlations: [
            { id: newId('k'), kind: 'construct' as const, a: id('Teamwork'), b: id('Respect') },
          ],
        }
      : {}),
  };
}
const TOL = 0.0015;

it('PLS Mode A and Mode B: R², paths, communality, proxy correlations, loadings and weights (Tables 3.3 to 3.5)', () => {
  same('N', data.cols[0].length, 315);
  // Table 3.3 (R², paths, communality) and 3.4 (proxy correlations, lower triangle in construct order)
  const BOOK = {
    A: {
      r2: { Performance: 0.522, Satisfaction: 0.627 },
      paths: [0.36, 0.436, 0.478, 0.395],
      communality: [0.638, 0.646, 0.635, 0.784],
      cor: [0.646, 0.668, 0.642, 0.684, 0.732, 0.702],
      // Table 3.5, Mode A loadings and weights, in BLOCKS order
      loadings: [
        0.809, 0.857, 0.766, 0.76, 0.865, 0.699, 0.838, 0.719, 0.822, 0.844, 0.884, 0.912, 0.86,
      ],
      weights: [
        0.404, 0.306, 0.286, 0.253, 0.512, 0.28, 0.431, 0.353, 0.484, 0.413, 0.368, 0.412, 0.348,
      ],
    },
    B: {
      r2: { Performance: 0.592, Satisfaction: 0.669 },
      paths: [0.402, 0.45, 0.552, 0.334],
      communality: [0.559, 0.583, 0.606, 0.756],
      cor: [0.628, 0.703, 0.685, 0.679, 0.781, 0.712],
      weights: [
        0.734, 0.128, 0.265, 0.055, 0.745, 0.0, 0.377, 0.291, 0.686, 0.246, 0.198, 0.688, 0.21,
      ],
    },
  };
  for (const mode of ['A', 'B'] as const) {
    const r = estimatePls(data, toSpec(model('composite', mode)), { scheme: 'path' });
    const book = BOOK[mode];
    const k = (n: string) => r.constructs.indexOf(n);
    for (const [c, v] of Object.entries(book.r2))
      near(`Mode ${mode} R² ${c}`, r.rSquared[k(c)]!, v, TOL);
    const paths = [
      r.pathCoef[k('Respect')][k('Performance')],
      r.pathCoef[k('Teamwork')][k('Performance')],
      r.pathCoef[k('Respect')][k('Satisfaction')],
      r.pathCoef[k('Performance')][k('Satisfaction')],
    ];
    paths.forEach((p, i) => near(`Mode ${mode} path ${i + 1}`, p, book.paths[i], TOL));
    // communality: the mean squared correlation of a proxy with its indicators
    const comm = BLOCKS.map(([name]) => {
      const ls = r.indicators.flatMap((ind, i) =>
        ind.construct === k(name) ? [r.loadings[i]] : [],
      );
      return ls.reduce((a, l) => a + l * l, 0) / ls.length;
    });
    comm.forEach((c, i) =>
      near(`Mode ${mode} communality ${BLOCKS[i][0]}`, c, book.communality[i], TOL),
    );
    // (Table 3.3's PLS redundancies, .207 and .312 for Mode A, are not the product of communality and R² that the
    // chapter defines them as, .331 and .492; its SEM column is: .455 × .799 = .364 and .677 × .875 = .592. Not checked.)
    const names = BLOCKS.map(([n]) => n);
    const cor: number[] = [];
    for (let i = 1; i < 4; i++)
      for (let j = 0; j < i; j++) cor.push(r.constructCor[k(names[i])][k(names[j])]);
    cor.forEach((v, i) => near(`Mode ${mode} proxy correlation ${i + 1}`, v, book.cor[i], TOL));
    const byItem = (xs: number[]) =>
      BLOCKS.flatMap(([, items]) => items).map(
        (it) => xs[r.indicators.findIndex((x) => x.name === it)],
      );
    byItem(r.weights).forEach((w, i) =>
      near(`Mode ${mode} weight ${i + 1}`, w, book.weights[i], TOL),
    );
    if (mode === 'A')
      byItem(r.loadings).forEach((l, i) =>
        near(`Mode A loading ${i + 1}`, l, BOOK.A.loadings[i], TOL),
      );
  }
});

it('ML: χ² 259.2 on 60 df, CFI .909, RMSEA .103, SRMR .055, R² and standardised paths (p. 101, Table 3.3)', async () => {
  const r = await estimateCbLavaan(data, toSpec(model('factor', 'A')), 'casewise', 'ML');
  expect(r.converged).toBe(true);
  same('df', r.fit.df, 60);
  near('χ²', r.fit.chisq, 259.2, 0.05);
  near('CFI', r.fit.cfi, 0.909, 0.0005);
  near('RMSEA', r.fit.rmsea, 0.103, 0.0005);
  near('SRMR', r.fit.srmr, 0.055, 0.0005);
  const k = (n: string) => r.constructs.indexOf(n);
  near('R² Performance', r.r2Constructs[k('Performance')]!, 0.799, TOL);
  near('R² Satisfaction', r.r2Constructs[k('Satisfaction')]!, 0.875, TOL);
  near('Respect → Performance', r.stdPaths[k('Respect')][k('Performance')], 0.609, TOL);
  near('Teamwork → Performance', r.stdPaths[k('Teamwork')][k('Performance')], 0.323, TOL);
  near('Respect → Satisfaction', r.stdPaths[k('Respect')][k('Satisfaction')], 0.676, TOL);
  near('Performance → Satisfaction', r.stdPaths[k('Performance')][k('Satisfaction')], 0.284, TOL);
}, 600_000);
