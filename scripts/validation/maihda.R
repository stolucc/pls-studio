# Reference results for the MAIHDA card (analyses/maihda.tsx, R ps_maihda) on its example (packages.ts:
# evans2024-maihda), by another route than the card's: lme4 fitted to the 33,000 people directly (the card fits the
# binary outcome to the strata's counts), predictions from predict(), the AUC from the ranks of the people's predicted
# probabilities (Mann-Whitney), the strata built with paste() instead of interaction(). Needs the tutorial's data
# (npm run data:fetch puts it in .cache/osf/src) and haven, lme4:
#   R_LIBS=~/.pls-studio-helper/library Rscript scripts/validation/maihda.R
# Writes src/engine/__fixtures__/maihda/reference.json.

suppressPackageStartupMessages({
  library(haven)
  library(lme4)
  library(jsonlite)
})
d <- as.data.frame(lapply(read_dta(".cache/osf/src/TutorialData.dta"), as.numeric))
x <- c("sex", "race", "education", "income", "age")
d$stratum <- do.call(paste0, d[x])
for (v in x) d[[v]] <- factor(d[[v]])
main_f <- paste(x, collapse = " + ")
ctrl <- glmerControl(optimizer = "bobyqa", optCtrl = list(maxfun = 1e5))
fits <- list(
  gaussian = list(
    null = lmer(HbA1c ~ 1 + (1 | stratum), data = d, REML = FALSE),
    main = lmer(as.formula(paste("HbA1c ~", main_f, "+ (1 | stratum)")), data = d, REML = FALSE)
  ),
  binomial = list(
    null = glmer(diabetic ~ 1 + (1 | stratum), data = d, family = binomial, nAGQ = 7, control = ctrl),
    main = glmer(as.formula(paste("diabetic ~", main_f, "+ (1 | stratum)")), data = d, family = binomial,
      nAGQ = 7, control = ctrl)
  )
)
# AUC from ranks: the chance a random person with the outcome has a higher predicted probability than one without
auc <- function(p, y) {
  r <- rank(p)
  n1 <- sum(y == 1)
  n0 <- sum(y == 0)
  (sum(r[y == 1]) - n1 * (n1 + 1) / 2) / (n1 * n0)
}
first <- !duplicated(d$stratum)
ord <- order(d$stratum[first])
summarise <- function(fam) {
  f <- fits[[fam]]
  between <- sapply(f, function(m) as.data.frame(VarCorr(m))$vcov[1])
  within <- if (fam == "gaussian") sapply(f, function(m) sigma(m)^2) else c(null = pi^2 / 3, main = pi^2 / 3)
  y <- if (fam == "gaussian") d$HbA1c else d$diabetic
  model <- function(m, k) list(
    fixed = I(unname(fixef(m))),
    se = I(unname(sqrt(diag(as.matrix(vcov(m)))))),
    between = between[[k]],
    within = within[[k]],
    vpc = between[[k]] / (between[[k]] + within[[k]]),
    logLik = as.numeric(logLik(m)),
    auc = if (fam == "binomial") auc(predict(m, type = "response"), y)
  )
  # The strata's predictions on the linear-predictor scale (fixed part + conditional mode), sorted by stratum code
  pred <- function(m) unname(predict(m)[first][ord])
  list(
    lme4 = as.character(packageVersion("lme4")),
    n = nrow(d),
    strata = d$stratum[first][ord],
    sizes = unname(as.vector(table(d$stratum)[d$stratum[first][ord]])),
    null = model(f$null, "null"),
    main = model(f$main, "main"),
    pcv = (between[["null"]] - between[["main"]]) / between[["null"]],
    predNull = pred(f$null),
    predMain = pred(f$main),
    xbMain = unname(as.vector(model.matrix(f$main) %*% fixef(f$main))[first][ord])
  )
}
out <- list(gaussian = summarise("gaussian"), binomial = summarise("binomial"))
write_json(out, "src/engine/__fixtures__/maihda/reference.json", digits = NA, auto_unbox = TRUE, pretty = TRUE,
  na = "null")
cat("written\n")
