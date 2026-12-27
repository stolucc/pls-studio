# Reference for robust ML (Yuan & Zhang 2012; rsem): the three-factor CFA on
# HolzingerSwineford1939 x1-x9 with x1 missing in rows 3 and 10, rsem's steps
# as in rsem.lavaan (varphi = 0.1): robust moments by EM, ML fit (mimic EQS),
# robust standard errors, TRML and the case weights. And Yuan & Zhang's own example with an auxiliary variable.
#   R_LIBS=/path/to/lib Rscript scripts/validation/rsem.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(lavaan)
  library(rsem)
})
X <- data.matrix(HolzingerSwineford1939[, paste0("x", 1:9)])
X[c(3, 10), "x1"] <- NA
m <- "visual =~ x1 + x2 + x3\ntextual =~ x4 + x5 + x6\nspeed =~ x7 + x8 + x9"
invisible(capture.output(a <- rsem.lavaan(X, m, varphi = 0.1)))
pe <- parameterEstimates(a$lavaan)
pt <- parTable(a$lavaan)
se <- a$se$se[[1]][pt$free[pt$free > 0 & pt$op == "=~"]]
ld <- pe[pe$op == "=~" & pt$free > 0, ]
pat <- rsem.pattern(X)
w <- numeric(nrow(X))
w[order(as.vector(is.na(X) %*% 2^(seq_len(ncol(X)) - 1)))] <- a$musig$weight$w1
stopifnot(all.equal(sort(w), sort(a$musig$weight$w1)))
low <- order(w)[1:5]
# Yuan & Zhang (2012), section 4: Mardia's open/closed-book scores with Vectors and Statistics missing for the 31
# lowest Algebra scores (rsem's mardiamv25); Algebra joins the EM as an auxiliary variable but not the model (13):
# two factors with marker loadings, free factor means and the indicators' intercepts fixed at 0.
data(mardiamv25, package = "rsem")
m13 <- paste(
  "F1 =~ 1*Mechanics + Vectors", "F2 =~ 1*Analysis + Statistics", "F1 ~ 1", "F2 ~ 1",
  "Mechanics ~ 0*1", "Vectors ~ 0*1", "Analysis ~ 0*1", "Statistics ~ 0*1",
  sep = "\n"
)
invisible(capture.output(yz <- rsem.lavaan(mardiamv25, m13, select = c(1, 2, 4, 5), varphi = 0.1)))
yz_pe <- parameterEstimates(yz$lavaan)
yz_free <- yz_pe[parTable(yz$lavaan)$free > 0, ]
yz_key <- paste(yz_free$lhs, yz_free$op, yz_free$rhs)
out <- list(
  rsem = as.character(packageVersion("rsem")), lavaan = as.character(packageVersion("lavaan")),
  loadings = setNames(as.list(ld$est), paste(ld$lhs, ld$rhs)), se = setNames(as.list(se), paste(ld$lhs, ld$rhs)),
  trml = setNames(as.list(a$fit$TRML[[1]]), c("stat", "df", "p")),
  lowest = list(rows = low, weights = w[low]),
  yz2012 = list(
    est = setNames(as.list(yz_free$est), yz_key),
    se = setNames(as.list(yz$se$se[[1]]), yz_key),
    trml = setNames(as.list(yz$fit$TRML[[1]]), c("stat", "df", "p"))
  )
)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/rsem/reference.json")
cat("written\n")
