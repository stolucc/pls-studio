// A test's own timeout, raised under mutation testing (STRYKER_SLOW, stryker.config.mjs): the instrumented code runs
// several times slower, and a timeout given to it() wins over vite.config.ts's testTimeout, so a test that names one
// would fail Stryker's initial run (as parcels.test.ts's allocations did on 2026-12-13).

/** Under STRYKER_SLOW at least the configured 30 minutes; otherwise `ms`. */
export const testTimeout = (ms: number): number =>
  process.env.STRYKER_SLOW ? Math.max(ms, 1_800_000) : ms;
