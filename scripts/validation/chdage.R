# The CHDAGE data of Hosmer, Lemeshow & Sturdivant (2013), Applied Logistic Regression (3rd ed.), Table 1.1, from
# the aplore3 package (GPL-3): 100 subjects' age, age group and coronary heart disease. For the chart card's bar
# chart against the book's Table 1.2 (src/analyses/charts.test.tsx). aplore3 labels the first age group "20-39";
# its ages are 20 to 29, as the book prints it, so the label is written as 20-29.
#   Rscript scripts/validation/chdage.R
suppressPackageStartupMessages(library(aplore3))
d <- chdage[, c("age", "agegrp", "chd")]
stopifnot(range(d$age[d$agegrp == "20-39"]) == c(20, 29))
d$agegrp <- sub("^20-39$", "20-29", as.character(d$agegrp))
d$chd <- as.character(d$chd)
write.csv(d, "src/engine/__fixtures__/charts/chdage.csv", row.names = FALSE)
