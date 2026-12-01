# Data for the multitrait-multimethod examples (cards/validity.ts): cases drawn so that their covariance matrix is
# the published one exactly (MASS::mvrnorm, empirical = TRUE; means 0), so every covariance-based fit reproduces
# the published analysis of that matrix.
#  - brown-cluster-a.csv: Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., Table 6.1:
#    Paranoid, Schizotypal and Schizoid personality disorder, each by a self-report inventory (I), a clinical
#    interview (C) and observer ratings (O), N = 500 (the correlations and standard deviations).
#  - green-mood.csv: Green, Goldman & Salovey (1993), Table 7, as printed in Brown (2015), Figure 6.3: Happy and Sad
#    mood by an adjective checklist (ACL), agree-disagree items (AD), self-description (DESC) and a semantic
#    differential Likert scale (LKRT), N = 304 (correlations).
#  - eid-sun.csv: Eid (2000), Psychometrika 65(2), Table 3: sun-seeking behaviour and intention, each by a suntan,
#    a sun-avoidance (recoded) and a sunbathing item, N = 515 (covariances, two decimals).
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/mtmmSamples.R

suppressPackageStartupMessages(library(lavaan))
write_sample <- function(S, n, file, seed) {
  set.seed(seed)
  d <- as.data.frame(MASS::mvrnorm(n, rep(0, ncol(S)), S, empirical = TRUE))
  write.csv(round(d, 6), file.path("public/examples/mtmm", file), row.names = FALSE)
}

brown <- c("PARI", "SZTI", "SZDI", "PARC", "SZTC", "SZDC", "PARO", "SZTO", "SZDO")
brown_r <- c(
  1,
  .290, 1,
  .372, .478, 1,
  .587, .238, .209, 1,
  .201, .586, .126, .213, 1,
  .218, .281, .681, .195, .096, 1,
  .557, .228, .195, .664, .242, .232, 1,
  .196, .644, .146, .261, .641, .248, .383, 1,
  .219, .241, .676, .290, .168, .749, .361, .342, 1
)
brown_sd <- c(3.61, 3.66, 3.59, 2.94, 3.03, 2.85, 2.22, 2.42, 2.04)
write_sample(lav_cor2cov(lav_getcov(brown_r, names = brown), brown_sd), 500, "brown-cluster-a.csv", 2015)

green <- c("HACL", "HAD", "HDESC", "HLKRT", "SACL", "SAD", "SDESC", "SLKRT")
green_r <- c(
  1,
  .60, 1,
  .59, .69, 1,
  .59, .67, .74, 1,
  -.10, -.46, -.53, -.50, 1,
  -.44, -.53, -.63, -.64, .68, 1,
  -.44, -.48, -.59, -.59, .52, .60, 1,
  -.47, -.59, -.65, -.66, .60, .69, .61, 1
)
write_sample(lav_getcov(green_r, names = green), 304, "green-mood.csv", 1993)

eid <- c("beh_suntan", "beh_avoidance", "beh_sunbathing", "int_suntan", "int_avoidance", "int_sunbathing")
eid_s <- c(
  1.08,
  .35, .80,
  .70, .36, .95,
  .72, .33, .57, .92,
  .37, .51, .37, .40, .94,
  .62, .38, .68, .64, .42, .90
)
write_sample(lav_getcov(eid_s, names = eid), 515, "eid-sun.csv", 2000)
