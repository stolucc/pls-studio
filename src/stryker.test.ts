// The mutation-testing configurations leave the GPU worker's Python venv out of Stryker's sandbox copy: copied, the
// worker run from it never answers and the dry run hangs until its timeout (2026-12-13).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, expect, it } from 'vitest';

const slow = process.env.STRYKER_SLOW;
afterAll(() => {
  if (slow === undefined) delete process.env.STRYKER_SLOW;
  else process.env.STRYKER_SLOW = slow;
});

it('ignores the GPU venv in both the logic and the engine runs', async () => {
  for (const file of [
    'stryker.config.mjs',
    'stryker.engine.config.mjs',
    'stryker.engine-core.config.mjs',
  ]) {
    const url = pathToFileURL(join(__dirname, '..', file)).href;
    const config = (await import(/* @vite-ignore */ url)) as {
      default: { ignorePatterns?: string[] };
    };
    expect(config.default.ignorePatterns, file).toContain('helper/gpusrc/.venv');
  }
});

it('the core engine run mutates engine files only, each one the full engine run also covers', async () => {
  const load = async (file: string) =>
    (
      (await import(/* @vite-ignore */ pathToFileURL(join(__dirname, '..', file)).href)) as {
        default: { mutate: string[]; incrementalFile: string };
      }
    ).default;
  const core = await load('stryker.engine-core.config.mjs');
  const engine = await load('stryker.engine.config.mjs');
  const excluded = engine.mutate.filter((m) => m.startsWith('!')).map((m) => m.slice(1));
  for (const f of core.mutate) {
    expect(f, f).toMatch(/^src\/engine\/\w+\.ts$/);
    expect(existsSync(join(__dirname, '..', f)), f).toBe(true);
    expect(excluded, f).not.toContain(f);
  }
  // (its own incremental file: the two runs do not overwrite each other's results)
  expect(core.incrementalFile).not.toBe(engine.incrementalFile);
});

it('the core run in chunks: every line of every core file in exactly one chunk, each with its own files', async () => {
  const { CORE_CHUNKS, CHUNK_TESTS, chunkMutate } = await import(
    '../scripts/mutation/coreChunks.mjs'
  );
  const core = (
    (await import(
      /* @vite-ignore */ pathToFileURL(join(__dirname, '..', 'stryker.engine-core.config.mjs')).href
    )) as { default: { mutate: string[] } }
  ).default;
  expect([...new Set(CORE_CHUNKS.map((c) => c.file))].sort()).toEqual([...core.mutate].sort());
  expect(new Set(CORE_CHUNKS.map((c) => c.name)).size).toBe(CORE_CHUNKS.length);
  for (const file of core.mutate) {
    const lines = readFileSync(join(__dirname, '..', file), 'utf8').split('\n').length;
    const ranges = CORE_CHUNKS.filter((c) => c.file === file)
      .map((c) => c.lines ?? [1, Infinity])
      .sort((a, b) => a[0] - b[0]);
    expect(ranges[0][0], file).toBe(1);
    for (let k = 1; k < ranges.length; k++) expect(ranges[k][0], file).toBe(ranges[k - 1][1] + 1);
    expect(ranges[ranges.length - 1][1], file).toBeGreaterThanOrEqual(lines);
  }
  expect(chunkMutate({ name: 'x', file: 'a.ts', lines: [3, 9] })).toBe('a.ts:3-9');
  expect(chunkMutate({ name: 'x', file: 'a.ts' })).toBe('a.ts');
  expect(CHUNK_TESTS).toBe('src/engine/**/*.test.ts');

  // a chunk's configuration: its part of the file, its own incremental file, the engine tests only
  process.env.STRYKER_CHUNK = 'cbsem-2';
  const chunk = (
    (await import(
      /* @vite-ignore */ `${pathToFileURL(join(__dirname, '..', 'stryker.engine-chunk.config.mjs')).href}?cbsem-2`
    )) as {
      default: { mutate: string[]; incrementalFile: string; timeoutMS: number };
    }
  ).default;
  expect(chunk.mutate).toEqual(['src/engine/cbsem.ts:651-1300']);
  expect(chunk.incrementalFile).toBe(
    'reports/mutation-engine-core/chunks/cbsem-2.incremental.json',
  );
  expect(chunk.timeoutMS).toBe(60_000);
  expect(process.env.STRYKER_TESTS).toBe(CHUNK_TESTS);
  delete process.env.STRYKER_CHUNK;
  delete process.env.STRYKER_TESTS;
  process.env.STRYKER_CHUNK = 'nope';
  await expect(
    import(
      /* @vite-ignore */ `${pathToFileURL(join(__dirname, '..', 'stryker.engine-chunk.config.mjs')).href}?nope`
    ),
  ).rejects.toThrow(
    'STRYKER_CHUNK must name a chunk of scripts/mutation/coreChunks.mjs (got "nope").',
  );
  delete process.env.STRYKER_CHUNK;
});
