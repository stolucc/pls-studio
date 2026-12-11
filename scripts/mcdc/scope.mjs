// The code held to MC/DC (scripts/mcdc): where a wrong decision gives a wrong statistic or lets a bad request through.
// The statistical engine and the model it reads, and the TypeScript side of the R bridge with the code that turns a
// card's options into its request. The rest of the code is held to branch coverage (vitest coverage thresholds).
// The R side (src/rengine/R: request validation, quoting, code generation) is measured separately.

export const MCDC_INCLUDE = [
  'src/engine/**/*.ts',
  'src/measurement/**/*.ts',
  'src/process/**/*.ts',
  'src/model/**/*.ts',
  'src/rengine/*.ts',
  'src/analyses/calculate.ts',
  'src/analyses/codec.ts',
  'src/analyses/runHash.ts',
];

export const MCDC_EXCLUDE = [
  '**/*.test.ts',
  '**/*.test.tsx',
  '**/*.d.ts',
  '**/__fixtures__/**',
  // (the test runtimes of the R bridge: they start R for the tests and are not part of the app)
  'src/rengine/webrTestRuntime.ts',
  'src/rengine/nativeR.ts',
];
