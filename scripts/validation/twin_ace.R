# Reference results for the twin-model card (analyses/twin.tsx, R ps_twin) on OpenMx's twinData, by OpenMx: the
# Cholesky ACE and ADE models in matrix form as OpenMx's own demos write them (demo/UnivariateTwinAnalysis_MatrixRaw.R,
# models/passing/TwinAnalysis_Multivariate_Matrix_Raw.R), the nested models, and likelihood-based intervals (mxCI)
# of the standardised components and the genetic and environmental correlations. Female pairs of the younger cohort,
# zyg 1 (MZ) against zyg 3 (DZ), as those demos. Models:
#   uni:  ACE of bmi (7 log BMI), then AE, CE and E
#   biv:  ACE of ht and bmi (Cholesky), then AE, CE and E
#   ade:  ADE of bmi with age regressing the means, then AE and E
# Needs OpenMx (in the desktop helper's library); a few minutes:
#   R_LIBS=~/.pls-studio-helper/library Rscript scripts/validation/twin_ace.R
# Writes src/engine/__fixtures__/twin/reference.json.

suppressPackageStartupMessages({
  library(OpenMx)
  library(jsonlite)
})
d <- read.csv("public/examples/twin/twinData.csv")

# comp: the components in the model ("A", "C", "D", "E"); age: regress the means on the pair's age
build <- function(traits, comp, age = FALSE) {
  p <- length(traits)
  vars <- c(paste0(traits, 1), paste0(traits, 2))
  dat <- function(z) {
    s <- d[d$zyg == z, c(vars, "age")]
    # (pairs without an age are left out only where age is in the model)
    s <- s[rowSums(!is.na(s[vars])) > 0 & (!age | !is.na(s$age)), ]
    # (OpenMx wants every definition variable present, even with its weight fixed at 0)
    if (!age) s$age[is.na(s$age)] <- 0
    s
  }
  sd0 <- sqrt(vapply(traits, function(t) var(c(d[[paste0(t, 1)]], d[[paste0(t, 2)]]), na.rm = TRUE), 0) / 3)
  mu0 <- vapply(traits, function(t) mean(c(d[[paste0(t, 1)]], d[[paste0(t, 2)]]), na.rm = TRUE), 0)
  paths <- lapply(c("A", "C", "D", "E"), function(k) {
    on <- k %in% comp
    mxMatrix("Lower", p, p, free = on, values = if (on) diag(sd0, p) else 0, name = tolower(k))
  })
  top <- mxModel(
    "top",
    paths,
    mxAlgebra(a %*% t(a), name = "A"),
    mxAlgebra(c %*% t(c), name = "C"),
    mxAlgebra(d %*% t(d), name = "D"),
    mxAlgebra(e %*% t(e), name = "E"),
    mxAlgebra(A + C + D + E, name = "V"),
    mxMatrix("Iden", p, p, name = "I"),
    mxAlgebra(cbind(A / V, C / V, D / V, E / V), name = "prop"),
    mxMatrix("Full", 1, p, free = TRUE, values = mu0, labels = paste0("mu_", traits), name = "mu"),
    mxMatrix("Full", 1, p, free = age, values = 0, labels = paste0("b_", traits), name = "b")
  )
  top <- mxModel(
    top,
    mxAlgebra(solve(sqrt(I * A)) %&% A, name = "rA"),
    mxAlgebra(solve(sqrt(I * C)) %&% C, name = "rC"),
    mxAlgebra(solve(sqrt(I * D)) %&% D, name = "rD"),
    mxAlgebra(solve(sqrt(I * E)) %&% E, name = "rE")
  )
  # MZ pairs share A, C and D fully; DZ pairs half of A and a quarter of D
  group <- function(name, z, cov) {
    mxModel(
      name,
      # (the pair's age: a definition variable, so it lives with the data)
      mxMatrix("Full", 1, 1, free = FALSE, labels = "data.age", name = "x"),
      mxAlgebra(cbind(top.mu + top.b %x% x, top.mu + top.b %x% x), name = "m"),
      cov,
      mxData(dat(z), type = "raw"),
      mxExpectationNormal("S", "m", dimnames = vars),
      mxFitFunctionML()
    )
  }
  mz <- group("MZ", 1, mxAlgebra(
    rbind(cbind(top.V, top.A + top.C + top.D), cbind(top.A + top.C + top.D, top.V)),
    name = "S"
  ))
  dz <- group("DZ", 3, mxAlgebra(
    rbind(cbind(top.V, 0.5 %x% top.A + top.C + 0.25 %x% top.D), cbind(0.5 %x% top.A + top.C + 0.25 %x% top.D, top.V)),
    name = "S"
  ))
  mxModel("twin", top, mz, dz, mxFitFunctionMultigroup(c("MZ", "DZ")))
}

# The standardised components (top.prop: traits x (4 p), one block per component) and the correlations to profile
cis <- function(traits, comp) {
  p <- length(traits)
  at <- c(A = 0, C = 1, D = 2, E = 3)
  out <- unlist(lapply(comp, function(k) sprintf("top.prop[%d,%d]", seq_len(p), at[[k]] * p + seq_len(p))))
  if (p > 1) out <- c(out, unlist(lapply(comp, function(k) sprintf("top.r%s[2,1]", k))))
  out
}

run <- function(traits, comp, nested, age = FALSE, ci = character(0)) {
  m <- build(traits, comp, age)
  if (length(ci)) m <- mxModel(m, mxCI(ci))
  fit <- mxRun(m, intervals = length(ci) > 0, silent = TRUE)
  p <- length(traits)
  ev <- function(x) mxEvalByName(x, fit, compute = TRUE)
  out <- list(
    traits = I(traits),
    model = paste(comp, collapse = ""),
    m2ll = fit$output$minimum,
    status = fit$output$status$code,
    A = ev("top.A"), C = ev("top.C"), D = ev("top.D"), E = ev("top.E"),
    mu = I(c(ev("top.mu"))),
    b = I(c(ev("top.b"))),
    nested = lapply(nested, function(k) {
      mm <- build(traits, k, age)
      list(model = paste(k, collapse = ""), m2ll = mxRun(mm, silent = TRUE)$output$minimum, npar = length(omxGetParameters(mm)))
    }),
    npar = length(omxGetParameters(fit))
  )
  if (length(ci)) {
    # (OpenMx's -2LL at each bound: its optimiser can stop a little past the target, minimum + qchisq(.95, 1))
    tab <- fit$output$confidenceIntervals
    det <- summary(fit, verbose = TRUE)$CIdetail
    at <- function(name, side) det$fit[det$parameter == name & det$side == side]
    out$target <- fit$output$minimum + qchisq(0.95, 1)
    out$ci <- lapply(seq_len(nrow(tab)), function(i) {
      nm <- rownames(tab)[i]
      # (univariate models: the exact profile too; top.prop's columns are the components A, C, D, E in turn)
      k <- c("A", "C", "D", "E")[as.integer(sub(".*,(\\d+)\\]$", "\\1", nm))]
      exact <- if (length(traits) == 1) {
        list(
          profileLower = profile(comp, age, k, tab[i, "estimate"], out$target, "lower"),
          profileUpper = profile(comp, age, k, tab[i, "estimate"], out$target, "upper")
        )
      }
      c(
        list(
          name = nm, lower = tab[i, "lbound"], est = tab[i, "estimate"], upper = tab[i, "ubound"],
          lowerFit = at(nm, "lower"), upperFit = at(nm, "upper")
        ),
        exact
      )
    })
  }
  out
}

# The exact profile bound of one trait's standardised component k (univariate models): the model rewritten with
# that share held at v and nothing else constrained. Total variance V, the share v of component k, the other two
# components (1 - v) u and (1 - v)(1 - u) with u in [0, 1]; the means as before. The bound is the v at which the
# best -2LL reaches the target (uniroot), or the edge (0 or 1) when the profile there is still below it. mxCI solves
# the same problem by one constrained optimisation, which can stop a little past the target or short of the bound
# (a local solution where components trade off, as A and C or A and D); this rewritten model has no such trap.
profile <- function(comp, age, k, est, target, side) {
  others <- setdiff(comp, k)
  at <- function(v) {
    vars <- c("bmi1", "bmi2")
    dat <- function(z) {
      s <- d[d$zyg == z, c(vars, "age")]
      s <- s[rowSums(!is.na(s[vars])) > 0 & (!age | !is.na(s$age)), ]
      if (!age) s$age[is.na(s$age)] <- 0
      s
    }
    share <- function(x) {
      if (x == k) "v" else if (x == others[1]) "(1 - v) * u" else "(1 - v) * (1 - u)"
    }
    comp_of <- function(x) if (x %in% comp) sprintf("V * %s", share(x)) else "0 * V"
    # (mxAlgebra reads its expression unevaluated: the call is built as text)
    algebra <- function(x) eval(parse(text = sprintf("mxAlgebra(%s, name = '%s')", comp_of(x), x)))
    top <- mxModel(
      "top",
      mxMatrix("Full", 1, 1, free = TRUE, values = 0.8, lbound = 1e-6, labels = "pV", name = "V"),
      mxMatrix("Full", 1, 1, free = TRUE, values = 0.5, lbound = 0, ubound = 1, labels = "pu", name = "u"),
      mxMatrix("Full", 1, 1, free = FALSE, values = v, name = "v"),
      algebra("A"),
      algebra("C"),
      algebra("D"),
      algebra("E"),
      mxMatrix("Full", 1, 1, free = TRUE, values = 21, labels = "pmu", name = "mu"),
      mxMatrix("Full", 1, 1, free = age, values = 0, labels = "pb", name = "b")
    )
    group <- function(name, z, ka, kd) {
      mxModel(
        name,
        mxMatrix("Full", 1, 1, free = FALSE, labels = "data.age", name = "x"),
        mxAlgebra(cbind(top.mu + top.b %x% x, top.mu + top.b %x% x), name = "m"),
        mxAlgebra(
          rbind(
            cbind(top.V, ka %x% top.A + top.C + kd %x% top.D),
            cbind(ka %x% top.A + top.C + kd %x% top.D, top.V)
          ),
          name = "S"
        ),
        mxMatrix("Full", 1, 1, free = FALSE, values = ka, name = "ka"),
        mxMatrix("Full", 1, 1, free = FALSE, values = kd, name = "kd"),
        mxData(dat(z), type = "raw"),
        mxExpectationNormal("S", "m", dimnames = vars),
        mxFitFunctionML()
      )
    }
    m <- mxModel("profile", top, group("MZ", 1, 1, 1), group("DZ", 3, 0.5, 0.25), mxFitFunctionMultigroup(c("MZ", "DZ")))
    # (u from several starts: the profile may have more than one local optimum in u)
    best <- Inf
    for (u0 in c(0.02, 0.5, 0.98)) {
      m$top$u$values <- u0
      f <- tryCatch(mxRun(m, silent = TRUE, suppressWarnings = TRUE), error = function(e) NULL)
      if (!is.null(f)) best <- min(best, f$output$minimum)
    }
    best - target
  }
  edge <- if (side == "lower") 0 else 1
  # (at 0 or 1 a component can make the covariance singular: the search stays just inside)
  if (is.finite(at(edge)) && at(edge) <= 0) return(edge)
  inner <- if (side == "lower") 1e-6 else 1 - 1e-6
  uniroot(at, sort(c(est, inner)), tol = 1e-9)$root
}

t0 <- proc.time()
uni <- run("bmi", c("A", "C", "E"), list(c("A", "E"), c("C", "E"), "E"), ci = cis("bmi", c("A", "C", "E")))
biv <- run(c("ht", "bmi"), c("A", "C", "E"), list(c("A", "E"), c("C", "E"), "E"), ci = cis(c("ht", "bmi"), c("A", "E")))
ade <- run("bmi", c("A", "D", "E"), list(c("A", "E"), "E"), age = TRUE, ci = cis("bmi", c("A", "D", "E")))
writeLines(toJSON(
  list(
    OpenMx = as.character(packageVersion("OpenMx")),
    n = list(mz = sum(d$zyg == 1), dz = sum(d$zyg == 3)),
    uni = uni,
    biv = biv,
    ade = ade
  ),
  auto_unbox = TRUE, digits = NA, pretty = TRUE
), "src/engine/__fixtures__/twin/reference.json")
cat("done in", round((proc.time() - t0)[["elapsed"]]), "s\n")
