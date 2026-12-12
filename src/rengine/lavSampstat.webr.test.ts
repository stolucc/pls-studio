// lavaan's sample statistics under conditional.x (lavaan's default for ordinal indicators with exogenous
// covariates): lavaan keeps no cov, only the statistics given the covariates (res.cov, res.th) and the covariates'
// own cov.x. The bridge read s$cov, which matched cov.x by partial name: the polychoric correlations shown, the
// sparse-cell check and the correlation residuals used the covariates' covariance. ps_lav_sampstat (lavaan.R) uses
// the statistics given the covariates.

import { afterAll, beforeAll, expect, it } from 'vitest';
import commonR from './R/common.R?raw';
import lavaanR from './R/lavaan.R?raw';
import { callJson, withR } from './runtime';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

it('uses the statistics given the covariates under conditional.x, never cov.x', async () => {
  const r = (await withR(['jsonlite', 'lavaan'], { common: commonR, lavaan: lavaanR }, (webR) =>
    callJson(
      webR,
      `d <- lavaan::PoliticalDemocracy
for (v in c("y1", "y2", "y3")) d[[v]] <- cut(d[[v]], 3, labels = FALSE)
fo <- lavaan::sem("dem60 =~ y1 + y2 + y3\\n dem60 ~ x1", d, ordered = c("y1", "y2", "y3"))
so <- ps_sampstat(fo)[[1]]
ss <- lavaan::lavInspect(fo, "sampstat")
fc <- lavaan::sem("dem60 =~ y1 + y2 + y3 + y4\\n dem60 ~ x1", lavaan::PoliticalDemocracy, conditional.x = TRUE)
rc <- ps_cor_residuals(fc)$cov
sc <- lavaan::lavInspect(fc, "sampstat")$res.cov
ic <- lavaan::lavInspect(fc, "implied")$res.cov
fp <- lavaan::sem("dem60 =~ y1 + y2 + y3 + y4\\n dem60 ~ x1", lavaan::PoliticalDemocracy)
sp <- ps_lav_sampstat(fp)[[1]][["cov"]]
ps_json(list(
  conditional = lavaan::lavInspect(fo, "options")$conditional.x,
  names = so$names,
  cor = max(abs(so$cor - unname(stats::cov2cor(ss$res.cov)))),
  thresholds = length(so$thresholds$value) == length(ss$res.th),
  residuals = max(abs(rc - (stats::cov2cor(sc) - stats::cov2cor(ic)))),
  residualNames = rownames(rc),
  plain = max(abs(sp - lavaan::lavInspect(fp, "sampstat")$cov))))`,
      null,
    ),
  )) as Record<string, unknown>;
  expect(r.conditional).toBe(true);
  expect(r.names).toEqual(['y1', 'y2', 'y3']);
  expect(r.cor).toBeLessThan(1e-12);
  expect(r.thresholds).toBe(true);
  expect(r.residuals).toBeLessThan(1e-12);
  expect(r.residualNames).toEqual(['y1', 'y2', 'y3', 'y4']);
  expect(r.plain).toBe(0);
}, 600_000);
