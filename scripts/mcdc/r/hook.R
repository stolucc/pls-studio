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
