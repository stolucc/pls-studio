// Necessary condition analysis in webR against the NCA package in desktop R
// (scripts/validation/nca.R; NCA itself cannot load in the browser's R):
// effect sizes, permutation p-values ((b + 1) / (R + 1), from NCA 4.0.2's reproducible permutations), accuracy, the CR-FDH line and the
// bottleneck tables on NCA's own example. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { same } from '../validation/record';
import { bottleneckText, ncaR, ncaScriptR } from './nca';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'nca', 'reference.json'), 'utf8'),
);
const outliersRef = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'nca', 'outliers.json'), 'utf8'),
);
const data = parseCsv(
  readFileSync(join(__dirname, '..', '..', 'public', 'examples', 'nca', 'nca_example.csv'), 'utf8'),
).dataset;

it('equals the NCA package (CE-FDH, CR-FDH, permutation test, bottlenecks)', async () => {
  const r = await ncaR(data, ['Individualism', 'Risk taking'], 'Innovation performance', 100);
  ref.conditions.forEach((c: any, j: number) => {
    const o = r.conditions[j];
    expect(o.x).toBe(c.x);
    expect(o.ceFdh).toBeCloseTo(c.ce, 6);
    expect(o.crFdh).toBeCloseTo(c.cr, 6);
    expect(o.p!.ce_fdh).toBeCloseTo(c.pce, 10);
    expect(o.p!.cr_fdh).toBeCloseTo(c.pcr, 10);
    expect(o.accuracy!).toBeCloseTo(c.accuracy, 6);
    expect(o.slope!).toBeCloseTo(c.slope, 5);
    expect(o.intercept!).toBeCloseTo(c.intercept, 5);
    expect(o.bottleneck.map((b) => bottleneckText(b.crFdh))).toEqual(c.bottleneckCr);
    expect(o.bottleneck.map((b) => bottleneckText(b.ceFdh))).toEqual(c.bottleneckCe);
  });
  expect(await ncaScriptR(data, ['Individualism'], 'Innovation performance', 100)).toContain(
    'nca_peers <- function(x, y)',
  );
}, 900_000);

// scripts/validation/nca_discrete.R (NCA 5.0.2): discrete data with tied corner points, which NCA keeps in the CR-FDH
// regression (X1), a condition with exactly two distinct peers, through which NCA still draws the line (X2), and a
// steep CR-FDH line that leaves the scope at its bottom and its top, so the ceiling zone is cut at both ends (X3).
const discreteRef = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'nca', 'discrete.json'), 'utf8'),
);
it('the permutation p-value is (b + 1) / (R + 1), so never 0: no permutation reaches a perfect ceiling', async () => {
  // y never above x (an empty upper-left triangle); shuffling y breaks that in every permutation, so b = 0
  const n = 40;
  const x = Float64Array.from({ length: n }, (_, i) => i / (n - 1));
  const y = Float64Array.from(x, (v, i) => v * (0.3 + (0.7 * ((i * 7) % 10)) / 9));
  const r = await ncaR({ names: ['x', 'y'], cols: [x, y] }, ['x'], 'y', 99);
  expect(r.conditions[0].p!.ce_fdh).toBeCloseTo(1 / 100, 12);
  expect(r.conditions[0].p!.cr_fdh).toBeCloseTo(1 / 100, 12);
});

it('discrete data: tied peers and two peers as the NCA package', async () => {
  const d = discreteRef.data as { names: string[]; cols: number[][] };
  const discrete = { names: d.names, cols: d.cols.map((c) => Float64Array.from(c)) };
  for (const c of discreteRef.conditions) {
    const [o] = (await ncaR(discrete, [c.x], c.y, 100)).conditions;
    expect(o.ceFdh, c.x).toBeCloseTo(c.ce[0], 10);
    expect(o.crFdh, c.x).toBeCloseTo(c.cr[0], 10);
    expect(o.slope!, c.x).toBeCloseTo(c.slope[0], 10);
    expect(o.intercept!, c.x).toBeCloseTo(c.intercept[0], 10);
    expect(o.accuracy!, c.x).toBeCloseTo(c.accuracy[0], 10);
    expect(o.peers.x, c.x).toHaveLength(c.peers);
    // (p from NCA 5's effect sizes of the card's reproducible permutations, scripts/validation/nca_discrete.R:
    // NCA 5's own test draws them from a random offset)
    expect(o.p!.ce_fdh, `${c.x} ${c.y}: p CE-FDH`).toBeCloseTo(c.pce, 12);
    expect(o.p!.cr_fdh, `${c.x} ${c.y}: p CR-FDH`).toBeCloseTo(c.pcr, 12);
    expect(o.bottleneck.map((b) => bottleneckText(b.crFdh))).toEqual(c.bottleneckCr);
    expect(o.bottleneck.map((b) => bottleneckText(b.ceFdh))).toEqual(c.bottleneckCe);
  }
}, 900_000);

// scripts/validation/nca-outliers.R: the lists from nca_outliers() (NCA 5), the
// effect sizes and p-values without a case from nca_analysis() (NCA 4.0.2, whose
// reproducible permutation test the card follows; effect sizes agree in both).
it('robustness: potential outliers and effects without them equal the NCA package', async () => {
  const r = await ncaR(data, ['Individualism', 'Risk taking'], 'Innovation performance', 100, true);
  r.conditions.forEach((k, j) => {
    const lists = outliersRef.lists[j];
    const effects = outliersRef.effects[j];
    same(`${k.x}: condition`, k.x, lists.x);
    const rob = k.robustness!;
    const pairs = [
      [rob.outliers.ceFdh, lists.outliers.ce_fdh],
      [rob.outliers.crFdh, lists.outliers.cr_fdh],
    ] as const;
    pairs.forEach(([got, want], c) => {
      const name = `${k.x} ${c === 0 ? 'CE-FDH' : 'CR-FDH'}`;
      same(
        `${name}: outlier cases`,
        got.map((o) => o.case).join(' '),
        want.map((o: any) => o.case).join(' '),
      );
      got.forEach((o, i) => {
        const w = want[i];
        same(`${name} case ${o.case}: ceiling zone`, String(o.ceiling), String(w.ceiling));
        same(`${name} case ${o.case}: scope`, String(o.scope), String(w.scope));
        // (nca_outliers prints 2 decimals, 1 for the percentage)
        expect(o.d!, `${name} case ${o.case}: d without`).toBeCloseTo(w.d, 2);
        expect(o.percent!, `${name} case ${o.case}: change (%)`).toBeCloseTo(w.percent, 1);
        // The exact effect size without the case, from nca_analysis on the reduced data.
        const exact = effects.removed.find((e: any) => e.case === o.case);
        const d = c === 0 ? exact.ce : exact.cr;
        expect(o.d!, `${name} case ${o.case}: d without (exact)`).toBeCloseTo(d, 8);
      });
    });
    // The most influential outlier of each ceiling: d and p of both ceilings without it.
    same(
      `${k.x}: cases removed`,
      rob.without.map((w) => w.case).join(' '),
      [...new Set([lists.outliers.ce_fdh[0].case, lists.outliers.cr_fdh[0].case])].join(' '),
    );
    rob.without.forEach((w) => {
      const e = effects.removed.find((x: any) => x.case === w.case);
      same(`${k.x} without ${w.case}: n`, w.n, e.n);
      expect(w.ceFdh!, `${k.x} without ${w.case}: d CE-FDH`).toBeCloseTo(e.ce, 8);
      expect(w.crFdh!, `${k.x} without ${w.case}: d CR-FDH`).toBeCloseTo(e.cr, 8);
      expect(w.p!.ce_fdh, `${k.x} without ${w.case}: p CE-FDH`).toBeCloseTo(e.pce, 10);
      expect(w.p!.cr_fdh, `${k.x} without ${w.case}: p CR-FDH`).toBeCloseTo(e.pcr, 10);
    });
    // All cases: the same as without the robustness checks (reference.json, NCA 4.0.2).
    expect(k.ceFdh, `${k.x}: d CE-FDH (all)`).toBeCloseTo(effects.all.ce, 8);
    expect(k.p!.cr_fdh, `${k.x}: p CR-FDH (all)`).toBeCloseTo(effects.all.pcr, 10);
  });
  const script = await ncaScriptR(data, ['Individualism'], 'Innovation performance', 100, true);
  expect(script).toContain(
    'nca_outliers_one <- function(x, y, r, ceiling, theo = NULL, k = 1, condensed = FALSE, top = 25)',
  );
}, 900_000);

// scripts/validation/nca_outliers_edge.R (NCA 5): ties at the scope's edge, and tied corner points whose removal
// changes nothing (left out of the list), run without permutations.
const edgeRef = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'nca', 'outliersEdge.json'), 'utf8'),
);
it('robustness with ties at the edges and corner points that change nothing, as nca_outliers', async () => {
  const d = edgeRef.data as { names: string[]; cols: number[][] };
  const data2 = { names: d.names, cols: d.cols.map((c) => Float64Array.from(c)) };
  const [k] = (await ncaR(data2, ['X'], 'Y', 0, true)).conditions;
  expect(k.p).toBeFalsy();
  const pairs = [
    [k.robustness!.outliers.ceFdh, edgeRef.lists.ce_fdh, 'CE-FDH'],
    [k.robustness!.outliers.crFdh, edgeRef.lists.cr_fdh, 'CR-FDH'],
  ] as const;
  for (const [got, want, name] of pairs) {
    same(
      `${name}: outlier cases`,
      got.map((o) => o.case).join(' '),
      want.map((o: any) => o.case).join(' '),
    );
    got.forEach((o, i) => {
      const w = want[i];
      // (nca_outliers prints 2 decimals, 1 for the percentage)
      expect(o.d!, `${name} case ${o.case}: d without`).toBeCloseTo(w.d, 2);
      expect(o.percent!, `${name} case ${o.case}: change (%)`).toBeCloseTo(w.percent, 1);
      same(`${name} case ${o.case}: ceiling zone`, String(o.ceiling), String(w.ceiling));
      same(`${name} case ${o.case}: scope`, String(o.scope), String(w.scope));
    });
  }
}, 900_000);

// scripts/validation/nca-outliers-pairs.R (NCA 5): nca_outliers' lists for single cases (k = 1) and pairs
// (k = 2), condensed or not, of the three ceilings, on nca.example and on random continuous data. Where
// nca_outliers stops with an error (all with a theoretical scope: C-LP always, as it compares the scope
// flag as NA) the list is not compared.
const pairsRef = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'nca', 'outliersPairs.json'),
    'utf8',
  ),
);
it('potential outliers in pairs (k = 2), condensed or not, and single cases of all three ceilings equal nca_outliers', async () => {
  const runs = [
    ['k1', { outlierPairs: false }],
    ['k2', { outlierPairs: true, condensed: false }],
    ['k2c', { outlierPairs: true, condensed: true }],
  ] as const;
  const keys = { ce_fdh: 'ceFdh', cr_fdh: 'crFdh', c_lp: 'cLp' } as const;
  let compared = 0;
  let pairsSeen = 0;
  let failedInNca = 0;
  for (const set of pairsRef.sets) {
    const ds = { names: ['X', 'Y'], cols: [Float64Array.from(set.x), Float64Array.from(set.y)] };
    for (const [run, extra] of runs) {
      const [k] = (await ncaR(ds, ['X'], 'Y', 0, true, { ...extra, scope: set.scope ?? null }))
        .conditions;
      for (const cl of ['ce_fdh', 'cr_fdh', 'c_lp'] as const) {
        const want = set.lists[cl][run];
        if (!Array.isArray(want)) {
          expect(
            set.scope,
            `${set.label} ${cl} ${run}: nca_outliers failed without a theoretical scope`,
          ).toBeTruthy();
          failedInNca += 1;
          continue;
        }
        const got = k.robustness!.outliers[keys[cl]] ?? [];
        const tag = `${set.label} ${cl} ${run}`;
        same(`${tag}: entries`, got.length, want.length);
        const name = (o: any) => (o.cases ? o.cases.join(' - ') : String(o.case));
        got.forEach((o, i) => {
          const w = want[i];
          // (nca_outliers prints d to 2 decimals and the change to 1; a pair tied with another entry in
          // its effect may be either)
          if (name(o) !== w.name) {
            const size = w.name.includes(' - ') ? 2 : 1;
            const tied = got.filter(
              (g) =>
                (g.cases ? 2 : 1) === size &&
                g.percent !== null &&
                w.percent !== null &&
                Math.abs(g.percent - w.percent) <= 0.05 + 1e-9,
            );
            expect(tied.map(name), `${tag} entry ${i + 1}: ${w.name}`).toContain(w.name);
          }
          if (w.d === null) expect(o.d, `${tag} ${w.name}: d`).toBeNull();
          else
            expect(Math.abs(o.d! - w.d), `${tag} ${w.name}: d`).toBeLessThanOrEqual(0.005 + 1e-9);
          if (w.percent === null) expect(o.percent, `${tag} ${w.name}: change (%)`).toBeNull();
          else
            expect(
              Math.abs(o.percent! - w.percent),
              `${tag} ${w.name}: change (%)`,
            ).toBeLessThanOrEqual(0.05 + 1e-9);
          same(`${tag} ${w.name}: ceiling outlier`, String(o.ceiling), String(w.ceiling));
          if (w.scope !== null)
            same(`${tag} ${w.name}: scope outlier`, String(o.scope), String(w.scope));
          if (o.cases) pairsSeen += 1;
        });
        compared += 1;
      }
    }
  }
  same('lists compared', compared, 27 * 9 - 22);
  same('lists nca_outliers could not run (theoretical scope)', failedInNca, 22);
  expect(pairsSeen).toBeGreaterThan(500);
}, 2_400_000);

it('a condition or outcome with one value: refused with a plain message (no scope, so no effect size)', async () => {
  // (the NCA package fails here with "replacement has 0 rows"; the app's own
  // outlier check used to fail with "missing value where TRUE/FALSE needed")
  const make = (x: number[], y: number[]) => ({
    names: ['X', 'Y', 'Z'],
    cols: [Float64Array.from(x), Float64Array.from(y), Float64Array.from([1, 3, 2, 5, 4, 6])],
  });
  const flatX = make([2, 2, 2, 2, 2, 2], [1, 2, 3, 4, 5, 6]);
  for (const outliers of [false, true]) {
    await expect(ncaR(flatX, ['X'], 'Y', 0, outliers)).rejects.toThrow(
      /X takes a single value in the cases with both X and Y, so the scope has no area/,
    );
  }
  const flatY = make([1, 2, 3, 4, 5, 6], [3, 3, 3, 3, 3, 3]);
  await expect(ncaR(flatY, ['Z'], 'Y', 0, true)).rejects.toThrow(
    /^Y takes a single value in the cases with both Z and Y/,
  );
  // (one value only among the complete pairs: the missing Y hides X's other value)
  const hidden = make([2, 2, 2, 2, 2, 9], [1, 2, 3, 4, 5, NaN]);
  await expect(ncaR(hidden, ['X'], 'Y', 0, false)).rejects.toThrow(/X takes a single value/);
  // (a varying condition beside it still runs)
  const [z] = (await ncaR(flatX, ['Z'], 'Y', 0, true)).conditions;
  expect(Number.isFinite(z.ceFdh)).toBe(true);
}, 300_000);

it('runs as an analysis card: same result, saved with the project, stale when the data change', async () => {
  const { useStore } = await import('../store');
  const { addAnalysis, cardStatus, currentCtx, loadCards, runCard, unpackCard, useAnalyses } =
    await import('../analyses/store');
  const { parseCards } = await import('../analyses/persist');
  const { parseProject, serializeProject } = await import('../model/project');
  const s = () => useStore.getState();
  s().newProject();
  s().setData(data, {
    fileName: 'nca_example.csv',
    rows: data.cols[0].length,
    missingCells: 0,
    excluded: [],
  });
  loadCards([]);
  const id = addAnalysis('nca', {
    source: 'data',
    x: ['Individualism', 'Risk taking'],
    y: 'Innovation performance',
    permutations: 100,
  })!;
  await runCard(id);
  expect(useAnalyses.getState().errors[id]).toBeUndefined();
  const r = useAnalyses.getState().results[id] as Awaited<ReturnType<typeof ncaR>>;
  expect(r.conditions[0].ceFdh).toBeCloseTo(ref.conditions[0].ce, 6);
  expect(r.conditions[1].p!.cr_fdh).toBeCloseTo(ref.conditions[1].pcr, 10);

  const text = serializeProject(
    s().model,
    s().settings,
    s().data,
    s().dataInfo,
    null,
    useAnalyses.getState().cards,
  );
  useAnalyses.setState({ results: {} });
  loadCards(parseCards(parseProject(text).analyses));
  await unpackCard(id);
  const back = useAnalyses.getState().results[id] as typeof r;
  expect(back.conditions[0].bottleneck).toEqual(r.conditions[0].bottleneck);
  const card = useAnalyses.getState().cards[0] as Extract<
    ReturnType<typeof useAnalyses.getState>['cards'][number],
    { kind: 'analysis' }
  >;
  expect(cardStatus(card, currentCtx(), false, true).state).toBe('current');

  const k = data.names.indexOf('Individualism');
  s().setData(
    {
      ...data,
      cols: data.cols.map((c, j) => (j === k ? c.map((v, i) => (i === 0 ? v + 1 : v)) : c)),
    },
    s().dataInfo!,
  );
  expect(cardStatus(card, currentCtx(), false, true).state).toBe('stale');
}, 900_000);

// The C-LP ceiling, the theoretical scope and the bottleneck table's units and steps against the NCA package
// (scripts/validation/nca-clp.R, NCA 5.0.2): its two examples, with and without a theoretical scope, every pair of
// X and Y units with 10 steps and with chosen levels; nca.example also without Japan (row 14, left out by the card).
it('C-LP, theoretical scope and bottleneck units and steps equal the NCA package', async () => {
  const clp = JSON.parse(
    readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'nca', 'clp.json'), 'utf8'),
  );
  const sets: Record<string, typeof data> = {
    'nca.example': data,
    'nca.example2': parseCsv(
      readFileSync(
        join(__dirname, '..', '..', 'public', 'examples', 'nca', 'nca_example2.csv'),
        'utf8',
      ),
    ).dataset,
  };
  const close = (a: number | null | undefined, b: number | null) =>
    b === null
      ? a === null || a === undefined || Number.isNaN(a)
      : Math.abs((a ?? NaN) - b) <= 1e-9;
  let compared = 0;
  let atCorner = 0;
  for (const run of clp.runs) {
    const d = sets[run.data.replace(' without Japan', '')];
    const xs = run.conditions.map((k: any) => k.x);
    const y = run.outcome;
    const r = await ncaR(d, xs, y, 0, false, {
      scope: run.scope ?? null,
      bottleneckX: run.bottleneckX,
      bottleneckY: run.bottleneckY,
      steps: run.steps,
      exclude: [run.exclude].flat(),
    });
    const tag = `${run.data}, scope ${run.scope ?? 'empirical'}, X ${run.bottleneckX}, Y ${run.bottleneckY}, steps ${run.steps}`;
    expect(
      r.conditions[0].bottleneck.map((b) => b.y),
      `${tag}: Y levels`,
    ).toHaveLength(run.y.length);
    r.conditions[0].bottleneck.forEach((b, i) =>
      expect(Math.abs(b.y - run.y[i]), `${tag}: Y level ${i + 1}`).toBeLessThan(0.006),
    );
    run.conditions.forEach((k: any, j: number) => {
      const o = r.conditions[j];
      expect(close(o.ceFdh, k.ce), `${tag}: ${k.x} CE-FDH d`).toBe(true);
      expect(close(o.crFdh, k.cr), `${tag}: ${k.x} CR-FDH d`).toBe(true);
      expect(close(o.cLp, k.lp), `${tag}: ${k.x} C-LP d`).toBe(true);
      expect(close(o.lpSlope, k.lpSlope), `${tag}: ${k.x} C-LP slope`).toBe(true);
      expect(close(o.lpIntercept, k.lpIntercept), `${tag}: ${k.x} C-LP intercept`).toBe(true);
      for (const [cl, key] of [
        ['ce_fdh', 'ceFdh'],
        ['cr_fdh', 'crFdh'],
        ['c_lp', 'cLp'],
      ] as const) {
        const got = o.bottleneck.map((b) => bottleneckText(b[key], r.bottleneckX));
        const want = [...k.bottleneck[cl]];
        // A straight ceiling through the top-right corner point needs X at its maximum for Y at its maximum:
        // NCA's lpSolve line lands a rounding error beyond the scope there and prints NA (not reachable), the
        // card's exact line lands on it (reachable at X max). Only that cell may differ, only that way.
        want.forEach((w, i) => {
          if (w === got[i] || w !== 'NA' || cl === 'ce_fdh' || i !== want.length - 1) return;
          const cell = o.bottleneck[i][key];
          const [x0, x1] = o.scope;
          const xs2 = o.points.x;
          const atMax: Record<string, number> = {
            'percentage.range': 100,
            'percentage.max': (100 * x1) / x1,
            actual: x1,
            percentile: (100 * xs2.filter((v) => v < x1 - 1e-10).length) / xs2.length,
          };
          if (
            typeof cell === 'number' &&
            Math.abs(cell - atMax[r.bottleneckX!]) < 1e-6 &&
            x1 > x0
          ) {
            want[i] = got[i];
            atCorner += 1;
          }
        });
        same(`${tag}: ${k.x} ${cl} bottleneck`, got.join(' '), want.join(' '));
      }
      compared += 1;
    });
  }
  expect(compared).toBeGreaterThan(400);
  // (the corner cells: few, and only where a ceiling meets the top-right corner)
  expect(atCorner).toBeLessThan(compared / 4);
  console.log(`NCA C-LP fixture: ${compared} condition tables, ${atCorner} top-right corner cells`);
}, 900_000);

// Seven-point data (12 cases) where 19 of the 200 permutations give a CR-FDH
// effect size equal to the observed 1/12 but computed a few ulps below it. A
// strict >= drops those ties and reports p = 30/201 = .149; counting them, as
// a permutation test must, gives 49/201 = .244.
it('counts permuted effect sizes tied with the observed one', async () => {
  const csv = [
    'X,Y',
    '4,3',
    '7,3',
    '2,6',
    '7,6',
    '4,4',
    '7,3',
    '2,4',
    '7,6',
    '6,1',
    '1,1',
    '5,4',
    '2,6',
  ].join('\n');
  const ties = parseCsv(csv).dataset;
  const r = await ncaR(ties, ['X'], 'Y', 200);
  const c = r.conditions[0];
  expect(c.crFdh).toBeCloseTo(1 / 12, 12);
  expect(c.p!.cr_fdh).toBeCloseTo(49 / 201, 12);
}, 600_000);
