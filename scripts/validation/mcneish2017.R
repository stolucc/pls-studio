# Reference for McNeish, Stapleton & Silverman's (2017) religious attendance examples (packages.ts:
# mcneish2017-religion-gee and -hlm; src/examples/mcneish2017.webr.test.ts): the data as the app opens them (the test
# cache's merged CSV, npm run data:fetch, with the same grand-mean centring), fitted natively as the cards call R:
# glm(binomial) with sandwich::vcovCL(cluster = ~COUNTRY) (its default HC1), and lme4's glmer with the Laplace
# approximation, uncorrelated random intercepts and slopes of sex and income, bobyqa as the GLMM card sets it. glmer
# with webR's lme4 2.0-6 (2.1.0 differs slightly): put a library with lme4 2.0-6 first in R_LIBS_USER.
#   R_LIBS_USER=~/.pls-studio-helper/library Rscript scripts/validation/mcneish2017.R
suppressPackageStartupMessages({
  library(sandwich)
  library(jsonlite)
})
d <- read.csv(".cache/snijders/religion.csv")
for (v in c("educationallevel", "gini", "tertiaryschoolenrollment", "urbanization")) {
  d[[paste0(v, "_c")]] <- d[[v]] - mean(d[[v]])
}
rhs <- paste(
  "FEMALE + gini_c + tertiaryschoolenrollment_c + urbanization_c + educationallevel_c + income",
  "+ SINGLE + DIVORCED + widowed + FEMALE:gini_c + FEMALE:educationallevel_c"
)
f <- as.formula(paste("religiousattendance ~", rhs))
g <- glm(f, binomial, d)
se <- sqrt(diag(vcovCL(g, cluster = ~COUNTRY)))
naive <- sqrt(diag(vcov(g)))
gee <- lapply(names(coef(g)), function(k) list(term = k, est = unname(coef(g)[k]), se = unname(se[k]), naive = unname(naive[k])))
# The AUC of the fitted probabilities, by another route than the card's ranks: Wilcoxon's W over n1 n0 (in doubles)
p1 <- fitted(g)[g$y == 1]
p0 <- fitted(g)[g$y == 0]
auc <- unname(wilcox.test(p1, p0, exact = FALSE)$statistic) / (as.numeric(length(p1)) * length(p0))
h <- lme4::glmer(
  update(f, . ~ . + (1 | COUNTRY) + (0 + FEMALE | COUNTRY) + (0 + income | COUNTRY)), data = d, family = binomial,
  nAGQ = 1, control = lme4::glmerControl(optimizer = "bobyqa", optCtrl = list(maxfun = 1e5, rhoend = 1e-10))
)
hc <- summary(h)$coefficients
hlm <- lapply(seq_len(nrow(hc)), function(i) list(term = rownames(hc)[i], est = hc[i, 1], se = hc[i, 2], p = hc[i, 4]))
out <- list(
  n = nrow(d), clusters = length(unique(d$COUNTRY)),
  gee = gee,
  auc = auc,
  hlm = list(fixed = hlm, D = as.data.frame(lme4::VarCorr(h))$vcov, logLik = as.numeric(logLik(h))),
  versions = list(
    R = R.version.string, sandwich = as.character(packageVersion("sandwich")),
    lme4 = as.character(packageVersion("lme4"))
  )
)
dir.create("src/engine/__fixtures__/mcneish2017", showWarnings = FALSE)
writeLines(
  toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE),
  "src/engine/__fixtures__/mcneish2017/reference.json"
)
cat("written\n")
