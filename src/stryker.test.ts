// The mutation-testing configurations leave the GPU worker's Python venv out of Stryker's sandbox copy: copied, the
// worker run from it never answers and the dry run hangs until its timeout (2026-12-13).
import { existsSync } from 'node:fs';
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
