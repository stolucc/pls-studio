// The reshapes some examples apply after loading their data (source.ts, Reshape): the data as the example's source
// analyses them, computed from the downloaded file rather than shipped.

import type { Dataset } from '../../engine/types';
import type { Reshape } from './source';

const column = (d: Dataset, name: string) => {
  const i = d.names.indexOf(name);
  if (i < 0) throw new Error(`The data have no column ${name}.`);
  return d.cols[i];
};

/**
 * The reshaped data. Long forms: id and period (or repetition) first, then the long columns, then the others in their
 * order. Centring: the data with the centred copies added at the end. Dropped rows: the other rows, in their order.
 */
export function reshape(d: Dataset, r: Reshape): Dataset {
  const n = d.cols[0]?.length ?? 0;
  if (r.kind === 'steps') return r.steps.reduce(reshape, d);
  if (r.kind === 'fillMissing') {
    const i = d.names.indexOf(r.column);
    const c = column(d, r.column);
    const missing = c.reduce((k, v) => k + (Number.isNaN(v) ? 1 : 0), 0);
    if (missing !== r.count)
      throw new Error(`The data have ${missing} missing values in ${r.column}, not ${r.count}.`);
    const filled = Float64Array.from(c, (v) => (Number.isNaN(v) ? r.value : v));
    return { ...d, cols: d.cols.map((col, j) => (j === i ? filled : col)) };
  }
  if (r.kind === 'centre') {
    // (each new column after the others; the mean over the rows with a value, a missing value kept missing)
    const added = r.columns.map((k) => {
      const c = column(d, k);
      let sum = 0;
      let count = 0;
      for (const v of c)
        if (!Number.isNaN(v)) {
          sum += v;
          count++;
        }
      const mean = sum / count;
      return Float64Array.from(c, (v) => v - mean);
    });
    const names = r.columns.map((k) => `${k}${r.suffix}`);
    if (names.some((k) => d.names.includes(k)))
      throw new Error(`The data already have a column ${names.find((k) => d.names.includes(k))}.`);
    return { ...d, names: [...d.names, ...names], cols: [...d.cols, ...added] };
  }
  if (r.kind === 'log10') {
    // (a missing value stays missing; a value whose log is undefined is an error, not a silent missing value)
    const added = r.columns.map(({ from, add }) =>
      Float64Array.from(column(d, from), (v) => {
        if (Number.isNaN(v)) return NaN;
        if (v + add <= 0) throw new Error(`log10(${from} + ${add}) is undefined for ${v}.`);
        return Math.log10(v + add);
      }),
    );
    const names = r.columns.map((c) => c.to);
    const taken = names.find((k) => d.names.includes(k));
    if (taken) throw new Error(`The data already have a column ${taken}.`);
    return { ...d, names: [...d.names, ...names], cols: [...d.cols, ...added] };
  }
  if (r.kind === 'dropRows') {
    const c = column(d, r.column);
    const drop = new Set(r.values);
    const keep: number[] = [];
    for (let i = 0; i < n; i++) if (!drop.has(c[i])) keep.push(i);
    if (r.count !== undefined && keep.length !== n - r.count)
      throw new Error(
        `The data do not have exactly ${r.count} rows with ${r.column} ${r.values.join(', ')}.`,
      );
    if (r.count === undefined && keep.length !== n - r.values.length)
      throw new Error(
        `The data do not have exactly one row for each of ${r.column} ${r.values.join(', ')}.`,
      );
    return { ...d, cols: d.cols.map((col) => Float64Array.from(keep, (i) => col[i])) };
  }
  if (r.kind === 'personPeriod') {
    const events = r.events.map((e) => column(d, e));
    const others = d.names.filter((k) => !r.events.includes(k));
    const rows: { i: number; p: number; v: number }[] = [];
    for (let i = 0; i < n; i++) {
      for (let p = 0; p < events.length; p++) {
        const v = events[p][i];
        if (Number.isNaN(v)) break;
        rows.push({ i, p, v });
        if (v === 1) break;
      }
    }
    const cols = [
      Float64Array.from(rows, (x) => x.i + 1),
      Float64Array.from(rows, (x) => x.p + 1),
      Float64Array.from(rows, (x) => x.v),
      ...others.map((k) => {
        const c = column(d, k);
        return Float64Array.from(rows, (x) => c[x.i]);
      }),
    ];
    return { ...d, names: [r.id, r.period, r.event, ...others], cols };
  }
  const t = r.wide[0]?.length ?? 0;
  if (r.wide.length !== r.long.length || r.wide.some((w) => w.length !== t))
    throw new Error('Each long column needs a set of wide columns, all of the same length.');
  const wide = r.wide.map((w) => w.map((k) => column(d, k)));
  const used = new Set(r.wide.flat());
  const others = d.names.filter((k) => !used.has(k));
  const at = (c: Float64Array) =>
    Float64Array.from({ length: n * t }, (_, j) => c[Math.floor(j / t)]);
  const cols = [
    Float64Array.from({ length: n * t }, (_, j) => Math.floor(j / t) + 1),
    Float64Array.from({ length: n * t }, (_, j) => j % t),
    ...wide.map((w) => Float64Array.from({ length: n * t }, (_, j) => w[j % t][Math.floor(j / t)])),
    ...others.map((k) => at(column(d, k))),
  ];
  return { ...d, names: [r.id, r.repetition, ...r.long, ...others], cols };
}
