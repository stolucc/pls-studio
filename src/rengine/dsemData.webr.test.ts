// The DSEM card's data (ps_dsem_data, dsem.R) when TINTERVAL skips occasions: the rows it inserts copied the series'
// first row and blanked only the outcomes, so a within-level covariate carried that row's value into every skipped
// time. The covariate is unobserved there: without lags the inserted rows are dropped with it, with lags (which need
// the rows) the card refuses, saying why. Stan is not run: only the data the program would get.

import { afterAll, beforeAll, expect, it } from 'vitest';
import { parseDsem } from '../analyses/dsemSyntax';
import commonR from './R/common.R?raw';
import dsemR from './R/dsem.R?raw';
import longitudinalR from './R/longitudinal.R?raw';
import { dsemRequest } from './dsem';
import { callJson, withR } from './runtime';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

// Two persons, times 1 2 4 and 1 3 4: one skipped occasion each.
const data = {
  names: ['id', 't', 'y', 'x'],
  cols: [
    Float64Array.from([1, 1, 1, 2, 2, 2]),
    Float64Array.from([1, 2, 4, 1, 3, 4]),
    Float64Array.from([0.5, 1.2, 0.3, -0.4, 0.9, 1.1]),
    Float64Array.from([10, 20, 40, 11, 31, 41]),
  ],
};
const syntax = (lagged: boolean) =>
  `WITHIN = x;\nCLUSTER = id;\n${lagged ? 'LAGGED = y(1);\n' : ''}TINTERVAL = t (1);\nTYPE = TWOLEVEL;\n` +
  `MODEL:\n%WITHIN%\ny ON ${lagged ? 'y&1 ' : ''}x;\n%BETWEEN%\ny;`;

// (without lags the rows form one series, so the second person's times follow the first's: 5 7 8, skipping 3 and 6)
const oneSeries = {
  ...data,
  cols: data.cols.map((c, j) => (j === 1 ? Float64Array.from([1, 2, 4, 5, 7, 8]) : c)),
};

async function prepared(lagged: boolean) {
  const d = lagged ? data : oneSeries;
  const { spec } = parseDsem(syntax(lagged), d);
  const req = dsemRequest(d, spec, { chains: 1, warmup: 100, draws: 100 }, 1, 0.95);
  return (await withR(
    ['jsonlite'],
    { common: commonR, longitudinal: longitudinalR, dsem: dsemR },
    (webR) =>
      callJson(
        webR,
        `r <- ps_parse(req); s <- ps_dsem_spec(r)
out <- tryCatch({ d <- ps_dsem_data(r, s); k <- which(vapply(s$nodes, function(n) n$kind == "x", TRUE))
  list(N = d$N, x = d$data[[sprintf("x%d", k)]]) }, error = function(e) list(error = conditionMessage(e)))
ps_json(out)`,
        req,
      ),
  )) as { N?: number; x?: number[]; error?: string };
}

it('drops the skipped occasions with the covariate when the model has no lags: x keeps only observed values', async () => {
  const r = await prepared(false);
  expect(r.error).toBeUndefined();
  expect(r.N).toBe(6);
  expect(r.x).toEqual([10, 20, 40, 11, 31, 41]);
}, 300_000);

it('refuses a lagged model whose covariate is unobserved at the inserted occasions, saying why', async () => {
  const r = await prepared(true);
  expect(r.error).toMatch(/covariate x is not observed at the occasions the time interval inserts/);
}, 300_000);
