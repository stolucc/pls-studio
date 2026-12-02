# Reference for the GLMM card's negative binomial and zero-inflated negative binomial families
# (src/rengine/glmm.webr.test.ts): the data of GLMMadaptive's vignette "Zero-Inflated and Two-Part Mixed Effects
# Models" (simulated with its seed: counts with a random intercept per subject, then structural zeros), written as
# a CSV; GLMMadaptive::mixed_model fitted natively as the card calls it (11 quadrature points, its tolerances), with
# negative.binomial() on the counts before the zeros were added and zi.negative.binomial() on the counts with them.
# (sex as a 0/1 column.) A third fit, "uncorrelated", checks the card's interaction terms and uncorrelated random
# effects: a binary outcome simulated here (60 clusters of 25, a person's x and a cluster's w, their cross-level
# interaction, random intercept variance 1 and slope variance 0.25, uncorrelated), written as slopes.csv and fitted
# with y ~ x + w + x:w, random = ~ x || g. The same model by lme4's glmer with the Laplace approximation ("laplace":
# (1 | g) + (0 + x | g), bobyqa), the card's other engine, with webR's lme4 2.0-6 (2.1.0 differs by up to 0.001 on
# this model): put a library with lme4 2.0-6 first, R_LIBS_USER=<that library>:~/.pls-studio-helper/library.
#   R_LIBS_USER=~/.pls-studio-helper/library Rscript scripts/validation/glmm.R
suppressPackageStartupMessages({
  library(GLMMadaptive)
  library(jsonlite)
})
set.seed(1234)
n <- 100
K <- 8
t_max <- 5
DF <- data.frame(
  id = rep(seq_len(n), each = K), time = c(replicate(n, c(0, sort(runif(K - 1, 0, t_max))))),
  sex = rep(gl(2, n / 2, labels = c("male", "female")), each = K)
)
X <- model.matrix(~ sex * time, data = DF)
X_zi <- model.matrix(~sex, data = DF)
betas <- c(1.5, 0.05, 0.05, -0.03)
shape <- 2
gammas <- c(-1.5, 0.5)
D11 <- 0.5
b <- rnorm(n, sd = sqrt(D11))
eta_y <- drop(X %*% betas + b[DF$id])
eta_zi <- drop(X_zi %*% gammas)
DF$nb <- rnbinom(n * K, size = shape, mu = exp(eta_y))
DF$y <- DF$nb
DF$y[as.logical(rbinom(n * K, size = 1, prob = plogis(eta_zi)))] <- 0
DF$female <- as.integer(DF$sex == "female")
d <- DF[, c("id", "time", "female", "nb", "y")]
write.csv(d, "src/engine/__fixtures__/glmm/zinb.csv", row.names = FALSE)
ctl <- list(tol1 = 1e-8, tol2 = 1e-8, tol3 = 1e-12)
fits <- list(
  negbin = mixed_model(
    fixed = nb ~ female + time,
    random = ~ 1 | id,
    data = d,
    family = negative.binomial(),
    nAGQ = 11,
    control = ctl
  ),
  zinb = mixed_model(
    fixed = y ~ female + time,
    random = ~ 1 | id,
    data = d,
    family = zi.negative.binomial(),
    zi_fixed = ~female,
    nAGQ = 11,
    control = ctl
  ),
  uncorrelated = local({
    set.seed(2017)
    G <- 60
    m <- 25
    s <- data.frame(g = rep(seq_len(G), each = m), x = rnorm(G * m), w = rep(rnorm(G), each = m))
    u0 <- rnorm(G)
    u1 <- rnorm(G, sd = 0.5)
    eta <- -0.5 + 0.8 * s$x + 0.4 * s$w - 0.3 * s$x * s$w + u0[s$g] + u1[s$g] * s$x
    s$y <- rbinom(G * m, 1, plogis(eta))
    write.csv(s, "src/engine/__fixtures__/glmm/slopes.csv", row.names = FALSE)
    mixed_model(
      fixed = y ~ x + w + x:w,
      random = ~ x || g,
      data = s,
      family = binomial(),
      nAGQ = 11,
      control = ctl
    )
  })
)
tab <- function(s) lapply(seq_len(nrow(s)), function(i) list(term = rownames(s)[i], est = s[i, 1], se = s[i, 2]))
out <- lapply(fits, function(f) {
  s <- summary(f)
  list(
    fixed = tab(s$coef_table),
    zero = if (!is.null(s$coef_table_zi)) tab(s$coef_table_zi) else NULL,
    D = f$D[1, 1],
    Ddiag = unname(diag(f$D)),
    logPhi = unname(f$phis),
    logLik = as.numeric(logLik(f)),
    aic = AIC(f),
    bic = BIC(f),
    converged = f$converged
  )
})
s <- read.csv("src/engine/__fixtures__/glmm/slopes.csv")
# (lme4 called by its namespace: attached, its negative.binomial would mask GLMMadaptive's above)
lf <- lme4::glmer(
  y ~ x + w + x:w + (1 | g) + (0 + x | g), data = s, family = binomial, nAGQ = 1,
  control = lme4::glmerControl(optimizer = "bobyqa", optCtrl = list(maxfun = 1e5, rhoend = 1e-10))
)
cf <- summary(lf)$coefficients
out$laplace <- list(
  fixed = lapply(seq_len(nrow(cf)), function(i) list(term = rownames(cf)[i], est = cf[i, 1], se = cf[i, 2])),
  Ddiag = as.data.frame(lme4::VarCorr(lf))$vcov,
  logLik = as.numeric(logLik(lf)),
  aic = AIC(lf)
)
out$versions <- list(R = R.version.string, GLMMadaptive = as.character(packageVersion("GLMMadaptive")), lme4 = as.character(packageVersion("lme4")))
writeLines(
  toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE, null = "null"),
  "src/engine/__fixtures__/glmm/reference.json"
)
cat("written\n")
