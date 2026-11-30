# Reference for the Troubleshoot tab's small-sample remedies (model/troubleshoot.ts; R ps_cb_remedies), independent
# of PLS Studio's code: the Holzinger & Swineford CFA plus a regression of speed on visual and textual, on the first
# 60 children (a small sample), by MLR in desktop lavaan 0.7-3: plain; with bounded estimation (bounds = "standard";
# De Jonckere & Rosseel 2022); and with the small-sample corrections of the sandwich standard errors
# (information.meat.hc = "HC2" / "HC3"; lavaan 0.7-3, ?lavOptions).
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/smallSample.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(lavaan)
})
m <- "
visual =~ x1 + x2 + x3
textual =~ x4 + x5 + x6
speed =~ x7 + x8 + x9
speed ~ visual + textual
"
d <- HolzingerSwineford1939[1:60, ]
fits <- list(
  plain = sem(m, d, estimator = "MLR"),
  bounded = sem(m, d, estimator = "MLR", bounds = "standard"),
  hc2 = sem(m, d, estimator = "MLR", information.meat.hc = "HC2"),
  hc3 = sem(m, d, estimator = "MLR", information.meat.hc = "HC3")
)
tab <- function(f) {
  p <- parameterEstimates(f)
  p <- p[p$op %in% c("=~", "~", "~~") & p$se > 0, ]
  lapply(seq_len(nrow(p)), function(i) list(lhs = p$lhs[i], op = p$op[i], rhs = p$rhs[i], est = p$est[i], se = p$se[i]))
}
out <- list(
  lavaan = as.character(packageVersion("lavaan")),
  n = nrow(d),
  converged = lapply(fits, function(f) lavInspect(f, "converged")),
  estimates = lapply(fits, tab),
  chisq = lapply(fits, function(f) unname(fitMeasures(f, "chisq")))
)
dir.create("src/engine/__fixtures__/smallsample", showWarnings = FALSE, recursive = TRUE)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/smallsample/reference.json")
for (k in names(fits)) {
  p <- parameterEstimates(fits[[k]])
  r <- p[p$op == "~", ]
  cat(k, sprintf("%s~%s %.4f (%.4f)", r$lhs, r$rhs, r$est, r$se), "\n")
}
