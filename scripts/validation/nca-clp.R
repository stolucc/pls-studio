# Reference results for the NCA card's C-LP ceiling, theoretical scope and bottleneck units from the NCA package
# (Dul), on its own examples: nca.example (individualism and risk taking for innovation performance, with and
# without Japan, row 14) and nca.example2 (48 buyer-supplier relations, innovation and three conditions). For each, with the
# empirical scope and with a theoretical one: the C-LP effect size, slope and intercept, and the bottleneck tables
# of the three ceilings for every combination of X and Y units (percentage.range, percentage.max, actual,
# percentile), with 10 steps and with chosen levels. No permutation test, so any NCA 5 version gives the same.
#   R_LIBS=/path/to/lib Rscript scripts/validation/nca-clp.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(NCA)
})
data(nca.example)
data(nca.example2)
units <- c("percentage.range", "percentage.max", "actual", "percentile")
cases <- list(
  list(name = "nca.example", data = nca.example, x = 1:2, y = 3, exclude = integer(0), scope = c(0, 100, 0, 250)),
  list(name = "nca.example without Japan", data = nca.example, x = 1:2, y = 3, exclude = 14L, scope = c(6, 91, 0, 258)),
  list(name = "nca.example2", data = nca.example2, x = 2:4, y = 1, exclude = integer(0), scope = c(1, 7, 1, 7))
)
num <- function(v) if (is.null(v)) NA else as.numeric(v)
runs <- list()
for (cs in cases) {
  d <- if (length(cs$exclude)) cs$data[-cs$exclude, ] else cs$data
  for (theo in list(NULL, cs$scope)) {
    ys <- d[[cs$y]]
    step_sets <- list(
      list(unit = NA, steps = 10),
      list(unit = "percentage", steps = c(0, 25, 50, 85, 90, 95)),
      list(unit = "actual", steps = unname(round(quantile(ys, c(0.1, 0.5, 0.9)), 2)))
    )
    for (bx in units) for (by in units) for (st in step_sets) {
      if (!is.na(st$unit) && (st$unit == "actual") != (by == "actual")) next
      m <- suppressWarnings(nca_analysis(d, cs$x, cs$y, ceilings = c("ce_fdh", "cr_fdh", "c_lp"), scope = theo,
        bottleneck.x = bx, bottleneck.y = by, steps = st$steps))
      runs[[length(runs) + 1]] <- list(
        data = cs$name, outcome = names(d)[cs$y], exclude = cs$exclude, scope = theo, bottleneckX = bx, bottleneckY = by, steps = st$steps,
        y = as.numeric(as.character(m$bottlenecks$c_lp[[1]])),
        conditions = lapply(seq_along(cs$x), function(j) {
          p <- m$summaries[[j]]$params
          list(
            x = names(d)[cs$x[j]],
            ce = num(p[["Effect size", "ce_fdh"]]),
            cr = num(p[["Effect size", "cr_fdh"]]),
            lp = num(p[["Effect size", "c_lp"]]),
            lpSlope = num(p[["Slope", "c_lp"]]),
            lpIntercept = num(p[["Intercept", "c_lp"]]),
            bottleneck = lapply(c(ce_fdh = "ce_fdh", cr_fdh = "cr_fdh", c_lp = "c_lp"), function(cl) {
              trimws(as.character(m$bottlenecks[[cl]][[j + 1]]))
            })
          )
        })
      )
    }
  }
}
write.csv(nca.example2, "public/examples/nca/nca_example2.csv", row.names = FALSE)
out <- list(version = as.character(packageVersion("NCA")), runs = runs)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = FALSE, null = "null"), "src/engine/__fixtures__/nca/clp.json")
cat("written", length(runs), "runs; licence", packageDescription("NCA")$License, "\n")
