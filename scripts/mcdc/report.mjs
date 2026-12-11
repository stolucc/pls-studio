// The MC/DC report (npm run test:mcdc runs the instrumented tests, then this): every decision in scope
// (scripts/mcdc/scope.mjs), run or not, with the evaluations the tests recorded (MCDC_DIR, default
// reports/mcdc/records). Prints coverage per area and in total, writes reports/mcdc/mcdc.json (every decision that
// falls short, with the conditions whose independent effect no test showed), and with --min <percent> exits 1 when
// the share of conditions shown independent is below it.
//
//   node scripts/mcdc/report.mjs [--records <dir>] [--min <percent>] [--gaps <file substring>]

import { globSync, mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { collectDecisions, inScope } from './plugin.mjs';
import { mergeRecords, pct, summarise } from './analyse.mjs';
import { MCDC_EXCLUDE, MCDC_INCLUDE } from './scope.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? undefined : process.argv[i + 1];
};
const recordsDir = arg('--records') ?? process.env.MCDC_DIR ?? 'reports/mcdc/records';
const min = arg('--min') === undefined ? undefined : Number(arg('--min'));
const gapsFor = arg('--gaps');

const files = [...new Set(MCDC_INCLUDE.flatMap((g) => globSync(g)))]
  .filter((f) => inScope(f, MCDC_INCLUDE, MCDC_EXCLUDE))
  .sort();
const decisions = Object.fromEntries(
  files.map((f) => [f, collectDecisions(readFileSync(f, 'utf8'), f)]),
);
const records = existsSync(recordsDir)
  ? readdirSync(recordsDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(readFileSync(join(recordsDir, f), 'utf8')))
  : [];
const { evaluations } = mergeRecords(records);
const { files: perFile, total } = summarise(decisions, evaluations);

const area = (f) => f.split('/').slice(0, 2).join('/');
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
  console.log(`No records in ${recordsDir}: run the instrumented tests first (npm run test:mcdc).`);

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

mkdirSync('reports/mcdc', { recursive: true });
writeFileSync('reports/mcdc/mcdc.json', JSON.stringify({ total, areas, files: perFile }, null, 1));

if (min !== undefined && pct(total.conditionsCovered, total.conditions) < min) {
  console.error(
    `MC/DC ${pct(total.conditionsCovered, total.conditions)}% is below the minimum ${min}%.`,
  );
  process.exit(1);
}
