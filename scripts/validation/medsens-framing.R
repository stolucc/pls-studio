# Reference for the mediation sensitivity card with a probit outcome (independent of PLS Studio's code):
# Tingley, Yamamoto, Hirose, Keele & Imai (2014), J Stat Softw 59(5), section 3.4, on mediation's framing data:
#   emo ~ treat + age + educ + gender + income (linear), cong_mesg ~ emo + treat + age + educ + gender + income
#   (probit), mediate(robustSE = TRUE, sims = 100) after set.seed(2014), then medsens(rho.by = 0.1,
#   effect.type = "both", sims = 100) with medsens's default tolerance. The paper ran other mediate() calls between
#   its set.seed() and medsens(), so its simulated curves differ by simulation error; this reference uses the
#   card's sequence (set.seed, mediate, medsens) so that the card can be compared exactly.
# Writes src/engine/__fixtures__/sensitivity/framing.json.
#   Rscript scripts/validation/medsens-framing.R   (with mediation, sandwich and jsonlite in the library)

suppressPackageStartupMessages({
  library(jsonlite)
  library(mediation)
})

data("framing", package = "mediation")
fit_m <- lm(emo ~ treat + age + educ + gender + income, data = framing)
fit_y <- glm(
  cong_mesg ~ treat + emo + age + educ + gender + income,
  data = framing,
  family = binomial("probit")
)
set.seed(2014)
med <- mediate(fit_m, fit_y, treat = "treat", mediator = "emo", robustSE = TRUE, sims = 100, conf.level = 0.95)
sens <- medsens(med, rho.by = 0.1, eps = sqrt(.Machine$double.eps), effect.type = "both", sims = 100)
summary(sens)

curves <- c(
  "d0", "lower.d0", "upper.d0", "d1", "lower.d1", "upper.d1",
  "z0", "lower.z0", "upper.z0", "z1", "lower.z1", "upper.z1",
  "R2star.prod", "R2tilde.prod"
)
ref <- lapply(setNames(curves, curves), function(k) as.numeric(sens[[k]]))
ref$rho <- sens$rho
for (k in c("err.cr.d", "err.cr.z", "R2star.d.thresh", "R2tilde.d.thresh", "R2star.z.thresh", "R2tilde.z.thresh")) {
  ref[[k]] <- as.numeric(sens[[k]])
}
ref$r.square.m <- as.numeric(sens$r.square.m)
ref$r.square.y <- as.numeric(sens$r.square.y)
ref$n <- nobs(fit_y)

out <- list(
  R = R.version.string,
  mediation = as.character(packageVersion("mediation")),
  medsens = ref
)
writeLines(
  toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE, na = "null"),
  "src/engine/__fixtures__/sensitivity/framing.json"
)
