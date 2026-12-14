// A column with a single value (or none) in the analysed data. Packages stop on it with messages that do not
// name it ("lavaan->lav_data_full(): some variables have no values (only missings) or no variance", "NAs are not
// allowed in subscripted assignments", "Lapack routine dgesv: system is exactly singular"); the bridge's ps_run
// says which column, by the name it has in the data, and keeps R's message. Found by making each column of every
// recorded request constant. (A hint after R's message, not a verdict: a constant column can be legitimate, as
// the first occasion's time scores of a growth model.) Run with npm run test:webr (native R: PS_NATIVE_R=1).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { rCall, type RPackage } from './bridge';
import { parseCsv } from '../engine/dataset';
import { DEFAULT_OPTIONS, type Dataset, type ModelSpec } from '../engine/types';
import { estimateCbLavaan } from './lavaan';
import { pcorR } from './pcor';
import { estimatePlsR } from './pls';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const mobi = parseCsv(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'mobi.csv'), 'utf8'),
).dataset;

/** The data with column `name` renamed `to` and set to one value. */
function constant(d: Dataset, name: string, to: string): Dataset {
  const j = d.names.indexOf(name);
  return {
    ...d,
    names: d.names.map((n, i) => (i === j ? to : n)),
    cols: d.cols.map((c, i) => (i === j ? c.map(() => 5) : c)),
  };
}

const items = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}${i + 1}`);
const spec = (first: string): ModelSpec => ({
  constructs: [
    {
      name: 'Image',
      type: 'factor',
      mode: 'A',
      indicators: [first, ...items('IMAG', 5).slice(1)],
    },
    { name: 'Satisfaction', type: 'factor', mode: 'A', indicators: items('CUSA', 3) },
  ],
  paths: [{ from: 'Image', to: 'Satisfaction' }],
});
const said =
  /\("Image item \(1\)" has the same value in every row, or no values: a variable of the model that does not vary cannot be analysed; leave it out, or check the data\.\)$/;

it('PLS (cSEM) and CB-SEM (lavaan) name the constant indicator', async () => {
  const d = constant(mobi, 'IMAG1', 'Image item (1)');
  await expect(
    estimatePlsR(d, spec('Image item (1)'), { ...DEFAULT_OPTIONS, missing: 'casewise' }, 'cSEM'),
  ).rejects.toThrow(said);
  await expect(estimateCbLavaan(d, spec('Image item (1)'), 'casewise', 'ML')).rejects.toThrow(said);
}, 600_000);

// (ppcor ran and left the correlations with the constant variable blank, without a word)
it('partial correlations refuse a constant variable, by its name', async () => {
  const d = constant(mobi, 'IMAG1', 'Image item (1)');
  await expect(
    pcorR(d, { vars: ['Image item (1)', 'IMAG2', 'CUSA1'], controls: [], method: 'pearson' }),
  ).rejects.toThrow(
    /^These variables have a single value in the complete cases: Image item \(1\)\. Leave them out\.$/,
  );
  const ok = await pcorR(mobi, {
    vars: ['IMAG1', 'IMAG2', 'CUSA1'],
    controls: [],
    method: 'pearson',
  });
  expect(ok.pairs.every((p) => p.partial.r !== null)).toBe(true);
}, 600_000);

it('a failure without a constant column keeps its own message', async () => {
  // (two indicators with the same values: no constant column, a singular covariance matrix)
  const j = mobi.names.indexOf('IMAG2');
  const copy = {
    ...mobi,
    cols: mobi.cols.map((c, i) => (i === j ? mobi.cols[mobi.names.indexOf('IMAG1')] : c)),
  };
  const err = await estimatePlsR(
    copy,
    {
      ...spec('IMAG1'),
      constructs: spec('IMAG1').constructs.map((c) => ({ ...c, mode: 'B' as const })),
    },
    { ...DEFAULT_OPTIONS, missing: 'casewise' },
    'cSEM',
  ).then(
    () => null,
    (e: Error) => e,
  );
  if (err) expect(err.message).not.toMatch(/same value in every row/);
}, 600_000);

// Cards whose package stopped with a message that names no column, or ran on: conditional process analysis (JN
// interval code hit "missing value where TRUE/FALSE needed"), the endogeneity corrections ("argument must be
// coercible to non-negative integer"), the GLMM with one cluster ("grouping factors must have > 1 sampled level"),
// both growth mixture models ("incorrect number of dimensions", "singular matrix 'a' in solve") and the missing-data
// summary, whose hint was dropped because the column "a" was found inside "values". Replays the first recorded
// request of each with one column made constant.
const PACKAGE: Record<string, RPackage> = {
  ps_cpa: 'manymome',
  ps_endo: 'ivreg',
  ps_glmm: 'lme4',
  ps_gmm: 'lcmm',
  ps_gmm_wide: 'stats',
  ps_missing: 'misty',
};
const CONSTANT: [fn: string, column: string, says: RegExp][] = [
  [
    'ps_cpa',
    'm2',
    /^These variables have a single value in the analysed cases: m2\. Leave them out\.$/,
  ],
  [
    'ps_endo',
    'P',
    /^These variables have a single value in the complete cases: P\. Leave them out\.$/,
  ],
  [
    'ps_glmm',
    'g',
    /^A mixed model needs two or more clusters \(persons in wide data\); the analysed cases have one\./,
  ],
  [
    'ps_gmm',
    'Time',
    /^These variables have a single value in the analysed cases: Time\. Leave them out\.$/,
  ],
  [
    'ps_gmm_wide',
    'x',
    /^These variables have a single value in the analysed persons: x\. Leave them out\.$/,
  ],
  ['ps_missing', 'a', /no variance \("a" has the same value in every row/],
];

type Req = Record<string, any> & { data: { names: string[]; cols: (number | null)[][] } };
const corpus = readFileSync(
  join(__dirname, '..', '..', 'scripts', 'security', 'corpus.jsonl'),
  'utf8',
)
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l) as { call: string; req: string });

/** The first recorded request of `fn` with `column` set to its first value. */
function withConstant(fn: string, column: string): Req {
  const r = JSON.parse(corpus.find((c) => c.call === `${fn}(req)`)!.req) as Req;
  const j = r.data.names.indexOf(column);
  const first = r.data.cols[j].find((v) => v !== null);
  return {
    ...r,
    data: {
      ...r.data,
      cols: r.data.cols.map((c, i) => (i === j ? c.map((v) => (v === null ? v : first!)) : c)),
    },
  };
}

it.each(CONSTANT)(
  '%s refuses a constant %s, by its name',
  async (fn, column, says) => {
    await expect(rCall(fn, withConstant(fn, column), PACKAGE[fn])).rejects.toThrow(says);
  },
  600_000,
);
