# Reference for RMSEA_D on the guided invariance card (Beribisky & Hancock 2024, EPM 84(4); Savalei, Brace &
# Fouladi 2024): RMSEA_D = sqrt(G (dchisq - ddf) / (ddf (N - G))) for a step's difference test, against the
# difference of the two models' RMSEAs.
#  1. The paper's population analysis: one factor, standardised loadings .5 in the reference group, the last loading
#     lower in the focal group, residual variances .75 in both (the variant that reproduces the paper's Table 2), two
#     equal groups; population RMSEA_D and dRMSEA from the metric model's misfit (the configural model fits exactly).
#  2. The example's data: p = 12, focal group's last loading .2, 5,000 cases per group drawn so that each group's
#     sample covariance matrix is the population's (MASS::mvrnorm, empirical = TRUE), the card's configural and
#     metric models fitted to the written file.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/rmseaD.R
# Writes public/examples/rmsead/beribisky-hancock.csv and src/engine/__fixtures__/rmsead/reference.json.

suppressPackageStartupMessages({
  library(lavaan)
  library(jsonlite)
})

population <- function(l) {
  S <- outer(l, l)
  diag(S) <- l^2 + 0.75
  S
}
one_factor <- function(y) paste("f =~", paste(y, collapse = " + "))
rmsea_d <- function(d, ddf, n, g) sqrt(max(0, g * (d - ddf) / (ddf * (n - g))))

# 1. Population values (with proxy n = 500 per group, as the paper: the population formula does not depend on n)
table2 <- list()
for (p in c(4, 8, 12)) for (last in c(.2, .4, .6, .8)) {
  y <- paste0("y", seq_len(p))
  S <- lapply(list(rep(.5, p), c(rep(.5, p - 1), last)), function(l) {
    s <- population(l)
    dimnames(s) <- list(y, y)
    s
  })
  n <- c(500, 500)
  conf <- cfa(one_factor(y), sample.cov = S, sample.nobs = n)
  met <- cfa(one_factor(y), sample.cov = S, sample.nobs = n, group.equal = "loadings")
  d <- fitMeasures(met, "chisq") - fitMeasures(conf, "chisq")
  ddf <- fitMeasures(met, "df") - fitMeasures(conf, "df")
  N <- sum(n)
  table2[[length(table2) + 1]] <- list(
    p = p, last = last,
    rmseaD = unname(sqrt(2 * d / (ddf * (N - 2)))),
    dRmsea = unname(sqrt(2 * d / (fitMeasures(met, "df") * (N - 2))))
  )
}

# 2. The example's data
p <- 12
y <- paste0("y", seq_len(p))
set.seed(20240801)
draw <- function(l, n) {
  x <- MASS::mvrnorm(n, rep(0, p), population(l), empirical = TRUE)
  colnames(x) <- y
  x
}
d <- rbind(
  data.frame(group = "reference", draw(rep(.5, p), 5000)),
  data.frame(group = "focal", draw(c(rep(.5, p - 1), .2), 5000))
)
for (v in y) d[[v]] <- round(d[[v]], 5)
dir.create("public/examples/rmsead", showWarnings = FALSE)
write.csv(d, "public/examples/rmsead/beribisky-hancock.csv", row.names = FALSE)
d <- read.csv("public/examples/rmsead/beribisky-hancock.csv")
conf <- cfa(one_factor(y), data = d, group = "group")
met <- cfa(one_factor(y), data = d, group = "group", group.equal = "loadings")
lrt <- lavTestLRT(conf, met)
fm <- function(f) as.list(fitMeasures(f, c("chisq", "df", "rmsea", "cfi")))
example <- list(
  n = as.list(table(d$group)[c("reference", "focal")]),
  configural = fm(conf), metric = fm(met),
  chisqDiff = lrt[2, "Chisq diff"], dfDiff = lrt[2, "Df diff"],
  rmseaChange = fitMeasures(met, "rmsea") - fitMeasures(conf, "rmsea"),
  rmseaD = rmsea_d(lrt[2, "Chisq diff"], lrt[2, "Df diff"], nrow(d), 2)
)

dir.create("src/engine/__fixtures__/rmsead", showWarnings = FALSE)
out <- list(
  generated = format(Sys.time(), "%Y-%m-%d %H:%M:%S"),
  R = R.version.string,
  lavaan = as.character(packageVersion("lavaan")),
  # Beribisky & Hancock (2024), Table 2, pattern 1 (only the last loading noninvariant), 1:1: as printed
  printed = list(
    list(p = 4, last = .2, rmseaD = .086, dRmsea = .056),
    list(p = 4, last = .4, rmseaD = .027, dRmsea = .018),
    list(p = 4, last = .6, rmseaD = .025, dRmsea = .016),
    list(p = 4, last = .8, rmseaD = .068, dRmsea = .044),
    list(p = 8, last = .2, rmseaD = .073, dRmsea = .028),
    list(p = 8, last = .4, rmseaD = .024, dRmsea = .009),
    list(p = 8, last = .6, rmseaD = .023, dRmsea = .009),
    list(p = 8, last = .8, rmseaD = .067, dRmsea = .026),
    list(p = 12, last = .2, rmseaD = .063, dRmsea = .019),
    list(p = 12, last = .4, rmseaD = .021, dRmsea = .006),
    list(p = 12, last = .6, rmseaD = .020, dRmsea = .006),
    list(p = 12, last = .8, rmseaD = .060, dRmsea = .018)
  ),
  population = table2,
  example = example
)
write_json(out, "src/engine/__fixtures__/rmsead/reference.json", digits = NA, auto_unbox = TRUE, pretty = TRUE)
for (r in table2) cat(sprintf("p=%2d last=%.1f  RMSEA_D %.3f  dRMSEA %.3f\n", r$p, r$last, r$rmseaD, r$dRmsea))
str(example)
