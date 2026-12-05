// The MNLFA card for continuous items (analyses/mnlfaContinuous.tsx, R ps_mnlfa_continuous) on its example
// (cards/invariance.ts: kolbe2024-ds14-mnlfa), run as the app opens it, against Kolbe, Molenaar, Jak & Jorgensen's
// (2024) Tables 1 and 2 and the Mplus 7.31 output of their final model (OSF, Mplus/modpartial.out), and against the
// same models in OpenMx in desktop R (scripts/validation/mnlfa_continuous.R →
// src/engine/__fixtures__/mnlfacont/reference.json). Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, it } from 'vitest';
import { find } from '../../analyses/mnlfaContinuous';
import { computeColumn } from '../../data/compute';
import { analysisType } from '../../analyses/registry';
import type { AnalysisCtx } from '../../analyses/types';
import { DEFAULT_SETTINGS, type DataInfo } from '../../model/project';
import { exampleModel, exampleSettings, panelPreset } from '../packages';
import type { MnlfacResult } from '../../rengine/mnlfaContinuous';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, example, near, same } from '../../validation/record';
import { exampleOf, load } from './modelHarness';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

type Pair = [number, number];
interface Ref {
  OpenMx: string;
  n: number;
  scalar: { logLik: number; npar: number };
  configural: { logLik: number; npar: number };
  allButOne: number[];
  anchorsOnly: { logLik: number; npar: number };
  anchorsPlusOne: number[];
  final: {
    logLik: number;
    npar: number;
    intercept: Pair[];
    loading: Pair[];
    residual: Pair[];
    residualMale: Pair[];
    residualAge: Pair[];
    difIntercept: Pair[];
    difLoading: Pair[];
    mean: Pair[];
    variance: Pair[];
    correlation: Pair[];
  };
}
const REF = JSON.parse(
  readFileSync(
    join(__dirname, '..', '..', 'engine', '__fixtures__', 'mnlfacont', 'reference.json'),
    'utf8',
  ),
) as Ref;

/** log φ(x), the standard normal density. */
const normalLogPdf = (x: number) => -0.5 * (Math.log(2 * Math.PI) + x * x);

const ITEMS = ['Si1', 'Si3', 'Si6', 'Si8', 'Si10', 'Si11', 'Si14'].concat([
  'Na2',
  'Na4',
  'Na5',
  'Na7',
  'Na9',
  'Na12',
  'Na13',
]);
// Table 1 (all-but-one against scalar, 4 df) and Table 2 (anchors-plus-one against anchors-only, 4 df)
const TABLE1 = [
  16.36, 8.78, 5.44, 7.42, 4.3, 3.05, 16.72, 2.43, 1.15, 11.02, 5.36, 3.9, 22.54, 19.38,
];
const TABLE2: [string, number][] = [
  ['Si1', 10.67],
  ['Si3', 10.3],
  ['Si6', 5.69],
  ['Si8', 5.61],
  ['Si14', 14.44],
  ['Na5', 8.5],
  ['Na7', 1.64],
  ['Na9', 3.03],
  ['Na12', 15.27],
  ['Na13', 5.91],
];
// The final model in Mplus 7.31 (modpartial.out): estimate and SE, items in ITEMS order (x1–x14)
const MPLUS = {
  loading: [
    [0.899, 0.097],
    [0.762, 0.091],
    [0.862, 0.095],
    [1.034, 0.109],
    [1.021, 0.111],
    [0.75, 0.086],
    [0.683, 0.122],
    [0.883, 0.103],
    [1.066, 0.107],
    [0.883, 0.1],
    [1.179, 0.115],
    [0.832, 0.09],
    [0.822, 0.147],
    [1.188, 0.118],
  ],
  intercept: [
    [1.177, 0.123],
    [1.717, 0.109],
    [1.099, 0.119],
    [1.148, 0.138],
    [1.333, 0.138],
    [1.473, 0.105],
    [1.215, 0.129],
    [2.184, 0.121],
    [1.273, 0.136],
    [1.99, 0.12],
    [1.373, 0.149],
    [1.229, 0.11],
    [2.557, 0.155],
    [1.294, 0.151],
  ],
  residual: [
    [0.732, 0.152],
    [1.724, 0.315],
    [1.071, 0.205],
    [0.524, 0.126],
    [0.747, 0.162],
    [0.81, 0.155],
    [0.661, 0.13],
    [1.107, 0.203],
    [0.468, 0.096],
    [1.133, 0.21],
    [0.352, 0.081],
    [0.75, 0.137],
    [0.957, 0.173],
    [0.257, 0.077],
  ],
  residualMale: [
    [-0.163, 0.221],
    [-0.553, 0.197],
    [-0.518, 0.206],
    [-0.009, 0.252],
    [0.085, 0.228],
    [-0.047, 0.203],
    [-0.129, 0.211],
    [0.087, 0.196],
    [0.006, 0.219],
    [-0.125, 0.2],
    [0.328, 0.244],
    [-0.163, 0.197],
    [-0.123, 0.195],
    [0.329, 0.31],
  ],
  residualAge: [
    [-0.024, 0.071],
    [0.071, 0.063],
    [0.045, 0.07],
    [-0.08, 0.082],
    [0.027, 0.069],
    [0.049, 0.07],
    [-0.055, 0.079],
    [0.062, 0.064],
    [0.103, 0.079],
    [0.083, 0.066],
    [0.077, 0.076],
    [0.17, 0.071],
    [-0.019, 0.071],
    [-0.173, 0.086],
  ],
  // Si14 then Na12, by Male then Age
  difIntercept: [
    [-0.16, 0.118],
    [0.045, 0.041],
    [-0.355, 0.145],
    [-0.092, 0.052],
  ],
  difLoading: [
    [0.2, 0.128],
    [0.143, 0.047],
    [0.372, 0.157],
    [0.056, 0.06],
  ],
  // Si then Na, by Male then Age
  mean: [
    [0.138, 0.141],
    [-0.035, 0.045],
    [-0.399, 0.134],
    [-0.122, 0.037],
  ],
  variance: [
    [-0.091, 0.216],
    [-0.047, 0.077],
    [-0.549, 0.205],
    [-0.175, 0.073],
  ],
  // reference Fisher z, by Male, by Age
  correlation: [
    [0.491, 0.141],
    [-0.002, 0.152],
    [0.037, 0.055],
  ],
} as Record<string, Pair[]>;

/** The final model's parameters in the order of MPLUS and the OpenMx reference. */
function ours(r: MnlfacResult): Record<string, Pair[]> {
  const pair = (p: ReturnType<typeof find>): Pair => [p!.est, p!.se!];
  const by = (kind: Parameters<typeof find>[1], m: string | null) =>
    ITEMS.map((it) => pair(find(r, kind, { item: it, moderator: m })));
  const dif = (kind: 'intercept' | 'loading') =>
    ['Si14', 'Na12'].flatMap((it) =>
      ['Male', 'Age_z'].map((m) => pair(find(r, kind, { item: it, moderator: m }))),
    );
  const fx = (kind: 'mean' | 'variance') =>
    ['Si', 'Na'].flatMap((f) =>
      ['Male', 'Age_z'].map((m) => pair(find(r, kind, { factor: f, moderator: m }))),
    );
  return {
    loading: by('loading', null),
    intercept: by('intercept', null),
    residual: by('residual', null),
    residualMale: by('residual', 'Male'),
    residualAge: by('residual', 'Age_z'),
    difIntercept: dif('intercept'),
    difLoading: dif('loading'),
    mean: fx('mean'),
    variance: fx('variance'),
    correlation: [null, 'Male', 'Age_z'].map((m) =>
      pair(find(r, 'correlation', { factor: 'Si ↔ Na', moderator: m })),
    ),
  };
}

it('kolbe2024-ds14-mnlfa: Kolbe et al.’s steps and final model as their tables and Mplus give them, and as OpenMx fits them', async () => {
  // (as the app opens it: the data with the example's recodes, Si1 and Si3 reversed and age standardised, then the
  // diagram and the card with the example's options)
  const ex = exampleOf('kolbe2024-ds14-mnlfa');
  example(ex.id, {
    title: ex.title,
    method: 'MNLFA, continuous items',
    packages: ['stats'],
    definition: ex,
  });
  let data = await load(ex);
  let info: DataInfo = {
    fileName: 'ds14.csv',
    rows: data.cols[0].length,
    missingCells: 0,
    excluded: [],
  };
  for (const k of ex.computed ?? []) ({ data, info } = computeColumn(data, info, k.name, k.expr));
  const run: AnalysisCtx = {
    data,
    info,
    settings: exampleSettings(DEFAULT_SETTINGS, ex.settings),
    pls: null,
    projectName: ex.title,
    model: exampleModel(ex),
  };
  const t = analysisType('mnlfacont')!;
  const options = t.parseOptions({ ...t.defaults(run), ...panelPreset(ex.panel!) })!;
  same('the card is ready to run', t.blocked?.(options as never, run) ?? 'ready', 'ready');
  const r = (await t.run(options as never, run, () => {})) as MnlfacResult;
  same('warnings', r.warnings.join('; '), '');
  same('N', r.n, 541);

  against({
    label: 'Kolbe, Molenaar, Jak & Jorgensen (2024), Psychological Methods 29(2), Tables 1 and 2',
    level: 'published',
  });
  near('configural against scalar: χ²', r.omnibus!.chisq, 112.52, 0.005);
  same('configural against scalar: df', r.omnibus!.df, 48);
  TABLE1.forEach((x, j) => {
    near(`Table 1, ${ITEMS[j]}: χ²`, r.allButOne[j].chisq, x, 0.005);
    same(`Table 1, ${ITEMS[j]}: df`, r.allButOne[j].df, 4);
  });
  same(
    'anchors (two per factor, smallest χ²)',
    [...r.anchors].sort().join(' '),
    'Na2 Na4 Si10 Si11',
  );
  TABLE2.forEach(([item, x], k) => {
    same(`Table 2, row ${k + 1}`, r.anchorsPlusOne[k].item, item);
    near(`Table 2, ${item}: χ²`, r.anchorsPlusOne[k].chisq, x, 0.005);
  });
  same('items with DIF (BH-adjusted p < .05)', r.dif.join(' '), 'Si14 Na12');

  against({
    label: 'Kolbe et al. (2024), the final model in Mplus 7.31 (OSF: Mplus/modpartial.out)',
    level: 'published',
  });
  same('final model: free parameters', r.final.npar, 89);
  // (Mplus counts Male and Age as standard normal variables of the model: their log-likelihood is added)
  const male = data.cols[data.names.indexOf('Male')];
  const age = data.cols[data.names.indexOf('Age_z')];
  let covariates = 0;
  for (let i = 0; i < male.length; i++) covariates += normalLogPdf(male[i]) + normalLogPdf(age[i]);
  near('final model: H0 log-likelihood', r.final.logLik + covariates, -11918.635, 0.0005);
  near('final model: AIC', -2 * (r.final.logLik + covariates) + 2 * 89, 24015.271, 0.001);
  near(
    'final model: BIC',
    -2 * (r.final.logLik + covariates) + Math.log(541) * 89,
    24397.385,
    0.001,
  );
  const got = ours(r);
  for (const [k, rows] of Object.entries(MPLUS))
    rows.forEach(([est, se], i) => {
      // (to the printed digit, plus 5e-5 for where each optimiser stops: residual 10 is 1.13351 here, printed 1.133)
      near(`Mplus, ${k} ${i + 1}`, got[k][i][0], est, 0.00055);
      near(`Mplus, ${k} ${i + 1}: SE`, got[k][i][1], se, 0.0011);
    });

  against({
    label: `scripts/validation/mnlfa_continuous.R: the same models in OpenMx ${REF.OpenMx}`,
    level: 'native',
  });
  near('scalar: log-likelihood', r.scalar.logLik, REF.scalar.logLik, 1e-3);
  same('scalar: parameters', r.scalar.npar, REF.scalar.npar);
  near('configural: log-likelihood', r.configural!.logLik, REF.configural.logLik, 1e-3);
  same('configural: parameters', r.configural!.npar, REF.configural.npar);
  REF.allButOne.forEach((x, j) =>
    near(`all-but-one, ${ITEMS[j]}: χ²`, r.allButOne[j].chisq, x, 2e-3),
  );
  near('anchors-only: log-likelihood', r.anchorsOnly!.logLik, REF.anchorsOnly.logLik, 1e-3);
  REF.anchorsPlusOne.forEach((x, k) =>
    near(`anchors-plus-one, ${r.anchorsPlusOne[k].item}: χ²`, r.anchorsPlusOne[k].chisq, x, 2e-3),
  );
  near('final: log-likelihood', r.final.logLik, REF.final.logLik, 1e-3);
  for (const [k, rows] of Object.entries(REF.final))
    if (Array.isArray(rows))
      (rows as Pair[]).forEach(([est, se], i) => {
        near(`OpenMx, ${k} ${i + 1}`, got[k][i][0], est, 2e-4);
        near(`OpenMx, ${k} ${i + 1}: SE`, got[k][i][1], se, 2e-3);
      });
}, 1_800_000);
