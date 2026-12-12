// IRT (ltm) and latent class analysis (poLCA) in webR, against desktop R
// (scripts/validation/items.R): ltm 1.2-0 in both; poLCA 1.6.0.1 (desktop) vs
// 1.6.0.2 (webR), a patch release. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { irtR, irtScriptR, lcaR, type IrtModel } from './items';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const DIR = join(__dirname, '..', 'engine', '__fixtures__', 'items');
const load = (f: string) => parseCsv(readFileSync(join(DIR, f), 'utf8')).dataset;
const ref = JSON.parse(readFileSync(join(DIR, 'items.json'), 'utf8'));

describe('item response theory (ltm)', () => {
  it.each([
    ['rasch', 'lsat.csv', 'rasch'],
    ['twopl', 'lsat.csv', 'twopl'],
    ['grm', 'science.csv', 'grm'],
  ] as const)(
    '%s matches ltm',
    async (model, file, key) => {
      const d = load(file);
      const r = await irtR(d, d.names, model as IrtModel);
      const theirs = ref.irt[key];
      expect(r.logLik).toBeCloseTo(theirs.logLik, 4);
      expect(r.aic).toBeCloseTo(theirs.aic, 4);
      r.params.forEach((p, i) => {
        for (const [k, v] of Object.entries(theirs.coef[i] as Record<string, number>))
          expect(p.values[k], `${p.item} ${k}`).toBeCloseTo(v, 4);
      });
      expect(r.information).toHaveLength(d.names.length);
      expect(r.theta[0]).toBe(-4);
      // (marginal reliability over the persons, not over the distinct response patterns; for the 2PL on LSAT,
      // mirt's empirical_rxx gives 0.30104 from its own fit, ltm's EAP scores 0.30108)
      expect(r.reliability!).toBeCloseTo(theirs.reliability, 6);
      if (model === 'twopl')
        expect(await irtScriptR(d, d.names, 'twopl')).toContain('ltm(items ~ z1)');
    },
    600_000,
  );
});

describe('latent class analysis (poLCA)', () => {
  it('2 and 3 classes match poLCA (classes ordered by size)', async () => {
    const d = load('values.csv');
    const r = await lcaR(d, ['A', 'B', 'C', 'D'], [2, 3], 10, 20261029);
    r.models.forEach((m, i) => {
      const t = ref.lca[i];
      expect(m.k).toBe(t.k);
      expect(m.llik).toBeCloseTo(t.llik, 3);
      expect(m.bic).toBeCloseTo(t.bic, 3);
      expect([...m.shares].sort()).toEqual(t.shares.map((x: number) => expect.closeTo(x, 3)));
      expect(m.probs[0].byClass).toHaveLength(m.k);
    });
  }, 600_000);
});

describe('latent profiles with one class (closed form)', () => {
  // One class is a single normal distribution: its ML estimates are the sample means and the covariances with
  // divisor n (EEE; EEI keeps the diagonal), and the log-likelihood follows from them in closed form.
  const n = 40;
  const rows = Array.from({ length: n }, (_, i) => {
    const x = Math.sin(i + 1) * 2 + 5;
    const y = 0.6 * x + Math.cos(3 * (i + 1));
    const z = 0.3 * y - 0.4 * x + Math.sin(7 * (i + 1));
    return [x, y, z];
  });
  const d = parseCsv(['x,y,z', ...rows.map((r) => r.join(','))].join('\n')).dataset;
  const p = 3;
  const mean = [0, 1, 2].map((j) => rows.reduce((s, r) => s + r[j], 0) / n);
  const cov = [0, 1, 2].map((a) =>
    [0, 1, 2].map((b) => rows.reduce((s, r) => s + (r[a] - mean[a]) * (r[b] - mean[b]), 0) / n),
  );
  const det3 = (m: number[][]) =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  // At the ML estimates the sum of the squared Mahalanobis distances is n·p, so
  // log L = −n/2 · (p·log 2π + log det S + p).
  const ll = (s: number[][]) => (-n / 2) * (p * Math.log(2 * Math.PI) + Math.log(det3(s)) + p);
  const diag = cov.map((r, a) => r.map((v, b) => (a === b ? v : 0)));

  it.each([
    ['EEE', cov, p + (p * (p + 1)) / 2],
    ['EEI', diag, 2 * p],
  ] as const)(
    '%s: the means, the covariances with divisor n and the log-likelihood of one normal',
    async (structure, s, npar) => {
      const r = await lcaR(d, ['x', 'y', 'z'], [1], 10, 1, { model: 'lpa', structure });
      const m = r.models[0];
      expect(m.k).toBe(1);
      expect(m.shares).toEqual([1]);
      expect(m.npar).toBe(npar);
      expect(m.llik).toBeCloseTo(ll(s), 6);
      expect(m.bic).toBeCloseTo(-2 * ll(s) + npar * Math.log(n), 6);
      m.means![0].forEach((v, j) => expect(v, `mean ${j}`).toBeCloseTo(mean[j], 8));
      m.cov![0].forEach((row, a) =>
        row.forEach((v, b) => expect(v, `cov ${a},${b}`).toBeCloseTo(s[a][b], 8)),
      );
      expect(m.entropy ?? null).toBeNull();
    },
    120_000,
  );
});
