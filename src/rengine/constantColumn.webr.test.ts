// A column with a single value (or none) in the analysed data. Packages stop on it with messages that do not
// name it ("lavaan->lav_data_full(): some variables have no values (only missings) or no variance", "NAs are not
// allowed in subscripted assignments", "Lapack routine dgesv: system is exactly singular"); the bridge's ps_run
// says which column, by the name it has in the data, and keeps R's message. Found by making each column of every
// recorded request constant. (A hint after R's message, not a verdict: a constant column can be legitimate, as
// the first occasion's time scores of a growth model.) Run with npm run test:webr (native R: PS_NATIVE_R=1).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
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
