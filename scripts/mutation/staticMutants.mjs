// Static mutants of the core engine chunks, checked by hand. Stryker's vitest runner does not apply a mutant to
// code that runs while a test file loads (an engine call in a describe body), so it reports such "static"
// mutants as surviving whether a test would kill them or not. This applies each one to a copy of the source and
// runs the engine's tests: node scripts/mutation/staticMutants.mjs <sandbox dir> [results.jsonl] [--all]
// (--all: the dynamic survivors too, whose reported status may be stale; see staticSurvivors).
// The sandbox is a copy of the repository (src, configs; node_modules linked), so the working tree is never
// changed. Every result is appended to the JSONL file as soon as it is known; a stopped run resumes after the
// mutants already there.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHUNK_TESTS, CORE_CHUNKS, chunkDir } from './coreChunks.mjs';

/** The source with the text at a report location (1-based lines and columns, end exclusive) replaced. */
export function applyMutant(source, location, replacement) {
  const lines = source.split('\n');
  const offset = ({ line, column }) =>
    lines.slice(0, line - 1).reduce((s, l) => s + l.length + 1, 0) + column - 1;
  const start = offset(location.start);
  const end = offset(location.end);
  return source.slice(0, start) + replacement + source.slice(end);
}

/**
 * The static mutants each chunk reports as surviving or not covered, in its own lines; with `all`, every such
 * mutant (Stryker's incremental mode reused "Survived" from earlier runs although new tests covered the mutant:
 * admissibility.ts 262 and 403, killed by the current tests, were reported surviving).
 */
export function staticSurvivors(
  readReport = (name) => JSON.parse(readFileSync(`${chunkDir}/${name}.mutation.json`, 'utf8')),
  all = false,
) {
  const out = [];
  for (const chunk of CORE_CHUNKS) {
    const report = readReport(chunk.name);
    const key = Object.keys(report.files).find((k) => k.endsWith(chunk.file));
    const [a, b] = chunk.lines ?? [1, Infinity];
    for (const m of report.files[key].mutants) {
      const line = m.location.start.line;
      if ((!all && !m.static) || line < a || line > b) continue;
      if (m.status !== 'Survived' && m.status !== 'NoCoverage') continue;
      out.push({
        id: `${chunk.file}#${m.id}`,
        file: chunk.file,
        source: report.files[key].source,
        location: m.location,
        mutator: m.mutatorName,
        replacement: m.replacement,
      });
    }
  }
  return out;
}

const main = process.argv[1]?.endsWith('staticMutants.mjs');
if (main) {
  const args = process.argv.slice(2);
  const all = args.includes('--all');
  const [sandbox, results = join(chunkDir, 'static.jsonl')] = args.filter((a) => a !== '--all');
  if (!sandbox || !existsSync(join(sandbox, 'package.json')))
    throw new Error('Give the sandbox copy of the repository as the first argument.');
  const done = new Set(
    existsSync(results)
      ? readFileSync(results, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l).id)
      : [],
  );
  const todo = staticSurvivors(undefined, all).filter((m) => !done.has(m.id));
  console.log(`${todo.length} static mutants to check (${done.size} done)`);
  // (a stop restores the mutated file, so the sandbox stays the source the chunks mutated)
  let restore = () => {};
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.on(signal, () => {
      restore();
      process.exit(130);
    });
  for (const m of todo) {
    const target = join(sandbox, m.file);
    // (the mutant's location refers to the source the chunk mutated)
    const original = readFileSync(target, 'utf8');
    if (original !== m.source)
      throw new Error(
        `${m.file} in the sandbox is not the source the chunks mutated; copy it again.`,
      );
    restore = () => writeFileSync(target, original);
    writeFileSync(target, applyMutant(original, m.location, m.replacement));
    const started = Date.now();
    // (thread workers die with vitest, so a mutant stopped at the time limit leaves no process behind)
    const run = spawnSync(
      join(sandbox, 'node_modules', '.bin', 'vitest'),
      ['run', '--bail=1', '--pool=threads', CHUNK_TESTS.replace('/**/*.test.ts', '')],
      { cwd: sandbox, stdio: 'ignore', timeout: 120_000, killSignal: 'SIGKILL' },
    );
    writeFileSync(target, original);
    const status = run.error ? 'Timeout' : run.status === 0 ? 'Survived' : 'Killed';
    appendFileSync(
      results,
      JSON.stringify({
        id: m.id,
        file: m.file,
        line: m.location.start.line,
        mutator: m.mutator,
        replacement: m.replacement,
        status,
        ms: Date.now() - started,
      }) + '\n',
    );
    console.log(`${m.id} line ${m.location.start.line}: ${status}`);
  }
}
