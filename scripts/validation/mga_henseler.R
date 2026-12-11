# Reference for the Henseler PLS-MGA p-values of the group comparison card: two simulated groups whose structural
# path differs (0.2 vs 0.7, n = 200 each), the grouping column coded 0/1 (a recoded text column), and cSEM's
# testMGD (Henseler) one-sided P_value and Decision on them, with the app's estimation options.
#   R_LIBS=/path/to/lib Rscript scripts/validation/mga_henseler.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(cSEM)
})
set.seed(4)
sim <- function(n, b) {
  x <- rnorm(n)
  y <- b * x + rnorm(n, 0, sqrt(1 - b^2))
  e <- function() rnorm(n, 0, 0.5)
  data.frame(x1 = x + e(), x2 = x + e(), x3 = x + e(), y1 = y + e(), y2 = y + e(), y3 = y + e())
}
d <- rbind(cbind(sim(200, 0.2), g = 0), cbind(sim(200, 0.7), g = 1))
d[, 1:6] <- round(d[, 1:6], 4)
model <- "X =~ x1 + x2 + x3\nY =~ y1 + y2 + y3\nY ~ X"
fit <- csem(
  d, model,
  .id = "g", .PLS_weight_scheme_inner = "path", .disattenuate = FALSE, .tolerance = 1e-7, .iter_max = 300
)
mga <- testMGD(fit, .approach_mgd = c("Henseler", "Chin"), .R_permutation = 199, .R_bootstrap = 199, .seed = 1, .verbose = FALSE)
p <- mga$Henseler$P_value$none[[1]]
decision <- mga$Henseler$Decision$none[["5%"]][[1]]
out <- list(
  versions = list(cSEM = as.character(packageVersion("cSEM")), R = as.character(getRversion())),
  data = list(names = names(d), cols = unname(lapply(d, unname))),
  henseler = list(path = "Y ~ X", oneSided = unname(p[["Y ~ X"]]), equal = unname(decision[["Y ~ X"]])),
  chin = unname(mga$Chin$P_value$none[[1]][["Y ~ X"]])
)
write(toJSON(out, auto_unbox = TRUE, digits = NA), "src/engine/__fixtures__/plsx/mga_henseler.json")
cat("written: one-sided p", out$henseler$oneSided, "equality kept:", out$henseler$equal, "\n")
