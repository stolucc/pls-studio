// The power analysis bridge (power.ts): the request it sends to R's ps_power for the analyses that do not fit the
// model (the RMSEA tests of close and not-close fit, n_max) and how it reads the reply (R's unboxed scalars and
// NA as non-numbers). The bridge to R is a stand-in.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PowerInput } from './power';

const bridge = vi.hoisted(() => ({
  calls: [] as { fn: string; req: Record<string, unknown>; pkg: string }[],
  scripts: [] as { fn: string; req: Record<string, unknown>; pkg: string }[],
  reply: {} as Record<string, unknown>,
}));
vi.mock('./bridge', () => ({
  rCall: async (fn: string, req: Record<string, unknown>, pkg: string) => {
    bridge.calls.push({ fn, req, pkg });
    return bridge.reply;
  },
  rScript: async (fn: string, req: Record<string, unknown>, pkg: string) => {
    bridge.scripts.push({ fn, req, pkg });
    return '# script';
  },
  rStrings: (v: unknown) => (Array.isArray(v) ? v : v == null ? [] : [v]),
}));

const engine = { package: 'stats', version: '4.6.2' };

beforeEach(() => {
  bridge.calls.length = 0;
  bridge.scripts.length = 0;
});

describe('power analysis bridge', () => {
  it('sends the RMSEA test of not-close fit to ps_power with semPower, without a model, and reads its noncentralities', async () => {
    const { powerR } = await import('./power');
    const input: PowerInput = {
      analysis: 'rmseafit',
      alpha: 0.05,
      test: 'notclose',
      e0: 0.05,
      ea: 0.01,
      df: 10,
      type: 'apriori',
      power: 0.8,
    };
    bridge.reply = {
      analysis: 'rmseafit',
      type: 'apriori',
      test: 'notclose',
      alpha: 0.05,
      power: 0.80008,
      n: 750,
      df: 10,
      chiCrit: 14.4457,
      e0: 0.05,
      ea: 0.01,
      ncp0: 18.725,
      ncpa: 0.749,
      curve: { n: [10, 750], power: [0.05, 0.8] },
      warnings: 'N is large',
      engine,
    };
    const r = await powerR(input, null);
    expect(bridge.calls).toEqual([{ fn: 'ps_power', req: { power: input }, pkg: 'semPower' }]);
    expect(r).toEqual({
      analysis: 'rmseafit',
      type: 'apriori',
      test: 'notclose',
      alpha: 0.05,
      power: 0.80008,
      n: 750,
      df: 10,
      chiCrit: 14.4457,
      e0: 0.05,
      ea: 0.01,
      ncp0: 18.725,
      ncpa: 0.749,
      curve: { n: [10, 750], power: [0.05, 0.8] },
      warnings: ['N is large'],
      engine,
    });
  });

  it('reads n_max: its slope, bound, noncentrality and unrounded N, with a one-column grid as R unboxes it', async () => {
    const { powerR } = await import('./power');
    bridge.reply = {
      analysis: 'nmax',
      alpha: 0.05,
      power: 0.8,
      gamma: 0.3,
      rho: 0.7,
      lambda: 7.8488605,
      nExact: 168.044,
      n: 169,
      grid: { rho: 0.7, n: 169 },
      warnings: [],
      engine,
    };
    const r = await powerR(
      { analysis: 'nmax', alpha: 0.05, power: 0.8, gamma: 0.3, rho: 0.7 },
      null,
    );
    expect(r).toMatchObject({
      gamma: 0.3,
      rho: 0.7,
      lambda: 7.8488605,
      nExact: 168.044,
      n: 169,
      grid: { rho: [0.7], n: [169] },
    });
  });

  it('leaves out values R sent as NA, NaN or not at all', async () => {
    const { powerR } = await import('./power');
    bridge.reply = {
      analysis: 'rmseafit',
      e0: 'NA',
      ea: null,
      ncp0: Number.NaN,
      ncpa: Number.POSITIVE_INFINITY,
      gamma: '0.3',
      rho: 'NA',
      lambda: null,
      nExact: Number.NaN,
      grid: [],
      warnings: null,
      engine,
    };
    const r = await powerR({ analysis: 'rmseafit', alpha: 0.05 }, null);
    expect(r).toEqual({ analysis: 'rmseafit', warnings: [], engine });
  });

  it('needs the model for a parameter, and writes the script of the same request', async () => {
    const { powerR, powerScriptR, powerRequest } = await import('./power');
    expect(() =>
      powerRequest(
        { analysis: 'parameter', alpha: 0.05, param: { lhs: 'A', op: '~~', rhs: 'B', value: 0 } },
        null,
      ),
    ).toThrow(/needs the CB-SEM model/);
    await expect(
      powerR({ analysis: 'equivalence', alpha: 0.05, source: 'model' }, null),
    ).rejects.toThrow(/needs the CB-SEM model/);
    const input: PowerInput = { analysis: 'nmax', alpha: 0.01, power: 0.9, gamma: 0.2, rho: 0 };
    expect(await powerScriptR(input, null)).toBe('# script');
    expect(bridge.scripts).toEqual([{ fn: 'ps_power', req: { power: input }, pkg: 'semPower' }]);
    expect(bridge.calls).toEqual([]);
  });
});
