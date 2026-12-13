import { afterEach, expect, it, vi } from 'vitest';
import { testTimeout } from './testTimeout';

afterEach(() => vi.unstubAllEnvs());

it('keeps a test’s own timeout normally', () => {
  vi.stubEnv('STRYKER_SLOW', '');
  expect(testTimeout(300_000)).toBe(300_000);
});

it('raises it to vite.config.ts’s 30 minutes under mutation testing, never lowers it', () => {
  vi.stubEnv('STRYKER_SLOW', '1');
  expect(testTimeout(60_000)).toBe(1_800_000);
  expect(testTimeout(3_600_000)).toBe(3_600_000);
});
