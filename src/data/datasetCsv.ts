// The dataset as CSV, for the replication package and the project files (io.ts): a module of its own, so that io.ts
// need not import the replication package, which imports the analysis stores (an import cycle).

import type { Dataset } from '../engine/types';

/** The dataset as CSV: numbers as they are, categories by their labels, missing values empty. */
export function datasetCsv(data: Dataset): string {
  const quote = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  if (data.moments && data.cols.length === 0) {
    // A covariance matrix: one labelled row per variable; several groups: a first column with the group, N as a row.
    const g = data.moments.groups;
    if (g)
      return (
        [
          ['group', 'N', '', ...data.names].map(quote).join(','),
          ...g.flatMap((k) => [
            ...(k.means
              ? [[quote(k.label), String(k.n), 'mean', ...k.means.map(String)].join(',')]
              : []),
            ...data.names.map((n, i) =>
              [quote(k.label), String(k.n), quote(n), ...k.S[i].map(String)].join(','),
            ),
          ]),
        ].join('\n') + '\n'
      );
    const m = data.moments.means;
    return (
      [
        ['', ...data.names].map(quote).join(','),
        ...(m ? [['mean', ...m.map(String)].join(',')] : []),
        ...data.names.map((n, i) => [quote(n), ...data.moments!.S[i].map(String)].join(',')),
      ].join('\n') + '\n'
    );
  }
  const n = data.cols[0]?.length ?? 0;
  const cell = (k: number, r: number) => {
    const v = data.cols[k][r];
    if (Number.isNaN(v)) return '';
    const labels = data.categories?.[data.names[k]];
    return labels ? quote(labels[v - 1] ?? String(v)) : String(v);
  };
  const rows = Array.from({ length: n }, (_, r) => data.names.map((_, k) => cell(k, r)).join(','));
  return [data.names.map(quote).join(','), ...rows].join('\n') + '\n';
}
