// Run the core engine mutation chunks one after another (scripts/mutation/coreChunks.mjs), skipping the finished
// ones: node scripts/mutation/runCoreChunks.mjs [chunk names...]. A chunk is finished when its Stryker run exits
// cleanly (recorded in <chunkDir>/done.json). A new chunk's incremental file starts as a copy of
// reports/mutation-engine-core/stryker-incremental.json, so results of earlier runs are reused. Each chunk logs
// to <chunkDir>/<name>.log.
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { CORE_CHUNKS, chunkDir } from './coreChunks.mjs';

const seed = 'reports/mutation-engine-core/stryker-incremental.json';
const doneFile = `${chunkDir}/done.json`;
mkdirSync(chunkDir, { recursive: true });
const done = existsSync(doneFile) ? JSON.parse(readFileSync(doneFile, 'utf8')) : {};
const wanted = process.argv.slice(2);
for (const chunk of CORE_CHUNKS) {
  if (wanted.length && !wanted.includes(chunk.name)) continue;
  if (done[chunk.name]) {
    console.log(`${chunk.name}: done ${done[chunk.name]}, skipped`);
    continue;
  }
  const incremental = `${chunkDir}/${chunk.name}.incremental.json`;
  if (!existsSync(incremental) && existsSync(seed)) copyFileSync(seed, incremental);
  console.log(`${chunk.name}: started ${new Date().toISOString()}`);
  const log = openSync(`${chunkDir}/${chunk.name}.log`, 'a');
  const run = spawnSync('npx', ['stryker', 'run', 'stryker.engine-chunk.config.mjs'], {
    env: { ...process.env, STRYKER_CHUNK: chunk.name },
    stdio: ['ignore', log, log],
  });
  if (run.status !== 0) {
    console.log(
      `${chunk.name}: stopped (exit ${run.status ?? run.signal}); its partial results are kept`,
    );
    process.exit(1);
  }
  done[chunk.name] = new Date().toISOString();
  writeFileSync(doneFile, JSON.stringify(done, null, 2));
  console.log(`${chunk.name}: done ${done[chunk.name]}`);
}
