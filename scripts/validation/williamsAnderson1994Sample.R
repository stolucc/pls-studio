# Data for the Williams & Anderson (1994) example (cards/validity.ts: williams-anderson-measured): their MBA-employee
# study (Journal of Applied Psychology 79(3), N = 232) published the means, standard deviations and correlations of its
# 16 indicators (Table 1): job satisfaction, organizational commitment, leader-contingent reward behavior and job
# complexity (three each), positive and negative emotionality (two each). MASS::mvrnorm with empirical = TRUE makes
# the sample means and covariance matrix exactly those of Table 1 (seed 1994).
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/williamsAnderson1994Sample.R
# Writes public/examples/tests/williams-anderson-1994.csv.

low <- c(
  .77,
  .61, .67,
  .32, .43, .36,
  .38, .50, .42, .79,
  .48, .60, .46, .70, .80,
  .37, .37, .31, .35, .39, .40,
  .39, .35, .36, .32, .36, .35, .86,
  .33, .33, .28, .30, .35, .36, .89, .85,
  .57, .57, .51, .25, .32, .35, .36, .39, .33,
  .55, .57, .43, .26, .33, .40, .34, .34, .33, .64,
  .42, .39, .30, .17, .22, .30, .18, .19, .20, .64, .53,
  .24, .25, .15, .12, .08, .16, .11, .17, .14, .20, .19, .20,
  .25, .27, .20, .08, .04, .17, .10, .14, .11, .19, .21, .18, .66,
  -.19, -.12, -.19, -.02, -.05, -.13, -.07, -.12, -.07, -.15, -.17, -.10, -.21, -.25,
  -.21, -.18, -.20, .03, .05, -.08, -.01, -.07, -.02, -.13, -.14, -.09, -.28, -.25, .63
)
m <- c(7.18, 9.84, 18.93, 12.80, 13.94, 8.91, 16.49, 13.27, 12.78, 10.44, 10.74, 11.47, 7.22, 6.54, 2.48, 2.29)
sd <- c(1.79, 2.47, 4.54, 3.99, 4.14, 3.31, 6.57, 4.66, 4.71, 2.42, 2.26, 2.34, 1.97, 2.28, 1.92, 1.76)
nm <- c(paste0("sat", 1:3), paste0("com", 1:3), paste0("lcr", 1:3), paste0("jc", 1:3), "posemo1", "posemo2", "negemo1", "negemo2")
R <- diag(16)
R[upper.tri(R)] <- 0
R[lower.tri(R)] <- 0
k <- 1
for (i in 2:16) for (j in 1:(i - 1)) {
  R[i, j] <- low[k]
  R[j, i] <- low[k]
  k <- k + 1
}
S <- diag(sd) %*% R %*% diag(sd)
set.seed(1994)
X <- MASS::mvrnorm(232, m, S, empirical = TRUE)
colnames(X) <- nm
write.csv(round(X, 6), "public/examples/tests/williams-anderson-1994.csv", row.names = FALSE)
