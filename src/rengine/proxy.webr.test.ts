// The score proxies (factor determinacy, Guttman's minimum correlation, the sum score's correlation with the factor)
// in lavaan's results through webR: equal to native lavaan's (scripts/validation/proxy.R) and to the built-in engine's.
// Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { estimateCb } from '../engine/cbsem';
import { parseCsv } from '../engine/dataset';
import type { ModelSpec } from '../engine/types';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const fixture = (...p: string[]) =>
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', ...p), 'utf8');
const factor = (name: string, p: string, k: number) => ({
  name,
  mode: 'A' as const,
  type: 'factor' as const,
  indicators: Array.from({ length: k }, (_, i) => `${p}${i + 1}`),
});
const spec: ModelSpec = {
  constructs: [
    factor('Image', 'IMAG', 4),
    factor('Quality', 'PERQ', 3),
    factor('Satisfaction', 'CUSA', 3),
  ],
  paths: [
    { from: 'Image', to: 'Satisfaction' },
    { from: 'Quality', to: 'Satisfaction' },
  ],
  covariances: [{ kind: 'indicator', a: 'IMAG1', b: 'IMAG2' }],
};

it('lavaan’s results carry the score proxies of native lavaan and of the built-in engine', async () => {
  const ref = JSON.parse(fixture('proxy', 'reference.json'));
  const data = parseCsv(fixture('mobi.csv')).dataset;
  const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
  const own = estimateCb(data, spec, 'casewise', 'ML');
  ref.factors.forEach((f: string, k: number) => {
    const j = r.constructs.indexOf(f);
    const p = r.proxies![j]!;
    expect(p.determinacy, f).toBeCloseTo(ref.determinacy[k], 5);
    expect(p.sumScore, f).toBeCloseTo(ref.sumScore[k], 5);
    expect(p.guttman, f).toBeCloseTo(2 * p.determinacy ** 2 - 1, 10);
    expect(p.determinacy, f).toBeCloseTo(own.proxies![j]!.determinacy, 5);
  });
}, 300_000);

// Ordinal indicators with an observed covariate: lavaan's default conditional.x leaves its implied moments without
// cov (res.cov given the covariates, cov.x the covariates'), and the bridge's $cov read cov.x by partial name, so no
// factor had indicators and the proxies were missing.
it('ordinal indicators with an observed covariate (conditional.x): every factor still has its score proxies', async () => {
  const data = parseCsv(fixture('mobi.csv')).dataset;
  const ordinal: ModelSpec = {
    constructs: [
      factor('Image', 'IMAG', 4),
      factor('Satisfaction', 'CUSA', 3),
      { name: 'Complaints', mode: 'A', type: 'factor', indicators: ['CUSCO'] },
    ],
    paths: [
      { from: 'Complaints', to: 'Image' },
      { from: 'Image', to: 'Satisfaction' },
    ],
    ordered: ['IMAG1', 'IMAG2', 'IMAG3', 'IMAG4', 'CUSA1', 'CUSA2', 'CUSA3'],
  };
  const r = await estimateCbLavaan(data, ordinal, 'casewise', 'WLSMV');
  for (const f of ['Image', 'Satisfaction']) {
    const p = r.proxies?.[r.constructs.indexOf(f)];
    expect(p, f).toBeTruthy();
    expect(p!.determinacy, f).toBeGreaterThan(0.5);
    expect(p!.determinacy, f).toBeLessThanOrEqual(1);
  }
}, 300_000);
