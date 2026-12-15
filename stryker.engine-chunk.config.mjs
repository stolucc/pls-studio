// One chunk of the core engine mutation run (scripts/mutation/runCoreChunks.mjs sets STRYKER_CHUNK): the chunk's
// part of a core file, against the engine's own unit tests, with its own incremental file and reports.
import core from './stryker.engine-core.config.mjs';
import { CHUNK_TESTS, CORE_CHUNKS, chunkDir, chunkMutate } from './scripts/mutation/coreChunks.mjs';

const name = process.env.STRYKER_CHUNK;
const chunk = CORE_CHUNKS.find((c) => c.name === name);
if (!chunk)
  throw new Error(
    `STRYKER_CHUNK must name a chunk of scripts/mutation/coreChunks.mjs (got "${name}").`,
  );
// read by vite.config.ts: only these test files
process.env.STRYKER_TESTS = CHUNK_TESTS;

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  ...core,
  mutate: [chunkMutate(chunk)],
  ignoreStatic: true,
  timeoutMS: 60_000,
  reporters: ['clear-text', 'progress', 'json'],
  jsonReporter: { fileName: `${chunkDir}/${chunk.name}.mutation.json` },
  incrementalFile: `${chunkDir}/${chunk.name}.incremental.json`,
};
