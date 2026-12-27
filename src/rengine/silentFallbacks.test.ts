// No result may vanish without a word. In the app's R code a failure turned into NULL (tryCatch(..., error =
// function(e) NULL), try(..., silent = TRUE)) or a warning muffled (suppressWarnings) hides what went wrong, so each
// one must be on the list below with the reason it loses nothing the user should see: a numerical fallback whose
// caller handles the NULL (a matrix that is not positive definite, an optimiser that failed), a coercion whose NA is
// checked, a resample of a Monte Carlo run counted as failed, or a warning about something the code checks itself.
// Anything else reports its failure: ps_try() in the app's own R, or a warning() in a generated script (the
// runtime passes the script's warnings to the results). A new silent fallback fails this test.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const R_DIR = join(__dirname, 'R');
const SILENT = /error\s*=\s*function\(e\)\s*NULL|silent\s*=\s*TRUE|suppressWarnings\(/;

/** [file, a piece of the line, why nothing the user should see is lost] */
const ALLOWED: [string, string, string][] = [
  ['boot.R', 'as.integer(req$cores', 'a coercion: the number of cores is checked after'],
  ['boot.R', 'as.integer(rows)', 'a coercion: the rows are checked after'],
  [
    'cbdiag.R',
    'as.numeric(d[[k]])',
    'a coercion of a table column to numbers (NA where there is none)',
  ],
  ['common.R', 'tryCatch(options(old[k])', 'restoring an R option of the session afterwards'],
  [
    'common.R',
    'iconv(x, "UTF-8", "ASCII//TRANSLIT")',
    'transliteration of a label; untranslatable characters checked after',
  ],
  [
    'common.R',
    'data(list = req$name',
    'loading a package data set (R warns of a data set with a missing file name)',
  ],
  ['common.R', 'data(list = file', 'as above, by its file name'],
  [
    'customml.R',
    'tryCatch(chol(S)',
    'a covariance matrix that is not positive definite: the caller rejects the trial value',
  ],
  [
    'customml.R',
    'suppressWarnings(loglik(theta))',
    'the optimiser’s trial values: a non-finite log-likelihood is rejected',
  ],
  [
    'efa.R',
    'max.iter = 1',
    'one iteration of psych::fa on purpose (Mplus’s start values): fa warns that it did not converge',
  ],
  [
    'invariance.R',
    'lavaan::modindices(fit, free.remove = FALSE',
    'lavaan’s note that modification indices ignore equality constraints; the card’s own test handles them',
  ],
  [
    'items.R',
    'tryCatch(run(outer(cl',
    'a latent class solution that fails at one start: the other starts are kept',
  ],
  [
    'items.R',
    'tryCatch(stats::optim(st, f',
    'an optimiser failure at one start: the other starts are kept',
  ],
  [
    'lavaan.R',
    'tryCatch(solve(Sigma)',
    'a singular implied covariance matrix: the caller reports it',
  ],
  [
    'longitudinal.R',
    'try(ps_expr(trimws(side)), silent = TRUE)',
    'a test whether a side of a constraint is arithmetic',
  ],
  ['mc.R', 'suppressWarnings(htmt_of(', 'a bootstrap resample of a Monte Carlo replication'],
  [
    'mc.R',
    'estimate <- function(a) tryCatch(do.call(cSEM:::foreman',
    'a Monte Carlo replication that fails is counted as failed',
  ],
  ['mc.R', 'est <- tryCatch(do.call(cSEM:::foreman', 'as above'],
  [
    'mc.R',
    'held <- tryCatch(fit_mg(',
    'a Monte Carlo replication whose constrained model fails: its p is NA and counted',
  ],
  ['mc.R', 'suppressWarnings(lavTestLRT(free, held))', 'a Monte Carlo replication'],
  [
    'mc.R',
    "isTRUE(suppressWarnings(lavInspect(free, 'post.check')))",
    'the admissibility of a Monte Carlo replication, counted',
  ],
  ['mc.R', "isTRUE(suppressWarnings(lavInspect(fit, 'post.check')))", 'as above'],
  [
    'mixed.R',
    'tryCatch(solve(-m$H, m$score)',
    'a Newton step that cannot be taken: the iteration stops and reports',
  ],
  ['mixed.R', 'tryCatch(mlr_info(', 'a trial value of the optimiser'],
  ['mixed.R', 'R <- tryCatch(chol(S)', 'a trial value: not positive definite, log-likelihood −Inf'],
  [
    'mixed.R',
    'tryCatch(stats::optim(u0, fn',
    'an optimiser failure at one start: the other starts are kept',
  ],
  ['mixmc.R', 'tryCatch(solve(A1)', 'a Monte Carlo replication'],
  ['mixmc.R', 'tryCatch(solve(A0)', 'a Monte Carlo replication'],
  ['mixmc.R', 'tryCatch(mixmc_vlmr(', 'a Monte Carlo replication: its VLMR p is NA and counted'],
  ['mixmc.R', 'tryCatch(chol(cl$Sigma)', 'a Monte Carlo replication'],
  ['mixmc.R', 'tryCatch(stats::optim(u0, f, g', 'a Monte Carlo replication'],
  ['mixture.R', 'tryCatch(chol(S[ob, ob', 'a trial value: not positive definite'],
  ['mixture.R', 'tryCatch(chol2inv(chol(P$S))', 'a trial value: not positive definite'],
  [
    'mixture.R',
    'run <- function(th, maxit) tryCatch(stats::optim(',
    'an optimiser failure at one start: the other starts are kept',
  ],
  ['mixture.R', 'tryCatch(solve(-H, gr)', 'a Newton step that cannot be taken'],
  ['mixture.R', 'tryCatch(chol(S[free, free', 'a trial value: not positive definite'],
  ['mixture.R', 'tryCatch(mixq_core(', 'one of two quadratures; the other is tried'],
  ['mixture.R', 'tryCatch(t(chol(S2[', 'a trial value: not positive definite'],
  ['mnlfacont.R', 'tryCatch(solve(H)', 'a singular Hessian: the caller reports no standard errors'],
  ['plsx.R', 'try(refit(d), silent = TRUE)', 'a resample whose refit fails is counted as failed'],
  [
    'psem.R',
    'tryCatch(ape::read.tree(',
    'a tree that does not parse: stops with a message on the next line',
  ],
  ['psem.R', 'suppressWarnings(as.numeric(x))', 'a coercion of a table column to numbers'],
  [
    'qca.R',
    'suppressWarnings(as.numeric(as.character(x)))',
    'a coercion of a table column to numbers',
  ],
  ['quadml.R', 'tryCatch(solve(diag(m) - B)', 'a trial value: I − B singular'],
  ['quadml.R', 'tryCatch(t(chol(S[D, D', 'a trial value: not positive definite'],
  ['quadml.R', 'tryCatch(chol(V)', 'a trial value: not positive definite'],
  ['quadml.R', 'tryCatch(solve(-H, gr)', 'a Newton step that cannot be taken'],
  ['quadml.R', 'tryCatch(solve(H)', 'a singular Hessian: the caller reports no standard errors'],
  ['scoretest.R', 'suppressWarnings(as.numeric(unlist(', 'a coercion: missing values are NA'],
  [
    'screen.R',
    'suppressWarnings(mvnmle::mlest(Xm))',
    'mvnmle’s iteration notes; the estimates are used as Little’s test needs them',
  ],
  [
    'search.R',
    'tryCatch(fit_from(m)',
    'a model of the search that fails is left out of the search, which counts the fits',
  ],
  ['search.R', 'suppressWarnings(as.numeric(ds))', 'a coercion of the deltas'],
  ['segment.R', 'tryCatch(pos_fit(', 'a segment whose fit fails ends the split, which says so'],
  ['tests.R', 'tryCatch(chol(S - diag(th, p))', 'the greatest lower bound’s feasibility check'],
  ['tests.R', 'tryCatch(solve(Hs, -th * g)', 'a Newton step that cannot be taken'],
  [
    'tests.R',
    'suppressWarnings(suppressMessages(psych::omega(',
    'psych’s one-factor warnings concern omega hierarchical, which is not reported',
  ],
  ['twin.R', 'tryCatch(chol(S)', 'a trial value: not positive definite'],
  ['twolevelefa.R', 'suppressWarnings(as.integer(x))', 'a coercion: checked after'],
  [
    'validity.R',
    'fit_one <- function(m, start = NULL) suppressWarnings(',
    'multiple starts: each fit’s convergence and admissibility are checked (ok, proper)',
  ],
  [
    'validity.R',
    "proper <- ok(final) && isTRUE(suppressWarnings(lavInspect(final, 'post.check')))",
    'the admissibility check itself',
  ],
  [
    'validity.R',
    "proper <- function(f) ok(f) && isTRUE(suppressWarnings(lavInspect(f, 'post.check')))",
    'the admissibility check itself',
  ],
  [
    'validity.R',
    'function(s0) suppressWarnings(cfa(',
    'multiple starts: each fit checked by ok and proper',
  ],
  [
    'validity.R',
    'fits <- lapply(models, function(m) suppressWarnings(cfa(',
    'each model checked by ok and proper, and reported as improper or not converged',
  ],
];

function silentLines(): { file: string; line: number; text: string }[] {
  const out: { file: string; line: number; text: string }[] = [];
  for (const file of readdirSync(R_DIR)
    .filter((f) => f.endsWith('.R'))
    .sort()) {
    readFileSync(join(R_DIR, file), 'utf8')
      .split('\n')
      .forEach((text, i) => {
        if (SILENT.test(text)) out.push({ file, line: i + 1, text: text.trim() });
      });
  }
  return out;
}

describe('silent fallbacks in the app’s R code', () => {
  const found = silentLines();

  it('are each on the list with the reason they lose nothing', () => {
    const unexplained = found
      .filter((f) => !ALLOWED.some(([file, piece]) => file === f.file && f.text.includes(piece)))
      .map((f) => `${f.file}:${f.line}: ${f.text}`);
    expect(
      unexplained,
      'report the failure (ps_try, or warning() in a script) or add the reason here',
    ).toEqual([]);
  });

  it('lists none that is no longer there', () => {
    const stale = ALLOWED.filter(
      ([file, piece]) => !found.some((f) => f.file === file && f.text.includes(piece)),
    ).map(([file, piece]) => `${file}: ${piece}`);
    expect(stale).toEqual([]);
  });

  it('catches a new one (the pattern sees each form)', () => {
    for (const line of [
      'x <- tryCatch(f(), error = function(e) NULL)',
      'x <- try(f(), silent = TRUE)',
      'x <- suppressWarnings(f())',
    ])
      expect(SILENT.test(line), line).toBe(true);
  });
});
