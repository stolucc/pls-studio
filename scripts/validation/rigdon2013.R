# Data and reference values for Rigdon (2013), "Partial least squares path modeling", in Hancock & Mueller (eds.),
# Structural Equation Modeling: A Second Course, 2nd ed., ch. 3: teamwork, respect, performance and job
# satisfaction, 13 five-point items, N = 315. The chapter prints the correlations, means and standard deviations
# (Table 3.2); public/examples/pls/rigdon2013-jobsat.csv holds 315 cases drawn so that these are the sample
# moments exactly (MASS::mvrnorm, empirical = TRUE). Every correlation-based result (PLS weights, loadings, paths,
# R2; the ML fit) is then that of the printed matrix.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/rigdon2013.R

suppressPackageStartupMessages(library(lavaan))
items <- c("Q6", "Q7", "Q8", "Q9", "Q5", "Q14", "Q15", "Q29", "Q30", "Q31", "Q17", "Q32", "Q33")
r_lower <- c(
  1,
  .578, 1,
  .424, .573, 1,
  .422, .606, .530, 1,
  .515, .581, .495, .467, 1,
  .281, .363, .253, .335, .428, 1,
  .398, .429, .352, .355, .539, .464, 1,
  .493, .455, .448, .295, .587, .365, .503, 1,
  .552, .535, .539, .418, .746, .368, .564, .718, 1,
  .494, .485, .635, .387, .592, .313, .449, .634, .676, 1,
  .443, .289, .345, .302, .346, .159, .409, .469, .412, .407, 1,
  .573, .483, .418, .340, .621, .301, .503, .525, .639, .533, .335, 1,
  .574, .418, .366, .359, .437, .322, .403, .486, .479, .450, .494, .531, 1
)
means <- c(3.502, 3.375, 2.717, 3.044, 3.305, 3.559, 3.559, 3.590, 3.127, 2.819, 3.032, 3.371, 3.949)
sds <- c(1.256, 1.118, 1.226, 1.157, 1.286, 1.042, 1.160, 1.187, 1.322, 1.353, 1.141, 1.282, 0.938)
S <- lav_cor2cov(lav_getcov(r_lower, names = items), sds)
set.seed(2013)
d <- as.data.frame(MASS::mvrnorm(315, means, S, empirical = TRUE))
write.csv(round(d, 6), "public/examples/pls/rigdon2013-jobsat.csv", row.names = FALSE)
