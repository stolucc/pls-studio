// Brown, T. A. (2015). Confirmatory Factor Analysis for Applied Research (2nd ed.), chapter 7, the MIMIC model of
// Social Phobia (S1–S3) and Agoraphobia (A1–A3) by Sex in 730 outpatients (Figure 7.5, Tables 7.17–7.18, Mplus):
//   - the exploratory model, every direct effect of Sex fixed at 0 (pp. 282–283): modification indices
//     A1 13.302, A2 10.102, A3 42.748; E.P.C. 0.559, 0.549, −1.046; StdYX E.P.C. 0.120, 0.105, −0.214;
//   - A3's direct effect freed, after which no other index exceeds 4.0 (Jöreskog 1993), Table 7.18:
//     χ²(11) = 3.80; SOCIAL ON SEX −0.109 (0.158), AGORAPH ON SEX −0.475 (0.160, z −2.973),
//     A3 ON SEX −0.985 (0.148, z −6.653).
// The book prints the correlations and SDs (Figure 7.5), not the data: ML depends on the data through their moments
// alone, so the card runs on 730 rows with exactly that covariance matrix.
// Run with WEBR_TESTS=1 npx vitest run src/rengine/brown2015mimic (add PS_NATIVE_R=1 for desktop R).

import { afterAll, beforeAll, expect, it } from 'vitest';
import { mimicDifAnalysis } from '../analyses/invariance';
import type { AnalysisCtx } from '../analyses/types';
import { exactData } from '../engine/exactData';
import type { Dataset } from '../engine/types';
import { DEFAULT_SETTINGS, type ModelState } from '../model/project';
import { near, same } from '../validation/record';
import type { MimicDifResult } from './invariance';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const NAMES = ['S1', 'S2', 'S3', 'A1', 'A2', 'A3', 'SEX'];
// Figure 7.5: the lower triangle of the correlations, and the SDs
const LOWER = [
  [1],
  [0.705, 1],
  [0.724, 0.646, 1],
  [0.213, 0.195, 0.19, 1],
  [0.149, 0.142, 0.128, 0.521, 1],
  [0.155, 0.162, 0.135, 0.557, 0.479, 1],
  [-0.019, -0.024, -0.029, -0.11, -0.074, -0.291, 1],
];
const SD = [2.26, 2.73, 2.11, 2.32, 2.61, 2.44, 0.5];
const cov = NAMES.map((_, a) =>
  NAMES.map((_, b) => (a >= b ? LOWER[a][b] : LOWER[b][a]) * SD[a] * SD[b]),
);

const fac = (name: string, indicators: string[]) => ({
  id: name,
  name,
  type: 'factor',
  mode: 'A',
  indicators,
  x: 0,
  y: 0,
  side: 'left',
});

it('Brown (2015), Table 7.18: DIF by MIMIC with two factors, the score tests with their EPCs, A3’s direct effect freed one at a time', async () => {
  const rows = exactData(cov, 730, 2015);
  const data: Dataset = {
    names: NAMES,
    cols: NAMES.map((_, j) => Float64Array.from(rows, (r) => r[j])),
  };
  const model = {
    constructs: [fac('SOCIAL', ['S1', 'S2', 'S3']), fac('AGORAPH', ['A1', 'A2', 'A3'])],
    paths: [],
    moderations: [],
  } as unknown as ModelState;
  const ctx: AnalysisCtx = {
    data,
    info: null,
    settings: { ...DEFAULT_SETTINGS, method: 'cbsem', estimator: 'ML', missing: 'casewise' },
    pls: null,
    projectName: 'p',
    model,
  };
  // Brown's rule is a modification index above 4.0, uncorrected
  const o = {
    ...mimicDifAnalysis.defaults(ctx),
    constructs: ['SOCIAL', 'AGORAPH'],
    covariate: 'SEX',
    adjust: 'none' as const,
    alpha: 0.05,
    free: true,
    freeMode: 'sequential' as const,
  };
  expect(mimicDifAnalysis.blocked(o, ctx)).toBeNull();
  const r = (await mimicDifAnalysis.run(o, ctx, () => {})) as MimicDifResult;
  expect(r.warnings).toEqual([]);
  same('items', r.items.map((x) => x.item).join(' '), 'S1 S2 S3 A1 A2 A3');
  const at = (item: string) => r.items.find((x) => x.item === item)!;
  const printed: [string, number, number, number][] = [
    ['A1', 13.302, 0.559, 0.12],
    ['A2', 10.102, 0.549, 0.105],
    ['A3', 42.748, -1.046, -0.214],
  ];
  for (const [item, mi, epc, std] of printed) {
    near(`${item} ON SEX: modification index`, at(item).score!, mi, 5e-4);
    near(`${item} ON SEX: E.P.C.`, at(item).epc!, epc, 5e-4);
    near(`${item} ON SEX: StdYX E.P.C.`, at(item).stdEpc!, std, 5e-4);
  }
  // Freed one at a time: A3 only (the others' indices drop below 4.0)
  const f = r.final!;
  same('items freed', f.freed.join(' '), 'A3');
  same('steps', f.steps.length, 1);
  near('final model χ²', f.fit.chisq, 3.8, 5e-3);
  same('final model df', f.fit.df, 11);
  const effect = (factor: string) => f.effects.find((e) => e.factor === factor)!;
  near('SOCIAL ON SEX', effect('SOCIAL').est, -0.109, 5e-4);
  near('SOCIAL ON SEX: SE', effect('SOCIAL').se, 0.158, 5e-4);
  near('AGORAPH ON SEX', effect('AGORAPH').est, -0.475, 5e-4);
  near('AGORAPH ON SEX: SE', effect('AGORAPH').se, 0.16, 5e-4);
  near('AGORAPH ON SEX: z', effect('AGORAPH').z, -2.973, 5e-4);
  const a3 = f.direct.find((x) => x.item === 'A3')!;
  near('A3 ON SEX', a3.est, -0.985, 5e-4);
  near('A3 ON SEX: SE', a3.se, 0.148, 5e-4);
  // Mplus prints z −6.653 from unrounded values (lavaan −6.6537)
  near('A3 ON SEX: z', a3.z, -6.653, 1e-3);
  expect(await mimicDifAnalysis.script!(o, ctx)).toContain('freed <- c(freed, open[k])');
}, 600_000);
