// Two whitespace-separated tables with a header line, a person-level one and a cluster-level one (source.ts,
// pinnedZip), as one CSV: each person's row followed by their cluster's values, merged by a key column.
//
// Pure, with no imports: the browser converts downloads with it, and scripts/validation/fetch_example_data.mjs (run
// by Node directly) fills the test cache with it.

/** A table's header and rows (fields split on whitespace). */
function table(text: string, what: string): { names: string[]; rows: string[][] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (!lines.length) throw new Error(`${what} is empty.`);
  const names = lines[0].trim().split(/\s+/);
  const rows = lines.slice(1).map((l, i) => {
    const f = l.trim().split(/\s+/);
    if (f.length !== names.length)
      throw new Error(
        `${what}, line ${i + 2}: ${f.length} values where the header names ${names.length}.`,
      );
    return f;
  });
  return { names, rows };
}

/** A CSV field: quoted when it holds a comma, a quote or a line break. */
const field = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/**
 * The merged CSV: the person-level columns, then the cluster-level ones but the key. Every person's key must be in the
 * cluster table, and no cluster twice; persons whose key is in `drop` are left out.
 */
export function mergeTablesCsv(
  level1: string,
  level2: string,
  by: string,
  drop: string[] = [],
  names: [string, string] = ['The person-level table', 'The cluster-level table'],
): { csv: string; rows: number } {
  const t1 = table(level1, names[0]);
  const t2 = table(level2, names[1]);
  const k1 = t1.names.indexOf(by);
  const k2 = t2.names.indexOf(by);
  if (k1 < 0 || k2 < 0) throw new Error(`Both tables need the column ${by}.`);
  const extra = t2.names.filter((_, j) => j !== k2);
  const clash = extra.filter((n) => t1.names.includes(n));
  if (clash.length) throw new Error(`Both tables have the column ${clash.join(', ')}.`);
  const clusters = new Map<string, string[]>();
  for (const r of t2.rows) {
    if (clusters.has(r[k2])) throw new Error(`${names[1]} has ${by} ${r[k2]} twice.`);
    clusters.set(
      r[k2],
      r.filter((_, j) => j !== k2),
    );
  }
  const skip = new Set(drop);
  const out = [[...t1.names, ...extra].map(field).join(',')];
  for (const r of t1.rows) {
    if (skip.has(r[k1])) continue;
    const c = clusters.get(r[k1]);
    if (!c) throw new Error(`${names[1]} has no row for ${by} ${r[k1]}.`);
    out.push([...r, ...c].map(field).join(','));
  }
  return { csv: `${out.join('\n')}\n`, rows: out.length - 1 };
}
