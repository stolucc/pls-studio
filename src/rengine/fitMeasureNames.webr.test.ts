// The fit measures the app reads from lavaan must be names lavaan (or the app itself) gives. lavaan leaves out a
// measure its estimator does not compute without a word, and the app keeps what it finds, so a misspelt or retired
// name (as "chisq.shift.parameter", which no lavaan version has had: the shift parameter of MLMV and WLSMV went
// missing from the results) would vanish without a warning. This fits one model under every estimator family the
// app offers and checks each name against the union of what lavaan gave.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { LAVAAN_FIT } from './lavaan';
import { withR } from './runtime';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

/** A top-level `NAME <- c(...)` definition, as it is in the app's R file. */
function definition(file: string, name: string): string {
  const text = readFileSync(join(__dirname, 'R', file), 'utf8');
  const m = text.match(new RegExp(`^${name} <- c\\([\\s\\S]*?\\n\\)`, 'm'));
  if (!m) throw new Error(`${name} not found in ${file}`);
  return m[0];
}

it('every fit measure the CB-SEM results and the model comparison read is one lavaan or the app gives', async () => {
  const out = await withR(['jsonlite', 'lavaan'], {}, async (webR) =>
    JSON.parse(
      await webR.evalRString(`
        ${definition('lavaan.R', 'PS_CB_FIT_MEASURES')}
        ${definition('lavaan.R', 'PS_CB_FIT_ADDED')}
        ${definition('cbdiag.R', 'PS_CB_COMPARE_MEASURES')}
        d <- lavaan::HolzingerSwineford1939
        m <- "visual =~ x1 + x2 + x3\ntextual =~ x4 + x5 + x6\nspeed =~ x7 + x8 + x9"
        cont <- function(...) names(lavaan::fitMeasures(lavaan::cfa(m, data = d, ...)))
        o <- d
        for (v in paste0("x", 1:9)) o[[v]] <- cut(d[[v]], quantile(d[[v]], c(0, 1/3, 2/3, 1)), include.lowest = TRUE, labels = FALSE)
        ord <- function(...) names(lavaan::fitMeasures(lavaan::cfa(m, data = o, ordered = paste0("x", 1:9), ...)))
        dm <- d; dm$x1[1:20] <- NA
        given <- unique(c(
          cont(), cont(meanstructure = TRUE), cont(estimator = "MLM"), cont(estimator = "MLMV"),
          cont(estimator = "MLR"), cont(estimator = "MLF"), cont(estimator = "ULS"), cont(estimator = "GLS"),
          cont(estimator = "WLS"), cont(group = "school"),
          names(lavaan::fitMeasures(lavaan::cfa(m, data = dm, missing = "ml", estimator = "MLR"))),
          ord(estimator = "WLSMV"), ord(estimator = "ULSMV"), ord(estimator = "WLSM"), ord(estimator = "DWLS")
        ))
        jsonlite::toJSON(list(
          fit = PS_CB_FIT_MEASURES, added = PS_CB_FIT_ADDED, compare = PS_CB_COMPARE_MEASURES, given = given
        ))
      `),
    ),
  );
  const given = new Set<string>([...out.given, ...out.added]);
  expect(
    out.fit.filter((n: string) => !given.has(n)),
    'CB-SEM fit names lavaan never gives',
  ).toEqual([]);
  expect(
    out.compare.filter((n: string) => !out.given.includes(n)),
    'model comparison names lavaan never gives',
  ).toEqual([]);
  expect(
    out.added.filter((n: string) => !out.fit.includes(n)),
    'names the app adds but does not read',
  ).toEqual([]);
  // Each name R sends is mapped to the app's fit (an unmapped one is dropped in lavaan.ts), and nothing else is.
  expect([...Object.keys(LAVAAN_FIT)].sort()).toEqual([...out.fit].sort());
}, 900_000);
