// Card & Krueger (1994), American Economic Review 84(4), 772–793, Table 3: full-time-equivalent employment in fast-food
// restaurants in New Jersey and Pennsylvania before and after New Jersey's minimum-wage rise of April 1992. Row 4, the
// balanced sample of stores (employment observed in both waves, N = 384): the change in mean FTE employment was −2.28
// in Pennsylvania and 0.47 in New Jersey, a difference in differences of 2.75 (standard error 1.34). The two-way fixed
// effects regression of FTE on the treated-after dummy with store and wave effects gives the same 2.75, and its
// standard error clustered by store the same 1.34.
// The data are David Card's public file (davidcard.berkeley.edu/data_sets/njmin.zip, public.dat; no licence, so not
// kept in this repository): put public.dat at .cache/cardkrueger/public.dat to run the check. FTE = full-time
// employees + managers + half the part-time employees (the authors' check.sas); the six stores closed for good count
// as 0 in wave 2, the four closed temporarily as missing. Sheet number 407 is used by two stores, so each row gets its
// own store id (with the sheet as the unit, the two stores share one effect and the estimate is 2.76).
// Run with WEBR_TESTS=1 (add PS_NATIVE_R=1 for desktop R).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { DATA_CACHE } from '../examples/testData';
import { cite, near } from '../validation/record';
import { didR, type DidInput } from './did';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const FILE = join(DATA_CACHE, 'cardkrueger', 'public.dat');

// public.dat's columns (the codebook): 46 whitespace-separated fields, "." for missing.
const COLUMNS = [
  'sheet',
  'chain',
  'co_owned',
  'state',
  'southj',
  'centralj',
  'northj',
  'pa1',
  'pa2',
  'shore',
  'ncalls',
  'empft',
  'emppt',
  'nmgrs',
  'wage_st',
  'inctime',
  'firstinc',
  'bonus',
  'pctaff',
  'meals',
  'open',
  'hrsopen',
  'psoda',
  'pfry',
  'pentree',
  'nregs',
  'nregs11',
  'type2',
  'status2',
  'date2',
  'ncalls2',
  'empft2',
  'emppt2',
  'nmgrs2',
  'wage_st2',
  'inctime2',
  'firstin2',
  'special2',
  'meals2',
  'open2r',
  'hrsopen2',
  'psoda2',
  'pfry2',
  'pentree2',
  'nregs2',
  'nregs112',
];

/** The balanced panel of Table 3's row 4: two rows per store with FTE employment in both waves. */
function balancedPanel(): Dataset {
  const rows = readFileSync(FILE, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
    .map((l) => {
      const f = l.trim().split(/\s+/);
      expect(f).toHaveLength(COLUMNS.length);
      return Object.fromEntries(COLUMNS.map((c, j) => [c, f[j] === '.' ? NaN : Number(f[j])]));
    });
  expect(rows).toHaveLength(410);
  const fte = (r: Record<string, number>, w: '' | '2') =>
    r[`empft${w}`] + r[`nmgrs${w}`] + 0.5 * r[`emppt${w}`];
  const store: number[] = [];
  const wave: number[] = [];
  const nj: number[] = [];
  const post: number[] = [];
  const y: number[] = [];
  let id = 0;
  for (const r of rows) {
    const before = fte(r, '');
    const after = fte(r, '2');
    if (Number.isNaN(before) || Number.isNaN(after)) continue;
    id += 1;
    for (const [w, v] of [
      [1, before],
      [2, after],
    ] as const) {
      store.push(id);
      wave.push(w);
      nj.push(r.state);
      post.push(w === 2 ? 1 : 0);
      y.push(v);
    }
  }
  const cols = { store, wave, nj, post, fte: y };
  return { names: Object.keys(cols), cols: Object.values(cols).map((c) => Float64Array.from(c)) };
}

const input: DidInput = {
  design: 'twfe',
  outcome: 'fte',
  unit: 'store',
  time: 'wave',
  treated: 'nj',
  post: 'post',
  firstPeriod: null,
  covariates: [],
  control: 'nevertreated',
  eventStudy: false,
  seed: 1,
  confidence: 0.95,
};

it.skipIf(!existsSync(FILE))(
  'Card & Krueger (1994), Table 3 row 4: the balanced-sample difference in differences 2.75 (1.34) by two-way fixed effects',
  async () => {
    cite({
      label:
        'Card, D., & Krueger, A. B. (1994). Minimum wages and employment: A case study of the fast-food industry in New Jersey and Pennsylvania. American Economic Review, 84(4), 772–793, Table 3 row 4',
      url: 'https://www.jstor.org/stable/2118030',
    });
    const d = balancedPanel();
    const r = await didR(d, input);
    expect(r.units).toBe(384);
    expect(r.periods).toBe(2);
    expect(r.treatedUnits).toBe(309);
    near('Table 3 row 4, NJ − PA change', r.att.est, 2.75, 5e-3);
    near('Table 3 row 4, its standard error', r.att.se, 1.34, 5e-3);
  },
  600_000,
);
