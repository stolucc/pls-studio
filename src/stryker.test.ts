// The mutation-testing configurations leave the GPU worker's Python venv out of Stryker's sandbox copy: copied, the
// worker run from it never answers and the dry run hangs until its timeout (2026-12-13).
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, expect, it } from 'vitest';

const slow = process.env.STRYKER_SLOW;
afterAll(() => {
  if (slow === undefined) delete process.env.STRYKER_SLOW;
  else process.env.STRYKER_SLOW = slow;
});

it('ignores the GPU venv in both the logic and the engine runs', async () => {
  for (const file of ['stryker.config.mjs', 'stryker.engine.config.mjs']) {
    const url = pathToFileURL(join(__dirname, '..', file)).href;
    const config = (await import(/* @vite-ignore */ url)) as {
      default: { ignorePatterns?: string[] };
    };
    expect(config.default.ignorePatterns, file).toContain('helper/gpusrc/.venv');
  }
});
