# Reference for the chart card's box plots and bar charts (src/analyses/charts.test.tsx): R's airquality, Ozone by
# Month (37 missing values; outliers in some months). Box plot: quartiles by quantile(type = 7) (R's default), Tukey
# whiskers at the most extreme values within 1.5 IQR of the quartiles, the values beyond them; bar chart: table().
# The descriptives card's plots: the kernel density (Gaussian kernel, bw.nrd0, evaluated exactly at density()'s
# range ends and in between) and the normal Q-Q plot (qqnorm's ppoints, qqline's quartile line) of Ozone.
#   Rscript scripts/validation/charts.R
suppressPackageStartupMessages(library(jsonlite))
d <- airquality[, c("Ozone", "Month")]
write.csv(d, "src/engine/__fixtures__/charts/airquality.csv", row.names = FALSE, na = "")
box <- lapply(split(d$Ozone, d$Month), function(x) {
  x <- sort(x[!is.na(x)])
  q <- unname(quantile(x, c(0.25, 0.5, 0.75), type = 7))
  f <- 1.5 * (q[3] - q[1])
  inside <- x[x >= q[1] - f & x <= q[3] + f]
  list(
    n = length(x),
    q1 = q[1],
    median = q[2],
    q3 = q[3],
    lo = min(inside),
    hi = max(inside),
    outliers = x[x < q[1] - f | x > q[3] + f]
  )
})
tab <- table(d$Month)
# Kernel density: density()'s bandwidth and range, the estimate evaluated exactly (density() bins the data).
oz <- d$Ozone[!is.na(d$Ozone)]
bw <- bw.nrd0(oz)
grid <- seq(min(oz) - 3 * bw, max(oz) + 3 * bw, length.out = 128)
kde <- vapply(grid, function(t) mean(dnorm((t - oz) / bw)) / bw, 0)
qq <- qqnorm(oz, plot.it = FALSE)
q <- quantile(oz, c(0.25, 0.75), names = FALSE)
z <- qnorm(c(0.25, 0.75))
slope <- diff(q) / diff(z)
small <- oz[1:8]
density_ref <- list(bw = bw, x = grid, y = kde)
qq_ref <- list(
  theoretical = sort(qq$x),
  sample = sort(qq$y),
  slope = slope,
  intercept = q[1] - slope * z[1],
  small = sort(qqnorm(small, plot.it = FALSE)$x)
)
# R's documented examples (the package-example status, src/validation/packageChecked.ts):
#   ?hist: hist(islands); also faithful's eruptions (?faithful), precip, rivers, the Ozone column and a sample
#     with values on the breaks: breaks and counts of hist(plot = FALSE), and the pretty() breaks behind them.
#   ?boxplot: boxplot(count ~ spray, data = InsectSprays) and boxplot(decrease ~ treatment, data = OrchardSprays):
#     the five statistics and the outliers per group (Tukey's hinges), with the type-7 quartiles for comparison.
#   ?table: with(warpbreaks, table(tension)) and table(state.region): the bar chart's counts.
hists <- list(
  islands = unname(islands),
  eruptions = faithful$eruptions,
  precip = unname(precip),
  rivers = rivers,
  ozone = oz,
  edges = c(1, 2, 2, 3, 3, 3, 4, 4, 5, 6, 6, 6)
)
hist_ref <- lapply(hists, function(x) {
  h <- hist(x, plot = FALSE)
  list(x = x, breaks = h$breaks, counts = h$counts)
})
pretty_cases <- list(c(0, 1, 5), c(1.6, 5.1, 10), c(12, 16988, 7), c(-3.2, 7.9, 6), c(0.001, 0.0093, 4), c(5, 5, 3), c(-47, -3, 5))
pretty_ref <- lapply(pretty_cases, function(z) list(lo = z[1], hi = z[2], n = z[3], breaks = pretty(z[1:2], n = z[3], min.n = 1)))
box_ref <- function(y, g) lapply(split(y, g), function(x) {
  b <- boxplot.stats(x)
  q <- unname(quantile(x, c(0.25, 0.75), type = 7))
  list(x = x, stats = b$stats, out = b$out, q7 = q)
})
boxes <- list(
  insect = box_ref(InsectSprays$count, InsectSprays$spray),
  orchard = box_ref(OrchardSprays$decrease, OrchardSprays$treatment)
)
bars <- list(
  tension = list(x = as.character(warpbreaks$tension), counts = as.list(table(warpbreaks$tension))),
  region = list(x = as.character(state.region), counts = as.list(table(state.region)))
)
out <- list(density = density_ref, qq = qq_ref, box = box, counts = as.list(setNames(as.integer(tab), names(tab))), hist = hist_ref, pretty = pretty_ref, boxes = boxes, bars = bars, versions = list(R = R.version.string))
writeLines(toJSON(out, auto_unbox = FALSE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/charts/reference.json")
cat("written\n")
