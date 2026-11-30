# Reference for the Equation-by-equation estimators card (analyses/cbModel.tsx, R ps_cb_iv), independent of PLS
# Studio's code: Bollen's democracy model (lavaan's PoliticalDemocracy, the model of ?sem without the equality
# constraints, with its six correlated measurement errors) fitted by sem() with estimator = "IV" and iv_method 2SLS,
# LIML and FULLER, with estimator = "JS" and "JSA" (?estimator_js), and by ML; the equations' instruments and Sargan tests (lavInspect "iv" and "sargan"); Browne's
# residual test (fitMeasures). The 2SLS estimates also against MIIVsem::miive, which uses the same instruments.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/lavaanIv.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(lavaan)
  library(MIIVsem)
})
m <- "
ind60 =~ x1 + x2 + x3
dem60 =~ y1 + y2 + y3 + y4
dem65 =~ y5 + y6 + y7 + y8
dem60 ~ ind60
dem65 ~ ind60 + dem60
y1 ~~ y5
y2 ~~ y4 + y6
y3 ~~ y7
y4 ~~ y8
y6 ~~ y8
"
d <- PoliticalDemocracy
fits <- list(
  ml = sem(m, d),
  tsls = sem(m, d, estimator = "IV", estimator.args = list(iv_method = "2SLS")),
  liml = sem(m, d, estimator = "IV", estimator.args = list(iv_method = "LIML")),
  fuller = sem(m, d, estimator = "IV", estimator.args = list(iv_method = "FULLER")),
  js = sem(m, d, estimator = "JS"),
  jsa = sem(m, d, estimator = "JSA")
)
est <- lapply(fits, function(f) {
  p <- parameterEstimates(f)
  p <- p[p$op %in% c("=~", "~") & p$se > 0, ]
  lapply(seq_len(nrow(p)), function(i) list(lhs = p$lhs[i], op = p$op[i], rhs = p$rhs[i], est = p$est[i], se = p$se[i]))
})
eqs <- lavInspect(fits$tsls, "iv")
sg <- lavInspect(fits$tsls, "sargan")
mv <- miive(m, d)
et <- estimatesTable(mv)
et <- et[et$op %in% c("=~", "~") & et$se > 0, ]
out <- list(
  lavaan = as.character(packageVersion("lavaan")),
  MIIVsem = as.character(packageVersion("MIIVsem")),
  estimates = est,
  equations = lapply(seq_len(nrow(eqs)), function(i) {
    k <- which(sg$lhs == eqs$lhs[i] & sg$rhs == eqs$rhs[i])[1]
    list(
      lhs = eqs$lhs[i], dv = eqs$lhs.new[i], instruments = strsplit(eqs$instruments[i], ", ")[[1]],
      sargan = sg$sargan.stat[k], df = sg$df[k], p = sg$sargan.pval[k]
    )
  }),
  tests = lapply(fits[-1], function(f) as.list(fitMeasures(f, c("chisq", "df", "pvalue")))),
  miivsem = lapply(seq_len(nrow(et)), function(i) list(lhs = et$lhs[i], op = et$op[i], rhs = et$rhs[i], est = et$est[i]))
)
dir.create("src/engine/__fixtures__/lavaaniv", showWarnings = FALSE, recursive = TRUE)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/lavaaniv/reference.json")
for (k in names(est)) cat(k, sapply(est[[k]], function(e) if (e$op == "~") sprintf("%s~%s %.4f (%.4f)", e$lhs, e$rhs, e$est, e$se) else NA) |> na.omit() |> paste(collapse = "; "), "\n")
