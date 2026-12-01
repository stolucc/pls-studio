# The diagram sample of the Marsh, Hau & Wen (2004) complex-structure cards (cards/model.ts: marsh-complex-m1,
# marsh-complex-m2): one sample of 250 from Hu & Bentler's (1999) complex population, three factors of five indicators
# (loadings .7, .7, .75, .8, .8; correlations .5, .4, .3) with three cross-loadings of .7, x1 on F3, x4 on F2 and x9 on
# F3, whose residual variances are .51, .36 and .36; every indicator standardised (MASS::mvrnorm, seed 1999).
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/huBentlerComplexSample.R
# Writes public/examples/montecarlo/hu1999-complex3.csv.

L <- matrix(0, 15, 3)
L[1:5, 1] <- L[6:10, 2] <- L[11:15, 3] <- c(.7, .7, .75, .8, .8)
L[1, 3] <- .7; L[4, 2] <- .7; L[9, 3] <- .7
Phi <- matrix(c(1, .5, .4, .5, 1, .3, .4, .3, 1), 3)
common <- L %*% Phi %*% t(L)
theta <- 1 - diag(common)
theta[c(1, 4, 9)] <- c(.51, .36, .36)
S <- cov2cor(common + diag(theta))
set.seed(1999)
X <- MASS::mvrnorm(250, rep(0, 15), S)
colnames(X) <- paste0("x", 1:15)
write.csv(round(X, 6), "public/examples/montecarlo/hu1999-complex3.csv", row.names = FALSE)
