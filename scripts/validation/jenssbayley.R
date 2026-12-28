# Reference for new parameters and nonlinear (exp) constraints in CB-SEM: the Jenss-Bayley growth rate model of
# Grimm, Ram & Estabrook (2017, Growth Modeling, ch. 18, Script 18.4), fitted with OpenMx as the book does it (the
# loadings of b3 an mxAlgebra of the free parameter gamma), to data simulated from the book's estimates (Output
# 18.3; the book's Berkeley Growth Study heights are not distributed with it). The app fits the same model with
# lavaan: gamma a new parameter (Mplus NEW), the loadings of b3 labelled and set by == constraints with exp().
#   R_LIBS=/path/to/lib Rscript scripts/validation/jenssbayley.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(MASS)
  library(OpenMx)
})

# Data: 300 children measured at 1, 3, 6, 9, 12, 15, 18, 24 and 36 months (age in years), heights rounded to 0.01 cm.
set.seed(20171218)
ages <- c(1, 3, 6, 9, 12, 15, 18, 24, 36) / 12
gamma <- -2.06
load_b3 <- -gamma * exp(gamma * 0.25) * ages + (exp(gamma * ages) - 1)
psi <- matrix(c(
  7.38, -5.36, 4.85,
  -5.36, 13.36, -10.93,
  4.85, -10.93, 9.42
), 3)
n <- 300
b <- mvrnorm(n, c(51.11, 31.28, -17.88), psi)
y <- b[, 1] + outer(b[, 2], ages) + outer(b[, 3], load_b3) + matrix(rnorm(n * 9, 0, sqrt(0.67)), n)
y <- round(y, 2)
vars <- sprintf("h%02d", c(1, 3, 6, 9, 12, 15, 18, 24, 36))
colnames(y) <- vars
data <- as.data.frame(y)

# The book's Script 18.4 (OpenMx), with its starting values; its matrix of ones is "unit" here (OpenMx 2.22 reserves
# the name "one" the book gives it).
model <- mxModel(
  "Jenss Bayley Growth Rate Model",
  type = "RAM",
  mxData(observed = data, type = "raw"),
  manifestVars = vars,
  latentVars = c("b1", "dy", "b3"),
  mxPath(from = vars, arrows = 2, free = TRUE, values = 2, labels = "sigma2_u"),
  mxPath(
    from = c("b1", "dy", "b3"), connect = "unique.pairs", arrows = 2, free = TRUE,
    values = c(10, 0, 0, 1, 0, 10),
    labels = c("sigma2_1", "sigma_dy1", "sigma_31", "sigma2_dy", "sigma_3dy", "sigma2_3")
  ),
  mxPath(from = "b1", to = vars, arrows = 1, free = FALSE, values = 1),
  mxPath(from = "dy", to = vars, arrows = 1, free = FALSE, values = round(ages, 4)),
  mxPath(from = "b3", to = vars, arrows = 1, free = FALSE, labels = sprintf("Load[%d,1]", 1:9)),
  mxPath(
    from = "one", to = c("b1", "dy", "b3"), arrows = 1, free = TRUE, values = c(50, 30, -18),
    labels = c("beta_1", "beta_dy", "beta_3")
  ),
  mxMatrix("Full", 9, 1, free = TRUE, values = -2, labels = "g", name = "gamma"),
  mxMatrix("Full", 9, 1, free = FALSE, values = round(ages, 4), name = "time"),
  mxMatrix("Full", 9, 1, free = FALSE, values = 0.25, name = "age_c"),
  mxMatrix("Full", 9, 1, free = FALSE, values = 1, name = "unit"),
  mxAlgebra(-gamma * exp(gamma * age_c) * time + (exp(gamma * time) - unit), name = "Load")
)
fit <- mxRun(model, silent = TRUE)
s <- summary(fit)
p <- s$parameters
est <- setNames(as.list(p$Estimate), p$name)
se <- setNames(as.list(p$Std.Error), p$name)
write(
  toJSON(
    list(
      OpenMx = as.character(packageVersion("OpenMx")),
      status = fit$output$status$code,
      ages = round(ages, 4),
      names = vars,
      cols = lapply(vars, function(v) data[[v]]),
      minus2LL = fit$output$Minus2LogLikelihood,
      estimates = est,
      se = se,
      loadings_b3 = as.vector(mxEval(Load, fit))
    ),
    auto_unbox = TRUE,
    digits = NA,
    pretty = TRUE
  ),
  "src/engine/__fixtures__/jenssbayley.json"
)
cat("written\n")
