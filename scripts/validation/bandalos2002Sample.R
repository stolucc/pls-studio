# The diagram samples of the Bandalos (2002) cards (cards/model.ts: bandalos2002-*): one sample of 400 from each
# generating model, continuous, every variable standardised, MASS::mvrnorm, seed 2002.
#   Model 1 (Figure 1, Study 1): F1 and F2 (r = .5) with 12 items each, F1 -> F3 .6, F2 -> F3 .4, disturbance .25;
#   F3 with 6 items; every loading .7 and every error variance .3 (unstandardised).
#   Model 2 (Figure 2, Study 2): Model 1 plus a secondary factor S (r = .3 with F1 and F2) loading .4 on items
#   1-6 and 13-18; S is left out of the estimated model.
# Also prints Study 2's population RMSEA of each analysis (items; two- and three-item parcels, distributed and
# isolated; twelve-item parcels), against Table 6 at N = 800: .054, .005, .089, .031, .112, .008.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/bandalos2002Sample.R
# Writes public/examples/montecarlo/bandalos2002-m1.csv, -m2.csv and the nine -cat<k>-type<t>.csv.
suppressPackageStartupMessages({ library(lavaan); library(MASS) })
sigma_of <- function(secondary) {
  L <- matrix(0, 30, 4)
  L[1:12, 1] <- .7; L[13:24, 2] <- .7; L[25:30, 3] <- .7
  if (secondary) L[c(1:6, 13:18), 4] <- .4
  Phi <- diag(4)
  Phi[1, 2] <- Phi[2, 1] <- .5
  Phi[3, 3] <- .6^2 + .4^2 + 2 * .6 * .4 * .5 + .25
  Phi[1, 3] <- Phi[3, 1] <- .6 + .4 * .5
  Phi[2, 3] <- Phi[3, 2] <- .4 + .6 * .5
  Phi[1, 4] <- Phi[4, 1] <- Phi[2, 4] <- Phi[4, 2] <- .3
  Phi[3, 4] <- Phi[4, 3] <- .6 * .3 + .4 * .3
  S <- L %*% Phi %*% t(L) + diag(.3, 30)
  nm <- paste0("y", 1:30)
  dimnames(S) <- list(nm, nm)
  cov2cor(S)
}
out <- "public/examples/montecarlo"
set.seed(2002)
for (m in 1:2) {
  S <- sigma_of(m == 2)
  d <- mvrnorm(400, rep(0, 30), S)
  d <- scale(d)
  write.csv(round(as.data.frame(d), 5), file.path(out, sprintf("bandalos2002-m%d.csv", m)), row.names = FALSE)
}

# Study 1's categorised samples (bandalos2002-cat<k>-type<t>.csv): the Model 1 sample's items y1-y24 cut at the
# card's thresholds (cards/model.ts BANDALOS_CUTS: the odd-numbered nearly normal, the even-numbered of the type),
# y25-y30 left continuous.
cuts <- list(
  `2` = list(c(0), c(1.5716), c(1.8602)),
  `3` = list(c(-1.1287, 1.1287), c(1.3004, 2.0395), c(1.6879, 2.0296)),
  `4` = list(c(-1.3526, 0, 1.3526), c(1.1053, 1.5802, 2.3925), c(1.4471, 1.9983, 2.4538))
)
m1 <- read.csv(file.path(out, "bandalos2002-m1.csv"))
for (k in c("2", "3", "4")) for (type in 1:3) {
  d <- m1
  for (j in 1:24) d[[j]] <- findInterval(m1[[j]], cuts[[k]][[if (j %% 2 == 1) 1 else type]]) + 1
  write.csv(d, file.path(out, sprintf("bandalos2002-cat%s-type%d.csv", k, type)), row.names = FALSE)
}

# Study 2: the population RMSEA of each analysis (parcels are item means)
S <- sigma_of(TRUE)
nm <- rownames(S)
rmsea_of <- function(groups) {
  W <- matrix(0, length(groups) + 6, 30)
  for (g in seq_along(groups)) W[g, groups[[g]]] <- 1 / length(groups[[g]])
  for (k in 1:6) W[length(groups) + k, 24 + k] <- 1
  pn <- c(paste0("p", seq_along(groups)), nm[25:30])
  Sp <- W %*% S %*% t(W)
  dimnames(Sp) <- list(pn, pn)
  k1 <- which(vapply(groups, function(g) all(g <= 12), TRUE))
  model <- paste0(
    "F1 =~ ", paste(pn[k1], collapse = " + "), "\nF2 =~ ", paste(pn[-c(k1, length(groups) + 1:6)], collapse = " + "),
    "\nF3 =~ ", paste(nm[25:30], collapse = " + "), "\nF3 ~ F1 + F2"
  )
  f <- sem(model, sample.cov = Sp, sample.nobs = 1e5)
  sqrt(max(2 * fitMeasures(f, "fmin"), 0) / fitMeasures(f, "df"))
}
analyses <- list(
  items = as.list(1:24),
  `2-item distributed` = c(lapply(1:6, function(i) c(i, i + 6)), lapply(13:18, function(i) c(i, i + 6))),
  `2-item isolated` = lapply(seq(1, 23, 2), function(i) c(i, i + 1)),
  `3-item distributed` = list(c(1, 2, 7), c(3, 8, 9), c(4, 5, 10), c(6, 11, 12), c(13, 14, 19), c(15, 20, 21), c(16, 17, 22), c(18, 23, 24)),
  `3-item isolated` = lapply(seq(1, 22, 3), function(i) i:(i + 2)),
  `12-item` = list(1:12, 13:24)
)
print(round(vapply(analyses, rmsea_of, 0), 4))
