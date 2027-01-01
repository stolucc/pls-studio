# Reference rerun for the Dynamic fit cutoffs card's likertHB (src/rengine/mcneish2024.webr.test.ts):
# McNeish, D. (2024). Dynamic fit index cutoffs for factor analysis with Likert, ordinal, or binary responses.
# Psychological Methods (https://dx.doi.org/10.1037/met0000683), Simulation 1. The paper's per-replication Likert
# DFI cutoffs are on OSF (https://osf.io/8bt2m/, columns SRMR_NN, RMSEA_NN, CFI_NN); this script reruns the cells
# with the card's steps. Writes one CSV per chunk; src/engine/__fixtures__/mcneish2024-rerun.json summarises them.
#   Rscript scripts/validation/mcneish2024_likert.R <cor|mis> <N> <balanced|skewed> <from> <to> <reps> <out.csv>
#   (needs lavaan, dynamic and simstandard: R_LIBS=~/.pls-studio-helper/library; 60 replications per cell were run
#   as four chunks of 15, ten chunks at a time)
# One cell of McNeish (2024), Simulation 1 (omitted methods factors): three-factor CFA (4 items each,
# loadings .6/.7/.8/.9, factor correlations .50) fitted by ML to 5-point Likert items; data with or without
# four methods factors (item k of each factor on Mk, loading .30). Per replication: dynamic::likertHB on the
# fitted model as the app's card calls it (sem(), ML with test = "standard", data = data), Level-1 cutoffs.
args <- commandArgs(TRUE)
methods <- args[1] == "mis"; N <- as.integer(args[2]); dist <- args[3]
from <- as.integer(args[4]); to <- as.integer(args[5]); reps <- as.integer(args[6]); out <- args[7]
suppressPackageStartupMessages({ library(lavaan); library(dynamic); library(simstandard) })
props <- if (dist == "balanced") c(.1, .2, .4, .2, .1) else c(.1, .1, .1, .2, .5)
cuts <- c(-Inf, qnorm(cumsum(props)[-5]), Inf)
lo <- c(.6, .7, .8, .9)
items <- paste0("I", 1:12)
fac <- sapply(1:3, function(f) sprintf("F%d =~ %s", f,
  paste(sprintf("%.2f*%s", lo, items[(f - 1) * 4 + 1:4]), collapse = " + ")))
gen <- c(fac, "F1 ~~ 0.5*F2", "F1 ~~ 0.5*F3", "F2 ~~ 0.5*F3")
if (methods) gen <- c(gen, sapply(1:4, function(k) sprintf("M%d =~ %s", k,
  paste(sprintf("0.30*%s", items[k + c(0, 4, 8)]), collapse = " + "))))
gen <- paste(gen, collapse = "\n")
fitted <- paste(sapply(1:3, function(f) sprintf("F%d =~ %s", f, paste(items[(f - 1) * 4 + 1:4], collapse = " + "))), collapse = "\n")
rows <- list()
for (r in from:to) {
  set.seed(20240000 + r)
  z <- sim_standardized(gen, n = N, observed = TRUE, latent = FALSE, errors = FALSE)
  d <- as.data.frame(lapply(z[items], function(v) as.integer(cut(v, cuts))))
  t0 <- Sys.time()
  res <- tryCatch({
    fit <- sem(fitted, data = d, test = "standard")
    fm <- fitMeasures(fit, c("srmr", "rmsea", "cfi"))
    dfi <- dynamic::likertHB(fit, data = d, reps = reps)
    list(fm = fm, pk = unclass(dfi)$cutoffs)
  }, error = function(e) e)
  secs <- as.numeric(difftime(Sys.time(), t0, units = "secs"))
  if (inherits(res, "error")) {
    rows[[length(rows) + 1]] <- data.frame(rep = r, err = conditionMessage(res), secs = secs)
  } else {
    pk <- as.matrix(unclass(res$pk)); colnames(pk) <- trimws(colnames(pk))
    i1 <- grep("Level.?1", rownames(pk))[1]
    rows[[length(rows) + 1]] <- data.frame(rep = r, err = "", secs = secs,
      srmr = res$fm[["srmr"]], rmsea = res$fm[["rmsea"]], cfi = res$fm[["cfi"]],
      pk_srmr = pk[i1, "SRMR"], pk_rmsea = pk[i1, "RMSEA"], pk_cfi = pk[i1, "CFI"],
      pk_sens = paste(pk[i1 + 1, ], collapse = "/"), pk_rows = paste(rownames(pk), collapse = "|"))
  }
  all <- unique(unlist(lapply(rows, names)))
  write.csv(do.call(rbind, lapply(rows, function(x) { for (n in setdiff(all, names(x))) x[[n]] <- NA; x[all] })), out, row.names = FALSE)
}
