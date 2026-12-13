# Partial $ matches in the bridge's own code. R's `$` matches a name partially (bal$Balance returning
# bal$Balance.Across.Subclass when there is no Balance); warnPartialMatchDollar warns of each, with the call that
# matched. Run every request of a JSON-lines file (lines as in scripts/security/corpus.jsonl) through its bridge
# function and print, one per line, each matched call whose text is in src/rengine/R: those are ours to fix with
# [[ ]]. Matches inside packages (mice's qr$coef, ...) are not printed.
#   Rscript scripts/mcdc/r/partial-dollar.R <requests.jsonl>

suppressMessages(library(jsonlite))
args <- commandArgs(TRUE)
bridge_dir <- Sys.getenv("PS_BRIDGE_DIR", "src/rengine/R")
for (f in sort(list.files(bridge_dir, "\\.R$", full.names = TRUE))) sys.source(f, envir = globalenv())
ours <- paste(unlist(lapply(list.files(bridge_dir, "\\.R$", full.names = TRUE), readLines)), collapse = "\n")
ours <- gsub("\\\\\"", "\"", ours) # (generated script lines are R strings with escaped quotes)

#' Whether a call's text is in the bridge's sources, as a whole expression (ci$perc, not the start of ci$percentile).
in_ours <- function(code) {
  grepl(paste0("(^|[^A-Za-z0-9._])", gsub("([][{}()+*^$|\\\\?.])", "\\\\\\1", code), "($|[^A-Za-z0-9._])"), ours)
}

options(warnPartialMatchDollar = TRUE)
found <- character(0)
for (line in readLines(args[1])) {
  d <- fromJSON(line, simplifyVector = FALSE)
  fn <- sub("\\(req\\)$", "", d$call)
  set.seed(1)
  withCallingHandlers(
    tryCatch(invisible(capture.output(get(fn)(d$req))), error = function(e) NULL),
    warning = function(w) {
      m <- conditionMessage(w)
      if (!grepl("partial match of", m)) return()
      code <- paste(deparse(conditionCall(w), width.cutoff = 500L), collapse = " ")
      if (in_ours(code)) found <<- union(found, sprintf("%s: %s (%s)", fn, code, m))
      invokeRestart("muffleWarning")
    }
  )
}
writeLines(found)
