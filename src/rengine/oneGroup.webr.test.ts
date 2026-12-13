// A grouping column with one group left in the data (a filter, a small sample, a subset): every bridge function
// that compares groups must refuse in words. Before, lavaan, cSEM, survival and split() stopped with their own
// messages ("wrong number of arguments in modifier", "NAs are not allowed in subscripted assignments", "There is
// only 1 group", "group length is 0 but data length > 0"), or invariance blamed convergence. Replays each recorded
// request (scripts/security/corpus.jsonl) of these functions with the data cut to the rows of its first group.
// Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { rCall, type RPackage } from './bridge';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const PACKAGE: Record<string, RPackage> = {
  ps_cb: 'lavaan',
  ps_cb_data_summary: 'lavaan',
  ps_cb_scores: 'lavaan',
  ps_dmacs: 'lavaan',
  ps_growth: 'lavaan',
  ps_invariance: 'lavaan',
  ps_guided_invariance: 'lavaan',
  ps_alignment: 'sirt',
  ps_pls_groups: 'cSEM',
  ps_km: 'survival',
};

type Req = Record<string, any> & { data: { names: string[]; cols: (number | null)[][] } };

/** The request's grouping column: a CB model's multigroup column, or the request's own `group`. */
const groupColumn = (r: Req): string | undefined =>
  r.model?.multigroup?.column ?? (typeof r.group === 'string' ? r.group : undefined);

/** The request with only the rows of its grouping column's first group. */
function oneGroup(r: Req, column: string): Req {
  const g = r.data.cols[r.data.names.indexOf(column)];
  const first = g.find((v) => v !== null);
  const keep = g.flatMap((v, i) => (v === first ? [i] : []));
  return { ...r, data: { ...r.data, cols: r.data.cols.map((c) => keep.map((i) => c[i])) } };
}

const cases = readFileSync(
  join(__dirname, '..', '..', 'scripts', 'security', 'corpus.jsonl'),
  'utf8',
)
  .trim()
  .split('\n')
  .flatMap((line) => {
    const { call, req } = JSON.parse(line) as { call: string; req: string };
    const fn = /^(\w+)\(/.exec(call)?.[1] ?? '';
    if (!(fn in PACKAGE)) return [];
    let r: Req;
    try {
      r = JSON.parse(req) as Req;
    } catch {
      return [];
    }
    const column = groupColumn(r);
    if (!column || !r.data?.names?.includes(column)) return [];
    return [{ fn, req: oneGroup(r, column) }];
  });

it('the corpus has a grouped request of every function listed', () => {
  expect([...new Set(cases.map((c) => c.fn))].sort()).toEqual(Object.keys(PACKAGE).sort());
});

it('every function that compares groups refuses data with one group, in words', async () => {
  for (const { fn, req } of cases) {
    await expect(rCall(fn, req, PACKAGE[fn]), fn).rejects.toThrow(/has one group/);
  }
}, 1_800_000);
