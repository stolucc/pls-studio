# Independent check of the card pls-bootstrap-se (src/examples/cards/model.ts) outside the app: the card's population
# (two uncorrelated common factors A and B affect C with .2 and .3; three indicators each loading .7, .8, .9) simulated
# directly and estimated by cSEM as the card does (PLS, mode A, path weighting, 300 bootstrap samples), and the ratio of
# the mean bootstrap SE to the SD of the estimates for each path, with bootstrap 95% intervals over the samples. 3,000
# samples of 100 give A -> C 1.140 [1.100, 1.183], B -> C 1.068 [1.035, 1.101], difference .072 [.019, .124]
# (src/examples/cards/model.more.webr.test.ts). Sample i uses set.seed(100000 + i).
#
#   R_LIBS=<library with cSEM> Rscript scripts/validation/pls_bootstrap_se.R <N> <samples> <cores>
#   e.g. Rscript scripts/validation/pls_bootstrap_se.R 100 3000 10    (about 9 minutes on 10 cores)
suppressPackageStartupMessages({
  library(cSEM)
  library(parallel)
})

args <- commandArgs(TRUE)
N <- as.integer(args[1])
K <- as.integer(args[2])
cores <- as.integer(args[3])

loadings <- c(.7, .8, .9)
model <- "
C ~ A + B
A =~ a1 + a2 + a3
B =~ b1 + b2 + b3
C =~ c1 + c2 + c3
"

# Three indicators of factor f, named p1..p3, each loading .7, .8 and .9 with unit variance.
indicators <- function(f, p) {
  m <- sapply(loadings, function(l) l * f + sqrt(1 - l^2) * rnorm(N))
  colnames(m) <- paste0(p, 1:3)
  m
}

# One sample: its two path estimates and their bootstrap SEs (NA if cSEM fails).
one_sample <- function(i) {
  set.seed(100000 + i)
  A <- rnorm(N)
  B <- rnorm(N)
  C <- .2 * A + .3 * B + sqrt(1 - .2^2 - .3^2) * rnorm(N)
  d <- as.data.frame(cbind(indicators(A, "a"), indicators(B, "b"), indicators(C, "c")))
  fit <- tryCatch(
    csem(d, model, .disattenuate = FALSE, .resample_method = "bootstrap", .R = 300, .seed = i),
    error = function(e) NULL
  )
  if (is.null(fit)) return(c(NA, NA, NA, NA))
  est <- fit$Estimates$Path_estimates["C", c("A", "B")]
  draws <- fit$Estimates$Estimates_resample$Estimates1$Path_estimates$Resampled
  se <- apply(draws, 2, sd)
  c(est, se[c("C ~ A", "C ~ B")])
}

t0 <- Sys.time()
res <- do.call(rbind, mclapply(seq_len(K), one_sample, mc.cores = cores))
res <- res[complete.cases(res), , drop = FALSE]
colnames(res) <- c("estA", "estB", "seA", "seB")
if (nzchar(Sys.getenv("PS_SAVE_RDS"))) saveRDS(res, Sys.getenv("PS_SAVE_RDS"))

# Mean bootstrap SE over the SD of the estimates, for A -> C and B -> C.
ratios <- function(idx) {
  c(
    mean(res[idx, "seA"]) / sd(res[idx, "estA"]),
    mean(res[idx, "seB"]) / sd(res[idx, "estB"])
  )
}
k <- nrow(res)
set.seed(1)
boot <- replicate(2000, {
  r <- ratios(sample(k, k, TRUE))
  c(r, r[1] - r[2])
})
point <- ratios(seq_len(k))
ci <- function(j) quantile(boot[j, ], c(.025, .975))
cat(sprintf(
  "N %d, %d samples: ratio A->C %.3f [%.3f, %.3f]; B->C %.3f [%.3f, %.3f]; A-B %.3f [%.3f, %.3f]; means %.3f %.3f; %.1f min\n",
  N, k,
  point[1], ci(1)[1], ci(1)[2],
  point[2], ci(2)[1], ci(2)[2],
  point[1] - point[2], ci(3)[1], ci(3)[2],
  mean(res[, "estA"]), mean(res[, "estB"]),
  as.numeric(difftime(Sys.time(), t0, units = "mins"))
))
