// The session pool the Monte Carlo card tests run their chunks on (modelHarness.ts growingMap): it starts small, takes a
// session more when cores are free, keeps each lane on its own session and returns the results in order.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { McDesign } from '../../engine/montecarlo';
import { dumpMcRows, growingMap } from './modelHarness';

const tick = () => new Promise((r) => setTimeout(r, 1));

describe('growingMap', () => {
  it('starts on `start` sessions and grows to `max` while cores are free, results in order', async () => {
    const used = new Set<number>();
    let running = 0,
      peak = 0;
    const out = await growingMap(
      Array.from({ length: 20 }, (_, i) => i),
      async (i, session) => {
        used.add(session);
        peak = Math.max(peak, ++running);
        await tick();
        running--;
        return i * 2;
      },
      { start: 2, max: 5 },
      () => 8,
    );
    expect(out).toEqual(Array.from({ length: 20 }, (_, i) => i * 2));
    expect([...used].sort()).toEqual([0, 1, 2, 3, 4]);
    expect(peak).toBe(5);
  });

  it('stays at `start` when the machine is busy', async () => {
    const used = new Set<number>();
    await growingMap(
      Array.from({ length: 10 }, (_, i) => i),
      async (_i, session) => {
        used.add(session);
        await tick();
      },
      { start: 2, max: 6 },
      () => 1,
    );
    expect([...used].sort()).toEqual([0, 1]);
  });

  it('rejects on the first failure and starts nothing more', async () => {
    let started = 0;
    await expect(
      growingMap(
        Array.from({ length: 10 }, (_, i) => i),
        async (i) => {
          started++;
          await tick();
          if (i === 1) throw new Error('chunk failed');
        },
        { start: 2, max: 2 },
        () => 0,
      ),
    ).rejects.toThrow('chunk failed');
    expect(started).toBeLessThan(5);
  });
});

describe('PS_MC_DUMP', () => {
  const saved = process.env.PS_MC_DUMP;
  afterEach(() => {
    if (saved === undefined) delete process.env.PS_MC_DUMP;
    else process.env.PS_MC_DUMP = saved;
  });

  it('saves a card run’s summary rows when set, nothing when not', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mcdump-'));
    try {
      const design = { seed: 7, bootSamples: 0, sampleSizes: [100, 500] } as unknown as McDesign;
      const rows = [{ estimator: 'PLS', n: 100, param: { key: 'path:A:B' }, mean: 0.3 }] as never;
      delete process.env.PS_MC_DUMP;
      dumpMcRows('card-a', design, rows);
      expect(readdirSync(dir)).toEqual([]);
      process.env.PS_MC_DUMP = dir;
      dumpMcRows('card-a', design, rows);
      dumpMcRows('card-a', { ...design, bootSamples: 200 } as McDesign, rows);
      expect(readdirSync(dir).sort()).toEqual([
        'card-a.boot.n100-500.json',
        'card-a.n100-500.json',
      ]);
      const saved = JSON.parse(readFileSync(join(dir, 'card-a.n100-500.json'), 'utf8'));
      expect(saved).toMatchObject({
        id: 'card-a',
        seed: 7,
        rows: [{ estimator: 'PLS', mean: 0.3 }],
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
