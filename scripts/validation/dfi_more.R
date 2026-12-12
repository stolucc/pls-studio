# Native references for the Dynamic fit cutoffs card's nnorOne (src/examples/cards/dfi.ts, dynamic-example-nnorone): the
# help page's lavaan-object example (?nnorOne: the one-factor model of X5 to X9 on its Example data, 500 replications,
# MLR, the package's fixed seeds) run in desktop R as scripts/validation/dfi.R runs the others (lavaan's test named in
# the call). Writes src/engine/__fixtures__/dfi/more.json, which cards/dfi.webr.test.ts reads beside reference.json.
#   R_LIBS_USER=~/.pls-studio-helper/library Rscript scripts/validation/dfi_more.R
suppressPackageStartupMessages({
  library(lavaan)
  library(dynamic)
  library(jsonlite)
})
tab <- function(m) {
  m <- if (is.data.frame(m)) as.matrix(m) else as.matrix(unclass(m))
  list(
    rows = I(rownames(m)),
    columns = I(trimws(colnames(m))),
    cells = lapply(seq_len(nrow(m)), function(i) I(unname(ifelse(is.na(m[i, ]), "", as.character(m[i, ])))))
  )
}
out <- list()
timing <- list()
run <- function(id, expr) {
  t0 <- Sys.time()
  r <- unclass(expr)
  timing[[id]] <<- as.numeric(Sys.time() - t0, units = "secs")
  cat(id, round(timing[[id]], 1), "s\n")
  out[[id]] <<- list(
    fn = class(expr),
    cutoffs = if (!is.null(r$cutoffs)) tab(r$cutoffs),
    fit = if (!is.null(r$fit)) tab(r$fit),
    equiv = if (!is.null(r$rmsea)) list(rmsea = r$rmsea, cfi = r$cfi, rmseaBins = I(c(r$eo_r, r$ct_r, r$ft_r, r$mf_r, r$pf_r)), cfiBins = I(c(r$pf_c, r$mf_c, r$ft_c, r$ct_c, r$eo_c))),
    dataNames = I(as.character(names(if (!is.null(r$indices)) r$indices else r$data))),
    dataRows = if (is.null(r$data) && is.null(r$indices)) 0L else nrow(if (!is.null(r$indices)) r$indices else r$data)
  )
}
run(
  "dynamic-example-nnorone",
  nnorOne(cfa("F1=~X5+ X6 + X7 + X8 + X9", data = Example, test = "standard"), data = Example)
)
# The card's options beyond the help pages' calls (the R MC/DC map showed them never compared): a simulation
# estimator other than the function's default (catOne with ULSMV; cfaOne and cfaHB refuse MLR, the card too), and DDDFI on the data's own distribution (scale = "nonnormal")
# with mean absolute discrepancies of one's own choice. 100 replications each, as the card is set to run them.
hs3 <- "F1 =~ x1 + x2 + x3\nF2 =~ x4 + x5 + x6\nF3 =~ x7 + x8 + x9"
run("dynamic-example-catone-ulsmv", catOne(cfa("F1=~X5+ X6 + X7 + X8 + X9", data = Example, ordered = TRUE), reps = 100, estimator = "ULSMV"))
run(
  "dynamic-holzinger-dddfi-nonnormal",
  DDDFI(cfa(hs3, data = Holzinger, test = "standard"), data = Holzinger, scale = "nonnormal", reps = 100, MAD = c(0.04, 0.07))
)
writeLines(
  toJSON(
    list(generated = format(Sys.time()), R = R.version.string, dynamic = as.character(packageVersion("dynamic")), lavaan = as.character(packageVersion("lavaan")), seconds = timing, examples = out),
    auto_unbox = TRUE,
    pretty = TRUE,
    null = "null",
    na = "null"
  ),
  "src/engine/__fixtures__/dfi/more.json"
)
