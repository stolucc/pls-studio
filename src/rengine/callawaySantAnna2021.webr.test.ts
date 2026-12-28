// Callaway, B., & Sant'Anna, P. H. C. (2021), "Difference-in-differences with multiple time periods", Journal of
// Econometrics 225(2), 200–230: the DiD card (R ps_did, staggered adoption) on the paper's county panel (the
// authors' replication repository, MIT: public/examples/did/min_wage_cs.csv) against Table 3(a), the
// unconditional parallel-trends results with never-treated counties as controls: the simple ATT; by group
// (first treated 2004, 2006, 2007) and its overall; the event study (0–3 years since treatment) and its overall;
// by calendar year (2004–2007) and its overall; the event study balanced on two years of exposure (e ≤ 1) and its
// overall; and the two-way fixed effects coefficient on one post-treatment dummy, −0.037 (0.006).
// Point estimates are printed to 3 decimals (tolerance 6e-4). The bootstrap standard errors are not compared
// (did's multiplier bootstrap draws differ from the paper's run); the TWFE standard error is analytic.
// Table 3(b), conditional on the covariates with region, is not reproduced: did 2.5 / DRDID 1.4 refuse the
// propensity score for the 2004 group (all in one region: "the propensity score design matrix is singular"),
// where did 2.1.2 / DRDID 1.0.7 give the printed values; see the ledger note.
// The supplementary appendix's not-yet-treated (Table SB.2(a)) and anticipation (Table SB.3(a)) results are checked
// below. The options the paper does not print (estimator, base period) are checked against did called directly on a
// subset of the counties.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import { didR, didScriptR, type DidInput } from './did';
import { withR } from './runtime';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const PAPER = {
  label:
    'Callaway, B., & Sant’Anna, P. H. C. (2021). Difference-in-differences with multiple time periods. Journal of Econometrics 225(2), 200–230, Table 3(a)',
  url: 'https://doi.org/10.1016/j.jeconom.2020.12.001',
};

const CSV = join(__dirname, '..', '..', 'public', 'examples', 'did', 'min_wage_cs.csv');
const TEXT = readFileSync(CSV, 'utf8');

function minWage(keep?: (row: number[]) => boolean): { data: Dataset; csv: string } {
  const lines = TEXT.trim().split('\n');
  const names = lines[0].split(',').map((n) => n.replace(/"/g, ''));
  let rows = lines.slice(1).map((l) => l.split(',').map(Number));
  if (keep) rows = rows.filter(keep);
  return {
    data: { names, cols: names.map((_, j) => Float64Array.from(rows, (r) => r[j])) },
    csv: [names.join(','), ...rows.map((r) => r.join(','))].join('\n'),
  };
}

const base: DidInput = {
  design: 'staggered',
  outcome: 'lemp',
  unit: 'countyreal',
  time: 'year',
  treated: 'first.treat',
  post: '',
  firstPeriod: null,
  covariates: [],
  control: 'nevertreated',
  eventStudy: true,
  estMethod: 'dr',
  basePeriod: 'varying',
  byGroup: true,
  byCalendar: true,
  balanceE: 1,
  twfeCompare: true,
  seed: 1,
  confidence: 0.95,
};

const TOL = 6e-4;

describe('Callaway & Sant’Anna (2021), Table 3(a): minimum wages and teen employment', () => {
  it('reproduces every aggregation and the two-way fixed effects coefficient', async () => {
    cite(PAPER);
    const r = await didR(minWage().data, base);
    expect(r.units).toBe(2284);
    expect(r.treatedUnits).toBe(907);
    near('TWFE post dummy', r.twfe!.est, -0.037, TOL);
    near('TWFE standard error', r.twfe!.se, 0.006, TOL);
    near('simple ATT', r.att.est, -0.052, TOL);
    const groups = [2004, 2006, 2007];
    [-0.091, -0.047, -0.028].forEach((v, i) => {
      const g = r.byGroup!.rows.find((x) => x.group === groups[i])!;
      near(`group ${groups[i]}`, g.est, v, TOL);
    });
    near('by group: overall', r.byGroup!.overall.est, -0.039, TOL);
    [-0.027, -0.071, -0.125, -0.136].forEach((v, e) => {
      near(`event study e = ${e}`, r.event.find((x) => x.rel === e)!.est, v, TOL);
    });
    near('event study: overall', r.eventOverall!.est, -0.09, TOL);
    [-0.034, -0.071, -0.055, -0.05].forEach((v, i) => {
      near(
        `calendar ${2004 + i}`,
        r.byCalendar!.rows.find((x) => x.time === 2004 + i)!.est,
        v,
        TOL,
      );
    });
    near('by calendar: overall', r.byCalendar!.overall.est, -0.052, TOL);
    [-0.027, -0.071].forEach((v, e) => {
      near(`balanced e = ${e}`, r.balanced!.rows.find((x) => x.rel === e)!.est, v, TOL);
    });
    near('balanced: overall', r.balanced!.overall.est, -0.049, TOL);
    expect(r.balanced!.length).toBe(1);
  }, 1_200_000);

  it('the exported script runs the same aggregations', async () => {
    const script = await didScriptR(minWage().data, base);
    expect(script).toContain('est_method = "dr", base_period = "varying"');
    expect(script).toContain('aggte(out, type = "group")');
    expect(script).toContain('aggte(out, type = "calendar")');
    expect(script).toContain('aggte(out, type = "dynamic", balance_e = 1)');
    expect(script).toContain('feols(lemp ~ treated_post | countyreal + year');
  }, 600_000);
});

// The supplementary appendix (Appendix SB), the unconditional panels (a): Table SB.2 with the not-yet-treated as
// controls, Table SB.3 with one year of anticipation (never-treated controls). Every row is reproduced but the
// calendar-time one. There the 2007 effect under not-yet-treated controls must equal Table 3(a)'s (−0.050): in the
// last period no unit is still untreated but the never treated, so the two control groups are the same units; the
// card gives −0.050 and the appendix prints −0.078. Its 2006 value and overall (−0.065 for both) differ too, as
// does SB.3's calendar row (2006 −0.056, 2007 −0.079, overall −0.050; the card −0.037, −0.069, −0.043): not compared.
const SUPPLEMENT = {
  label:
    'Callaway & Sant’Anna (2021), Journal of Econometrics 225(2), supplementary appendix, Tables SB.2(a) and SB.3(a)',
  url: 'https://dx.doi.org/10.1016/j.jeconom.2020.12.001',
};
type Printed = {
  simple: number;
  groups: number[];
  groupOverall: number;
  event: number[];
  eventOverall: number;
  balanced: number[];
  balancedOverall: number;
};
function againstTable(r: Awaited<ReturnType<typeof didR>>, t: Printed) {
  near('simple ATT', r.att.est, t.simple, TOL);
  [2004, 2006, 2007].forEach((g, i) =>
    near(`group ${g}`, r.byGroup!.rows.find((x) => x.group === g)!.est, t.groups[i], TOL),
  );
  near('by group: overall', r.byGroup!.overall.est, t.groupOverall, TOL);
  t.event.forEach((v, e) =>
    near(`event study e = ${e}`, r.event.find((x) => x.rel === e)!.est, v, TOL),
  );
  near('event study: overall', r.eventOverall!.est, t.eventOverall, TOL);
  t.balanced.forEach((v, e) =>
    near(`balanced e = ${e}`, r.balanced!.rows.find((x) => x.rel === e)!.est, v, TOL),
  );
  near('balanced: overall', r.balanced!.overall.est, t.balancedOverall, TOL);
}

describe('Callaway & Sant’Anna (2021), supplementary appendix: other control group, anticipation', () => {
  it('Table SB.2(a): the not-yet-treated as controls', async () => {
    cite(SUPPLEMENT);
    const r = await didR(minWage().data, { ...base, control: 'notyettreated' });
    expect(r.control).toBe('notyettreated');
    near('TWFE post dummy', r.twfe!.est, -0.037, TOL);
    againstTable(r, {
      simple: -0.05,
      groups: [-0.093, -0.042, -0.028],
      groupOverall: -0.038,
      event: [-0.025, -0.073, -0.118, -0.136],
      eventOverall: -0.088,
      balanced: [-0.02, -0.073],
      balancedOverall: -0.047,
    });
    // (the last period's calendar effect: the same control units as in Table 3(a))
    const never = await didR(minWage().data, base);
    const at2007 = (x: typeof r) => x.byCalendar!.rows.find((c) => c.time === 2007)!.est;
    expect(at2007(r)).toBeCloseTo(at2007(never), 10);
    near('calendar 2007 (as Table 3(a))', at2007(r), -0.05, TOL);
  }, 1_200_000);

  it('Table SB.3(a): one year of anticipation', async () => {
    cite(SUPPLEMENT);
    const r = await didR(minWage().data, { ...base, anticipation: 1 });
    expect(r.anticipation).toBe(1);
    againstTable(r, {
      simple: -0.057,
      groups: [-0.072, -0.03, -0.067],
      groupOverall: -0.058,
      event: [-0.046, -0.053, -0.106, -0.117],
      eventOverall: -0.08,
      balanced: [-0.009, -0.053],
      balancedOverall: -0.031,
    });
    // (the base period moved: the 2007 group's 2006 cell is now an anticipation-window effect, not a pre-trend)
    const script = await didScriptR(minWage().data, { ...base, anticipation: 1 });
    expect(script).toContain('base_period = "varying", anticipation = 1');
  }, 1_200_000);
});

describe('the estimator, base period and control group reach did: equal to it called directly', () => {
  it('equals att_gt and aggte on the same data, option by option', async () => {
    // (a subset of the counties keeps the direct call's data small)
    const { data, csv } = minWage((row) => row[0] % 3 === 0);
    const covariates = ['pop', 'medinc', 'white', 'hs', 'pov'];
    const cases: Pick<DidInput, 'estMethod' | 'basePeriod' | 'control'>[] = [
      { estMethod: 'dr', basePeriod: 'varying', control: 'nevertreated' },
      { estMethod: 'ipw', basePeriod: 'varying', control: 'nevertreated' },
      { estMethod: 'reg', basePeriod: 'universal', control: 'notyettreated' },
    ];
    const seen = new Set<string>();
    for (const k of cases) {
      const r = await didR(data, { ...base, ...k, covariates });
      const ref = JSON.parse(
        await withR(['jsonlite', 'did'], {}, async (webR) =>
          webR.evalRString(`
            suppressPackageStartupMessages(library(did))
            d <- read.csv(text = ${JSON.stringify(csv)})
            set.seed(1)
            o <- att_gt("lemp", "year", "countyreal", "first.treat", xformla = ~ pop + medinc + white + hs + pov,
              data = d, control_group = "${k.control}", est_method = "${k.estMethod}", base_period = "${k.basePeriod}")
            g <- aggte(o, "group"); cc <- aggte(o, "calendar"); b <- aggte(o, "dynamic", balance_e = 1)
            as.character(jsonlite::toJSON(list(att = unname(o$att), simple = aggte(o, "simple")$overall.att,
              group = unname(g$att.egt), calendar = unname(cc$att.egt), balanced = b$overall.att), digits = NA))`),
        ),
      ) as {
        att: number[];
        simple: number[];
        group: number[];
        calendar: number[];
        balanced: number[];
      };
      const tag = `${k.estMethod}, ${k.basePeriod}, ${k.control}`;
      ref.att.forEach((v, i) => near(`${tag}: ATT(g, t) ${i + 1}`, r.groupTime![i].est, v, 1e-10));
      near(`${tag}: simple`, r.att.est, ref.simple[0], 1e-10);
      ref.group.forEach((v, i) => near(`${tag}: group ${i + 1}`, r.byGroup!.rows[i].est, v, 1e-10));
      ref.calendar.forEach((v, i) =>
        near(`${tag}: calendar ${i + 1}`, r.byCalendar!.rows[i].est, v, 1e-10),
      );
      near(`${tag}: balanced overall`, r.balanced!.overall.est, ref.balanced[0], 1e-10);
      seen.add(r.att.est.toFixed(8));
    }
    // (each option moves the effect: the cases are not the same run)
    expect(seen.size).toBe(cases.length);
  }, 1_800_000);
});
