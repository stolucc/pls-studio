# Native references for the common-method-variance example (cards/validity.ts, cmv-survey; data from
# methodVarianceSample.R), written out by hand, independently of the app's ps_method_variance:
#  - correlational marker (Lindell & Whitney 2001): item-mean scores, rS the smallest positive marker correlation,
#    rA = (r - rS) / (1 - rS), t on N - 3 df; Equation 6 with coefficient alpha; rS at the upper limits of its
#    confidence intervals (Equation 2, the sensitivity analysis);
#  - CFA marker (Williams, Hartman & Cavazotte 2010): CFA, Baseline, Method-C, Method-U, Method-R in lavaan; the
#    Phase II reliability decomposition (Equations 1-3) and the Phase III Method-S(.05) and (.01) correlations;
#  - unmeasured latent method construct with equal loadings (Williams, Cote & Buckley 1989): trait only, trait/method
#    and trait/method-R in lavaan.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/method_variance.R
# Writes src/engine/__fixtures__/methodVariance/cmv-survey.json.

suppressPackageStartupMessages(library(lavaan))
d <- read.csv("public/examples/tests/cmv-survey.csv")
n <- nrow(d)

# correlational marker
s <- data.frame(
  sat = rowMeans(d[, paste0("sat", 1:4)]), com = rowMeans(d[, paste0("com", 1:4)]),
  tov = rowMeans(d[, paste0("tov", 1:4)]), blue = rowMeans(d[, paste0("blue", 1:4)])
)
R <- cor(s)
rm <- R["blue", c("sat", "com", "tov")]
rS <- min(rm[rm > 0])
r <- c(R["sat", "com"], R["sat", "tov"], R["com", "tov"])
rA <- (r - rS) / (1 - rS)
tA <- rA * sqrt((n - 3) / (1 - rA^2))
# Equation 6: correlations disattenuated by coefficient alpha (rS by the marker's and its construct's), then corrected
cron <- function(v) { k <- ncol(v); k / (k - 1) * (1 - sum(diag(cov(v))) / sum(cov(v))) }
alpha <- c(
  sat = cron(d[, paste0("sat", 1:4)]), com = cron(d[, paste0("com", 1:4)]),
  tov = cron(d[, paste0("tov", 1:4)]), blue = cron(d[, paste0("blue", 1:4)])
)
kS <- names(rm)[rm == rS]
rS_hat <- rS / sqrt(alpha[["blue"]] * alpha[[kS]])
r_hat <- r / sqrt(c(alpha[["sat"]] * alpha[["com"]], alpha[["sat"]] * alpha[["tov"]], alpha[["com"]] * alpha[["tov"]]))
rD <- (r_hat - rS_hat) / (1 - rS_hat)
# sensitivity: rS at the upper limits of its two-sided 75%, 95% and 99% intervals (Fisher z, N - 3)
rS_up <- tanh(atanh(rS) + qnorm(1 - c(.25, .05, .01) / 2) / sqrt(n - 3))

# CFA marker
cfa_model <- "
  Sat =~ sat1 + sat2 + sat3 + sat4
  Com =~ com1 + com2 + com3 + com4
  Tov =~ tov1 + tov2 + tov3 + tov4
  Mk =~ blue1 + blue2 + blue3 + blue4
"
fit_cfa <- cfa(cfa_model, data = d)
pe <- parameterEstimates(fit_cfa)
lam <- pe$est[pe$lhs == "Mk" & pe$op == "=~"]
th <- pe$est[pe$op == "~~" & pe$lhs %in% paste0("blue", 1:4) & pe$lhs == pe$rhs]
baseline <- paste(c(
  "Sat =~ sat1 + sat2 + sat3 + sat4", "Com =~ com1 + com2 + com3 + com4", "Tov =~ tov1 + tov2 + tov3 + tov4",
  sprintf("Mk =~ %s", paste(sprintf("%.17g*blue%d", lam, 1:4), collapse = " + ")),
  sprintf("blue%d ~~ %.17g*blue%d", 1:4, th, 1:4),
  "Mk ~~ 0*Sat + 0*Com + 0*Tov"
), collapse = "\n")
subs <- c(paste0("sat", 1:4), paste0("com", 1:4), paste0("tov", 1:4))
method_c <- paste(baseline, sprintf("Mk =~ %s", paste(sprintf("mc*%s", subs), collapse = " + ")), sep = "\n")
method_u <- paste(baseline, sprintf("Mk =~ %s", paste(sprintf("NA*%s", subs), collapse = " + ")), sep = "\n")
fit_base <- cfa(baseline, data = d)
fit_c <- cfa(method_c, data = d)
fit_u <- cfa(method_u, data = d)
pb <- parameterEstimates(fit_base)
cov_of <- function(p, a, b) p$est[p$op == "~~" & p$lhs == a & p$rhs == b]
held <- sprintf("Sat ~~ %.17g*Com\nSat ~~ %.17g*Tov\nCom ~~ %.17g*Tov",
  cov_of(pb, "Sat", "Com"), cov_of(pb, "Sat", "Tov"), cov_of(pb, "Com", "Tov"))
unequal <- anova(fit_c, fit_u)[["Pr(>Chisq)"]][2] < .05
best <- if (unequal) fit_u else fit_c
fit_r <- cfa(paste(if (unequal) method_u else method_c, held, sep = "\n"), data = d, start = best)
lv_cor <- function(fit) {
  ss <- standardizedSolution(fit)
  get <- function(a, b) ss$est.std[ss$op == "~~" & ss$lhs == a & ss$rhs == b]
  c(get("Sat", "Com"), get("Sat", "Tov"), get("Com", "Tov"))
}
chi <- function(fit) unname(fitMeasures(fit, "chisq"))
# Phase II (Williams, Hartman & Cavazotte 2010, Equations 1-3), completely standardised
blocks <- list(Sat = paste0("sat", 1:4), Com = paste0("com", 1:4), Tov = paste0("tov", 1:4))
sb <- standardizedSolution(fit_base)
rtot <- sapply(c(blocks, list(Mk = paste0("blue", 1:4))), function(its) {
  f <- sb$lhs[sb$op == "=~" & sb$rhs == its[1]][1]
  l <- sum(sb$est.std[sb$op == "=~" & sb$lhs == f & sb$rhs %in% its])
  e <- sum(sb$est.std[sb$op == "~~" & sb$lhs %in% its & sb$lhs == sb$rhs])
  l^2 / (l^2 + e)
})
su <- standardizedSolution(best)
rsub <- rmeth <- numeric(0)
for (f in names(blocks)) {
  its <- blocks[[f]]
  ls <- sum(su$est.std[su$op == "=~" & su$lhs == f & su$rhs %in% its])^2
  lm <- sum(su$est.std[su$op == "=~" & su$lhs == "Mk" & su$rhs %in% its])^2
  e <- sum(su$est.std[su$op == "~~" & su$lhs %in% its & su$lhs == su$rhs])
  rsub[f] <- ls / (ls + lm + e)
  rmeth[f] <- lm / (ls + lm + e)
}
# Phase III: Method-S, each method loading fixed at estimate + z SE
pu <- parameterEstimates(best)
mrow <- pu$op == "=~" & pu$lhs == "Mk" & pu$rhs %in% subs
method_s <- function(z) paste(baseline, sprintf("Mk =~ %s", paste(sprintf("%.17g*%s", pu$est[mrow] + z * pu$se[mrow], pu$rhs[mrow]), collapse = " + ")), sep = "\n")
r_s <- sapply(c(1.959963984540054, 2.5758293035489), function(z) lv_cor(cfa(method_s(z), data = d)))

# unmeasured latent method construct, equal loadings
traits <- "
  Sat =~ sat1 + sat2 + sat3 + sat4
  Com =~ com1 + com2 + com3 + com4
  Tov =~ tov1 + tov2 + tov3 + tov4
"
ulmc <- paste(traits,
  sprintf("M =~ NA*sat1 + %s", paste(sprintf("ml*%s", subs), collapse = " + ")),
  "M ~~ 1*M\nM ~~ 0*Sat + 0*Com + 0*Tov", sep = "\n")
fit_trait <- cfa(traits, data = d)
fit_tm <- cfa(ulmc, data = d)
pt <- parameterEstimates(fit_trait)
held_t <- sprintf("Sat ~~ %.17g*Com\nSat ~~ %.17g*Tov\nCom ~~ %.17g*Tov",
  cov_of(pt, "Sat", "Com"), cov_of(pt, "Sat", "Tov"), cov_of(pt, "Com", "Tov"))
fit_tmr <- cfa(paste(ulmc, held_t, sep = "\n"), data = d, start = fit_tm)
stopifnot(lavInspect(fit_tm, "post.check"))
ml <- standardizedSolution(fit_tm)
ml <- ml$est.std[ml$lhs == "M" & ml$op == "=~"]

out <- list(
  n = n,
  marker = list(rS = rS, r = r, corrected = rA, t = tA, alpha = unname(alpha), disattenuated = rD, rSUpper = rS_up),
  cfamarker = list(
    chisq = c(cfa = chi(fit_cfa), baseline = chi(fit_base), c = chi(fit_c), u = chi(fit_u), r = chi(fit_r)),
    unequal = unequal,
    uncorrected = lv_cor(fit_base), corrected = lv_cor(best),
    total = unname(rtot), substantive = unname(rsub), method = unname(rmeth), methodS05 = r_s[, 1], methodS01 = r_s[, 2]
  ),
  ulmc = list(
    chisq = c(trait = chi(fit_trait), tm = chi(fit_tm), r = chi(fit_tmr)),
    uncorrected = lv_cor(fit_trait), corrected = lv_cor(fit_tm), methodLoadings = ml
  ),
  lavaan = as.character(packageVersion("lavaan")), R = as.character(getRversion())
)
dir.create("src/engine/__fixtures__/methodVariance", showWarnings = FALSE)
writeLines(jsonlite::toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/methodVariance/cmv-survey.json")
str(out)
