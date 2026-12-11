# Reference for the ROC card's comparisons when the user's direction differs from what pROC's "auto" picks (pROC's
# aSAH data): the comparison curves take the main curve's direction. With direction ">" chosen for s100b (low values
# marking poor outcomes; its AUC is then below 0.5), the paired comparison with wfns and the unpaired comparison of
# the sexes use ">" for every curve; "auto" would pick "<" for them and report AUCs above 0.5.
#   R_LIBS=/path/to/lib Rscript scripts/validation/roc_direction.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(pROC)
})
data(aSAH)
lv <- c("Good", "Poor")
main <- roc(aSAH$outcome, aSAH$s100b, levels = lv, direction = ">", quiet = TRUE)
wfns <- roc(aSAH$outcome, as.numeric(aSAH$wfns), levels = lv, direction = ">", quiet = TRUE)
paired <- roc.test(main, wfns, method = "delong", paired = TRUE)
male <- aSAH$gender == "Male"
r_male <- roc(aSAH$outcome[male], aSAH$s100b[male], levels = lv, direction = ">", quiet = TRUE)
r_female <- roc(aSAH$outcome[!male], aSAH$s100b[!male], levels = lv, direction = ">", quiet = TRUE)
unpaired <- roc.test(r_male, r_female, method = "delong", paired = FALSE)
auto_dirs <- c(
  roc(aSAH$outcome, as.numeric(aSAH$wfns), levels = lv, quiet = TRUE)$direction,
  roc(aSAH$outcome[male], aSAH$s100b[male], levels = lv, quiet = TRUE)$direction,
  roc(aSAH$outcome[!male], aSAH$s100b[!male], levels = lv, quiet = TRUE)$direction
)
ref <- list(
  pROC = as.character(packageVersion("pROC")),
  paired = list(
    statistic = unname(paired$statistic),
    p = paired$p.value,
    aucs = unname(as.numeric(paired$estimate))
  ),
  autoDirections = auto_dirs,
  unpaired = list(
    statistic = unname(unpaired$statistic),
    df = unname(unpaired$parameter),
    p = unpaired$p.value,
    aucs = unname(as.numeric(unpaired$estimate))
  )
)
write(toJSON(ref, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/roc/direction.json")
cat("written\n")
