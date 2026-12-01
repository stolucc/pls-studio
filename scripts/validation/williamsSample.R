# Data for the Williams, Hartman & Cavazotte (2010) example (cards/validity.ts: williams-cfa-marker): their
# library-employee study (Organizational Research Methods 13(3), N = 148) did not publish its data or a correlation
# matrix, so the sample is drawn from the population their Method-U Model describes: the completely standardised
# loadings of Table 4 (eight leader-member exchange items, six role ambiguity, six job complexity; every one also
# loading on the marker, benefit administration, measured by three items), the Method-U correlations of the three
# substantive factors (.64, .59 and .48, given in the text), the marker uncorrelated with them, and residual
# variances making every item's variance 1. MASS::mvrnorm with empirical = TRUE makes the sample covariance exactly
# that population matrix (seed 2010).
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/williamsSample.R
# Writes public/examples/tests/williams-marker.csv.

substantive <- list(
  lmx = c(.89, .89, .88, .80, .89, .75, .61, .70),
  ra = c(.55, .50, .42, .78, .88, .58),
  jc = c(.52, .67, .57, .65, .43, .29)
)
method <- list(
  lmx = c(.20, .23, .34, .32, .30, .37, .27, .38),
  ra = c(.31, .29, .11, .17, .22, .38),
  jc = c(.28, .36, .41, .31, .16, .02)
)
marker <- c(.68, .95, .86)
names_of <- c(unlist(lapply(names(substantive), function(f) paste0(f, seq_along(substantive[[f]])))), paste0("b", 1:3))
p <- length(names_of)
L <- matrix(0, p, 4, dimnames = list(names_of, c(names(substantive), "marker")))
row <- 0
for (k in seq_along(substantive)) for (i in seq_along(substantive[[k]])) {
  row <- row + 1
  L[row, k] <- substantive[[k]][i]
  L[row, 4] <- method[[k]][i]
}
L[p - 2:0, 4] <- marker
Phi <- diag(4)
Phi[1, 2] <- Phi[2, 1] <- .64
Phi[1, 3] <- Phi[3, 1] <- .59
Phi[2, 3] <- Phi[3, 2] <- .48
S <- L %*% Phi %*% t(L)
diag(S) <- 1
set.seed(2010)
X <- MASS::mvrnorm(148, rep(0, p), S, empirical = TRUE)
colnames(X) <- names_of
write.csv(round(X, 6), "public/examples/tests/williams-marker.csv", row.names = FALSE)
