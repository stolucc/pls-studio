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
// The options the paper does not print (estimator, base period, not-yet-treated controls) are checked against
// did called directly on a subset of the counties.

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
