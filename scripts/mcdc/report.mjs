// The MC/DC report (npm run test:mcdc runs the instrumented tests, then this): every decision in scope
// (scripts/mcdc/scope.mjs), run or not, with the evaluations the tests recorded (MCDC_DIR, default
// reports/mcdc/records). Prints coverage per area and in total, writes reports/mcdc/mcdc.json (every decision that
// falls short, with the conditions whose independent effect no test showed), and with --min <percent> exits 1 when
// the share of conditions shown independent is below it. With --r, the report on the R bridge instead
// (scripts/mcdc/r/run.mjs; records and report in reports/mcdc-r, per R file): its decision tables come with the
// records, since the R workers register every file's decisions when they source it.
//
//   node scripts/mcdc/report.mjs [--r] [--records <dir>] [--min <percent>] [--gaps <file substring>]

import { globSync, mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { collectDecisions, inScope } from './plugin.mjs';
import { mergeRecords, pct, summarise } from './analyse.mjs';
import { MCDC_EXCLUDE, MCDC_INCLUDE } from './scope.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? undefined : process.argv[i + 1];
};
const rMode = process.argv.includes('--r');
const outDir = rMode ? 'reports/mcdc-r' : 'reports/mcdc';
const recordsDir = arg('--records') ?? process.env.MCDC_DIR ?? `${outDir}/records`;
const min = arg('--min') === undefined ? undefined : Number(arg('--min'));
const gapsFor = arg('--gaps');

const records = existsSync(recordsDir)
  ? readdirSync(recordsDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(readFileSync(join(recordsDir, f), 'utf8')))
  : [];
const merged = mergeRecords(records);

function typeScriptDecisions() {
  const files = [...new Set(MCDC_INCLUDE.flatMap((g) => globSync(g)))]
    .filter((f) => inScope(f, MCDC_INCLUDE, MCDC_EXCLUDE))
    .sort();
  return Object.fromEntries(files.map((f) => [f, collectDecisions(readFileSync(f, 'utf8'), f)]));
}
const decisions = rMode ? merged.decisions : typeScriptDecisions();
const { files: perFile, total } = summarise(decisions, merged.evaluations);

const area = (f) => (rMode ? f.split('/').pop() : f.split('/').slice(0, 2).join('/'));
const areas = {};
for (const [f, s] of Object.entries(perFile)) {
  const a = (areas[area(f)] ??= {
    decisions: 0,
    decisionsCovered: 0,
    conditions: 0,
    conditionsCovered: 0,
    mcdcDecisions: 0,
  });
  for (const k of Object.keys(a)) a[k] += s[k];
}
const row = (name, s) =>
  `${name.padEnd(18)} ${String(s.decisions).padStart(6)}  ${String(pct(s.decisionsCovered, s.decisions)).padStart(5)}%  ` +
  `${String(s.conditions).padStart(6)}  ${String(pct(s.conditionsCovered, s.conditions)).padStart(5)}%  ` +
  `${String(pct(s.mcdcDecisions, s.decisions)).padStart(5)}%`;
console.log(
  `${'area'.padEnd(18)} ${'decis.'.padStart(6)}  ${'both'.padStart(6)}  ${'conds'.padStart(6)}  ${'MC/DC'.padStart(6)}  ${'full'.padStart(6)}`,
);
for (const [a, s] of Object.entries(areas).sort()) console.log(row(a, s));
console.log(row('TOTAL', total));
console.log(
  '(both: decisions seen true and false; MC/DC: conditions shown to decide the outcome on their own; full: decisions with every condition shown)',
);
if (!records.length)
  console.log(
    `No records in ${recordsDir}: run the instrumented tests first (npm run ${rMode ? 'test:mcdc:r' : 'test:mcdc'}).`,
  );

if (gapsFor) {
  for (const [f, s] of Object.entries(perFile)) {
    if (!f.includes(gapsFor)) continue;
    for (const g of s.gaps) {
      const why = g.evaluated
        ? `outcomes ${g.outcomes || 'none'}; not shown: ${g.missing.join(' | ')}`
        : 'never evaluated';
      console.log(`${f}:${g.line}:${g.column}  ${g.source}\n    ${why}`);
    }
  }
}

mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/mcdc.json`, JSON.stringify({ total, areas, files: perFile }, null, 1));

if (min !== undefined && pct(total.conditionsCovered, total.conditions) < min) {
  console.error(
    `MC/DC ${pct(total.conditionsCovered, total.conditions)}% is below the minimum ${min}%.`,
  );
  process.exit(1);
}
