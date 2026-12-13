// Mutation testing of the core numeric engines only (npm run test:mutation:engine:core): the estimators every
// result comes from (PLS, PLSc, CB-SEM, the bootstrap, admissibility, linear algebra) and the Monte Carlo
// population. The full engine run (stryker.engine.config.mjs) was estimated at about a week on this machine;
// the other engine files run there, on idle nights.
import engine from './stryker.engine.config.mjs';

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  ...engine,
  mutate: [
    'src/engine/pls.ts',
    'src/engine/plscMoments.ts',
    'src/engine/cbsem.ts',
    'src/engine/bootstrap.ts',
    'src/engine/admissibility.ts',
    'src/engine/linalg.ts',
    'src/engine/population.ts',
  ],
  htmlReporter: { fileName: 'reports/mutation-engine-core/index.html' },
  jsonReporter: { fileName: 'reports/mutation-engine-core/mutation.json' },
  incrementalFile: 'reports/mutation-engine-core/stryker-incremental.json',
};
