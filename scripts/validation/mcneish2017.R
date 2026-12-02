# Reference for McNeish, Stapleton & Silverman's (2017) religious attendance example (packages.ts:
# mcneish2017-religion-gee; src/examples/mcneish2017.webr.test.ts): the data as the app opens them (the test cache's
# merged CSV, npm run data:fetch, with the same grand-mean centring), fitted natively as the cards call R:
# glm(binomial) with sandwich::vcovCL(cluster = ~COUNTRY) (its default HC1).
#   R_LIBS_USER=~/.pls-studio-helper/library Rscript scripts/validation/mcneish2017.R
suppressPackageStartupMessages({
  library(sandwich)
  library(jsonlite)
})
d <- read.csv(".cache/snijders/religion.csv")
for (v in c("educationallevel", "gini", "tertiaryschoolenrollment", "urbanization")) {
  d[[paste0(v, "_c")]] <- d[[v]] - mean(d[[v]])
}
rhs <- paste(
  "FEMALE + gini_c + tertiaryschoolenrollment_c + urbanization_c + educationallevel_c + income",
  "+ SINGLE + DIVORCED + widowed + FEMALE:gini_c + FEMALE:educationallevel_c"
)
f <- as.formula(paste("religiousattendance ~", rhs))
g <- glm(f, binomial, d)
se <- sqrt(diag(vcovCL(g, cluster = ~COUNTRY)))
naive <- sqrt(diag(vcov(g)))
gee <- lapply(names(coef(g)), function(k) list(term = k, est = unname(coef(g)[k]), se = unname(se[k]), naive = unname(naive[k])))
out <- list(
  n = nrow(d), clusters = length(unique(d$COUNTRY)),
  gee = gee,
  versions = list(
    R = R.version.string, sandwich = as.character(packageVersion("sandwich"))
  )
)
dir.create("src/engine/__fixtures__/mcneish2017", showWarnings = FALSE)
writeLines(
  toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE),
  "src/engine/__fixtures__/mcneish2017/reference.json"
)
cat("written\n")
