# Reference for the Structural after measurement card with a latent interaction (analyses/cbModel.tsx, R
# ps_cb_sam_interaction), independent of PLS Studio's code: modsem's oneInt data (Y on X, Z and X:Z), by lavaan's
# local SAM with the interaction term (sam.method = "local"; Rosseel, Burghgraeve, Loh & Schermelleh-Engel 2025), and
# by LMS and QML in modsem, in desktop R.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/samInteraction.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(lavaan)
  library(modsem)
})
m <- "
X =~ x1 + x2 + x3
Z =~ z1 + z2 + z3
Y =~ y1 + y2 + y3
Y ~ X + Z + X:Z
"
paths <- function(p, se = "se") {
  p <- p[p$op == "~", ]
  lapply(seq_len(nrow(p)), function(i) list(lhs = p$lhs[i], rhs = p$rhs[i], est = p$est[i], se = p[[se]][i]))
}
out <- list(
  lavaan = as.character(packageVersion("lavaan")),
  modsem = as.character(packageVersion("modsem")),
  n = nrow(oneInt),
  local = paths(parameterEstimates(sam(m, data = oneInt, sam.method = "local"))),
  lms = paths(parameter_estimates(modsem(m, oneInt, method = "lms")), "std.error"),
  qml = paths(parameter_estimates(modsem(m, oneInt, method = "qml")), "std.error")
)
dir.create("src/engine/__fixtures__/samint", showWarnings = FALSE, recursive = TRUE)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/samint/reference.json")
for (k in c("local", "lms", "qml")) cat(k, sapply(out[[k]], function(e) sprintf("%s %.4f (%.4f)", e$rhs, e$est, e$se)), "\n")
