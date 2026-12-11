// The recorder behind the MC/DC instrumentation (scripts/mcdc/plugin.mjs), loaded as a vitest setup file by
// vitest.mcdc.config.ts. It defines the global functions the instrumented code calls and, when the test process
// finishes a test file, writes what it saw to MCDC_DIR as one JSON file per process: for each decision ("file:id"), the distinct
// evaluations, each a string of its conditions ('1' true, '0' false, '-' not evaluated) and its outcome after a colon.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll } from 'vitest';

const decisions = new Map();
const evaluations = new Map();

globalThis.__mcdcReg = (file, table) => {
  if (!decisions.has(file)) decisions.set(file, table);
};

globalThis.__mcdcB = (file, id, n) => ({ key: `${file}:${id}`, n, values: [] });

globalThis.__mcdcC = (record, k, value) => {
  record.values[k] = value ? '1' : '0';
  return value;
};

globalThis.__mcdcE = (record, value) => {
  let vector = '';
  for (let k = 0; k < record.n; k++) vector += record.values[k] ?? '-';
  let seen = evaluations.get(record.key);
  if (!seen) {
    seen = new Set();
    evaluations.set(record.key, seen);
  }
  seen.add(`${vector}:${value ? '1' : '0'}`);
  return value;
};

// (written after every test file, the whole process's records each time: vitest may stop a worker without a normal
// exit, so an exit handler would lose them)
const dir = process.env.MCDC_DIR;
const name = `${process.pid}-${Math.random().toString(36).slice(2)}.json`;
function flush() {
  mkdirSync(dir, { recursive: true });
  const out = {
    decisions: Object.fromEntries(decisions),
    evaluations: Object.fromEntries([...evaluations].map(([k, v]) => [k, [...v]])),
  };
  writeFileSync(join(dir, name), JSON.stringify(out));
}
if (dir) afterAll(flush);
