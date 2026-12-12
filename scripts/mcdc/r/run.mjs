// MC/DC of the R bridge (npm run test:mcdc:r): runs the webR tests in native mode (src/rengine/nativeR.ts) on a
// bridge directory whose files source the real ones with their decisions recorded (scripts/mcdc/r/runtime.R), then
// writes the report (scripts/mcdc/report.mjs --r; reports/mcdc-r/mcdc.json).
//
// By default only the tests that compare with a reference run (src/validation/features.ts: an entry other than
// 'none'), so the report shows which branches of the R code, and so which options of the analyses, are validated
// and which are not. --all runs every webR test; --slow adds the slow ones (WEBR_SLOW); --partial also logs every
// partial match of a name by $ to reports/mcdc-r/partial.tsv (hook.R). Further arguments narrow
// the test files as vitest's filters do. Tests that run their own R code in webR (withR) are not recorded.
//
//   node scripts/mcdc/r/run.mjs [--all] [--slow] [--partial] [filter...]

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { transform } from 'esbuild';

const root = resolve(import.meta.dirname, '..', '..', '..');
const out = join(root, 'reports', 'mcdc-r');
const bridge = join(out, 'bridge');
const records = join(out, 'records');
const sourceDir = join(root, 'src', 'rengine', 'R');

const flags = new Set(process.argv.slice(2).filter((a) => a.startsWith('--')));
const filters = process.argv.slice(2).filter((a) => !a.startsWith('--'));

/** The webR test files of the features that compare with a reference (all webR test files with --all). */
async function testFiles() {
  const code = (
    await transform(readFileSync(join(root, 'src', 'validation', 'features.ts'), 'utf8'), {
      loader: 'ts',
      format: 'esm',
    })
  ).code;
  const tmp = join(tmpdir(), `features-${process.pid}.mjs`);
  writeFileSync(tmp, code);
  const { FEATURES } = await import(pathToFileURL(tmp).href);
  rmSync(tmp);
  const files = [];
  for (const [key, entry] of Object.entries(FEATURES)) {
    if (entry === 'none' && !flags.has('--all')) continue;
    const file = ['ts', 'tsx']
      .map((ext) => `src/${key}.webr.test.${ext}`)
      .find((f) => existsSync(join(root, f)));
    if (file && (!filters.length || filters.some((f) => file.includes(f)))) files.push(file);
  }
  return files.sort();
}

/** The bridge directory: the recorder first, a stub per R file in the original's order, the flush hook last. */
function makeBridge() {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(bridge, { recursive: true });
  const r = (s) => JSON.stringify(s);
  writeFileSync(
    join(bridge, '000_mcdc_runtime.R'),
    `source(${r(join(root, 'scripts', 'mcdc', 'r', 'runtime.R'))})\n`,
  );
  for (const name of readdirSync(sourceDir).filter((f) => f.endsWith('.R'))) {
    writeFileSync(
      join(bridge, name),
      `mcdc_source(${r(join(sourceDir, name))}, ${r(`src/rengine/R/${name}`)})\n`,
    );
  }
  writeFileSync(
    join(bridge, 'zzzz_mcdc_hook.R'),
    `source(${r(join(root, 'scripts', 'mcdc', 'r', 'hook.R'))})\n`,
  );
}

const files = await testFiles();
if (!files.length) {
  console.error('No test files selected.');
  process.exit(1);
}
makeBridge();
console.log(`${files.length} test files, native R with the decisions recorded`);
const env = {
  ...process.env,
  WEBR_TESTS: '1',
  PS_NATIVE_R: '1',
  MCDC_R_BRIDGE: bridge,
  MCDC_DIR: records,
  ...(flags.has('--slow') ? { WEBR_SLOW: '1' } : {}),
  ...(flags.has('--partial') ? { MCDC_PARTIAL_LOG: join(out, 'partial.tsv') } : {}),
};
spawnSync('npx', ['vitest', 'run', ...files], { cwd: root, env, stdio: 'inherit' });
const report = spawnSync('node', ['scripts/mcdc/report.mjs', '--r', '--records', records], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(report.status ?? 1);
