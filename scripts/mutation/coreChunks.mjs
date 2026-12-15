// The core engine mutation run (stryker.engine-core.config.mjs) in chunks: each chunk is one Stryker run with its
// own incremental file, so whatever a chunk finished is kept when the run stops or hangs (Stryker also saves a
// partial incremental report on an interrupt), and a finished chunk is never run again.
// Line ranges cover every line of each file exactly once (src/stryker.test.ts checks this).

/** @type {{ name: string; file: string; lines?: [number, number] }[]} */
export const CORE_CHUNKS = [
  { name: 'linalg', file: 'src/engine/linalg.ts' },
  { name: 'plscMoments', file: 'src/engine/plscMoments.ts' },
  { name: 'population', file: 'src/engine/population.ts' },
  { name: 'admissibility', file: 'src/engine/admissibility.ts' },
  { name: 'bootstrap', file: 'src/engine/bootstrap.ts' },
  { name: 'pls-1', file: 'src/engine/pls.ts', lines: [1, 700] },
  { name: 'pls-2', file: 'src/engine/pls.ts', lines: [701, 100_000] },
  { name: 'cbsem-1', file: 'src/engine/cbsem.ts', lines: [1, 650] },
  { name: 'cbsem-2', file: 'src/engine/cbsem.ts', lines: [651, 1300] },
  { name: 'cbsem-3', file: 'src/engine/cbsem.ts', lines: [1301, 100_000] },
];

/** The engine's own unit tests: the chunks run these only (the example and validation suites import the engine
 *  too, and made the single run's dry run take 24 minutes and its timeouts as long as their slowest tests). */
export const CHUNK_TESTS = 'src/engine/**/*.test.ts';

/** Stryker's mutate pattern of a chunk. */
export const chunkMutate = (chunk) =>
  chunk.lines ? `${chunk.file}:${chunk.lines[0]}-${chunk.lines[1]}` : chunk.file;

export const chunkDir = 'reports/mutation-engine-core/chunks';
