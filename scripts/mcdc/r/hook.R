# Last file of the MC/DC bridge directory (scripts/mcdc/r/run.mjs). The code kept as text (PS_* vectors of function
# definitions) is rewritten, and ps_run (common.R) evaluates the rewritten definitions in its place; every request
# the worker answers goes through ps_call (common.R), so the records are written after each one (a worker is
# stopped without warning when its tests finish, which leaves no exit handler time to run).
local({
  for (name in grep("^PS_[A-Z0-9_]+$", ls(globalenv()), value = TRUE)) {
    v <- get(name, envir = globalenv())
    if (is.character(v) && length(v) > 1) mcdc_text(name, v)
  }
  run <- ps_run
  ps_run <<- function(lines, inputs) run(mcdc_lines(lines), inputs)
  call <- ps_call
  ps_call <<- function(...) {
    on.exit(mcdc_flush())
    call(...)
  }
})

# MCDC_PARTIAL_LOG=<file> (run.mjs --partial): R warns of every partial match of a name by $ (r$p finding r$peers
# when there is no p), and each warning is logged with the functions on the call stack instead of reaching the
# result. Every warning the bridge keeps passes ps_irrelevant (common.R), so the log is complete.
local({
  log <- Sys.getenv("MCDC_PARTIAL_LOG")
  if (!nzchar(log)) return(invisible(NULL))
  options(warnPartialMatchDollar = TRUE)
  irrelevant <- ps_irrelevant
  ps_irrelevant <<- function(m) {
    if (!any(grepl("partial match of", m))) return(irrelevant(m))
    calls <- vapply(sys.calls(), function(c) if (is.name(c[[1]])) as.character(c[[1]]) else "", "")
    calls <- calls[grepl("^(ps_|nca_|qml_|[a-z]+_)", calls) & !grepl("^(ps_irrelevant|ps_run|ps_call|mcdc)", calls)]
    cat(sprintf("%s\t%s\n", m[1], paste(tail(calls, 4), collapse = " > ")), file = log, append = TRUE)
    TRUE
  }
})
