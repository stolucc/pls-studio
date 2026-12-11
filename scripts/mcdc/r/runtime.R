# MC/DC for the R bridge (src/rengine/R), the counterpart of scripts/mcdc/plugin.mjs and runtime.mjs for the
# TypeScript code. scripts/mcdc/r/run.mjs gives the native-R test workers (src/rengine/nativeR.ts) a bridge
# directory of stubs: this file first, then one file per bridge file that calls mcdc_source() on the original, then
# hook.R. mcdc_source() parses the original and rewrites its decisions in memory before evaluating it, so the code
# that runs is the original's, with recording calls around the conditions (no deparsing, no copy of the code).
#
# A decision is the condition of an if or while, or an && / || expression outside one; its conditions are the
# operands under &&, || and ! (as in the TypeScript tool). Each evaluation is recorded as a string of the
# conditions ('1' true, '0' false, 'N' NA, '-' not evaluated: && and || short-circuit) and the outcome after a
# colon, in the format of scripts/mcdc/runtime.mjs, so scripts/mcdc/analyse.mjs and report.mjs read both.
#
# Code kept as text and run later through ps_run (the PS_*_FUNCTIONS vectors, also copied into the scripts the app
# shows) is rewritten by hook.R when the vector holds function definitions only; it is recorded under
# "<file>#<vector>", with lines counted within the vector. Other generated lines (the glue that sprintf writes per
# request) are not counted.

.mcdc <- new.env()
.mcdc$decisions <- list()
.mcdc$evaluations <- new.env()
.mcdc$dirty <- FALSE
.mcdc$origin <- list() # (the file that assigned each top-level name)
.mcdc$defined <- list() # (the rewritten PS_* vectors, by name)

.mcdcValue <- function(v) {
  v <- suppressWarnings(as.logical(v))
  if (length(v) == 0 || is.na(v[1])) "N" else if (v[1]) "1" else "0"
}

.mcdcB <- function(file, id, n) {
  r <- new.env(parent = emptyenv())
  r$key <- paste0(file, ":", id)
  r$values <- rep("-", n)
  r
}

.mcdcC <- function(r, k, v) {
  r$values[k] <- .mcdcValue(v)
  v
}

.mcdcE <- function(r, v) {
  force(v) # (the conditions are recorded while v is evaluated: R evaluates arguments lazily)
  s <- paste0(paste(r$values, collapse = ""), ":", .mcdcValue(v))
  seen <- .mcdc$evaluations[[r$key]]
  if (!(s %in% seen)) {
    .mcdc$evaluations[[r$key]] <- c(seen, s)
    .mcdc$dirty <- TRUE
  }
  v
}

.mcdcIsCall <- function(e, names) is.call(e) && is.name(e[[1]]) && as.character(e[[1]]) %in% names

.mcdcSource <- function(e) {
  s <- paste(deparse(e, width.cutoff = 500L), collapse = " ")
  if (nchar(s) > 200) paste0(substr(s, 1, 197), "...") else s
}

# Rewrites the decisions in one parsed file. `file` names it in the records (relative to the repository).
.mcdcRewrite <- function(exprs, srcrefs, file) {
  table <- list()
  add <- function(line, conditions, source, kinds) {
    table[[length(table) + 1]] <<- list(
      line = line, column = 0L, conditions = conditions, source = source, kinds = I(kinds)
    )
    length(table) - 1L
  }
  # (an empty argument, as in x[, 1], or NULL: left as it is; the slot is tested in place, since a variable bound to
  # an empty argument cannot be used)
  skip <- function(e, i) is.null(e[[i]]) || identical(e[[i]], quote(expr = ))

  # The decision `cond` (on `line`): its conditions replaced by recording calls, nested decisions rewritten too.
  decision <- function(cond, line) {
    id <- add(line, 0L, .mcdcSource(cond), character())
    var <- as.name(paste0(".mcdc", id))
    kinds <- character()
    leaves <- function(x) {
      if (.mcdcIsCall(x, c("&&", "||"))) {
        x[[2]] <- leaves(x[[2]])
        x[[3]] <- leaves(x[[3]])
        return(x)
      }
      if (.mcdcIsCall(x, c("!", "(")) && length(x) == 2) {
        x[[2]] <- leaves(x[[2]])
        return(x)
      }
      kinds <<- c(kinds, .mcdcSource(x))
      k <- length(kinds)
      as.call(list(as.name(".mcdcC"), var, k, walk(x, line)))
    }
    rewritten <- leaves(cond)
    table[[id + 1L]]$conditions <<- length(kinds)
    table[[id + 1L]]$kinds <<- I(kinds)
    call("{",
      call("<-", var, call(".mcdcB", file, id, length(kinds))),
      call(".mcdcE", var, rewritten)
    )
  }

  walk <- function(e, line) {
    if (!is.call(e)) return(e)
    # (code that is data, not run here: left as written)
    if (.mcdcIsCall(e, c("quote", "bquote", "expression", "substitute", "alist", "~"))) return(e)
    if (.mcdcIsCall(e, c("if", "while"))) {
      e[[2]] <- decision(e[[2]], line)
      for (i in seq_along(e)[-(1:2)]) if (!skip(e, i)) e[[i]] <- walk(e[[i]], line)
      return(e)
    }
    if (.mcdcIsCall(e, c("&&", "||"))) return(decision(e, line))
    if (.mcdcIsCall(e, "function")) {
      # (defaults of arguments are left alone, as in the TypeScript tool; a NULL body, function(p) NULL, too:
      # assigning NULL would delete it)
      if (!skip(e, 3)) e[[3]] <- walk(e[[3]], line)
      return(e)
    }
    if (.mcdcIsCall(e, "{")) {
      refs <- attr(e, "srcref")
      for (i in seq_along(e)[-1]) {
        at <- if (!is.null(refs) && length(refs) >= i) refs[[i]][1] else line
        if (!skip(e, i)) e[[i]] <- walk(e[[i]], at)
      }
      return(e)
    }
    for (i in seq_along(e)[-1]) if (!skip(e, i)) e[[i]] <- walk(e[[i]], line)
    e
  }

  out <- vector("list", length(exprs))
  for (i in seq_along(exprs)) {
    out[i] <- list(walk(exprs[[i]], if (length(srcrefs) >= i) srcrefs[[i]][1] else NA_integer_))
  }
  list(exprs = out, table = table)
}

# Sources `path` with its decisions recorded, under the name `file`.
mcdc_source <- function(path, file, envir = globalenv()) {
  exprs <- parse(path, keep.source = TRUE)
  r <- .mcdcRewrite(exprs, attr(exprs, "srcref"), file)
  .mcdc$decisions[[file]] <- r$table
  .mcdc$dirty <- TRUE
  for (e in r$exprs) {
    if (.mcdcIsCall(e, c("<-", "=")) && is.name(e[[2]])) .mcdc$origin[[as.character(e[[2]])]] <- file
    eval(e, envir)
  }
  invisible(NULL)
}

# Rewrites the code kept as text in `name` (a character vector of function definitions only; otherwise NULL is
# returned and the vector is left alone).
mcdc_text <- function(name, text) {
  exprs <- tryCatch(parse(text = text, keep.source = TRUE), error = function(e) NULL)
  if (!length(exprs)) return(NULL)
  defines <- vapply(exprs, function(e) {
    .mcdcIsCall(e, c("<-", "=")) && is.name(e[[2]]) && .mcdcIsCall(e[[3]], "function")
  }, TRUE)
  if (!all(defines)) return(NULL)
  file <- paste0(.mcdc$origin[[name]] %||% "src/rengine/R/?", "#", name)
  r <- .mcdcRewrite(exprs, attr(exprs, "srcref"), file)
  .mcdc$decisions[[file]] <- r$table
  .mcdc$dirty <- TRUE
  .mcdc$defined[[name]] <- list(text = text, exprs = r$exprs)
  invisible(file)
}

# Evaluates the rewritten definitions of `name` in `envir` (the line hook.R puts in place of the vector's text).
.mcdcDefine <- function(name, envir) {
  for (e in .mcdc$defined[[name]]$exprs) eval(e, envir)
  invisible(NULL)
}

# `lines` with each rewritten vector's text, where it appears whole, replaced by the line that defines it.
mcdc_lines <- function(lines) {
  lines <- as.character(lines)
  for (name in names(.mcdc$defined)) {
    text <- .mcdc$defined[[name]]$text
    n <- length(text)
    starts <- which(lines == text[1])
    for (at in rev(starts)) {
      if (at + n - 1 <= length(lines) && identical(lines[at:(at + n - 1)], text)) {
        lines <- c(
          lines[seq_len(at - 1)],
          sprintf(".mcdcDefine(\"%s\", environment())", name),
          lines[seq_along(lines) > at + n - 1]
        )
      }
    }
  }
  lines
}

# Writes this process's records (all decision tables, the evaluations seen) to MCDC_DIR when anything changed.
.mcdcName <- sprintf("r-%d-%s.json", Sys.getpid(), paste(sample(letters, 8, TRUE), collapse = ""))
mcdc_flush <- function() {
  dir <- Sys.getenv("MCDC_DIR")
  if (!nzchar(dir) || !.mcdc$dirty) return(invisible(FALSE))
  dir.create(dir, showWarnings = FALSE, recursive = TRUE)
  keys <- ls(.mcdc$evaluations, all.names = TRUE)
  out <- list(
    decisions = .mcdc$decisions,
    evaluations = setNames(lapply(keys, function(k) I(.mcdc$evaluations[[k]])), keys)
  )
  if (!length(keys)) out$evaluations <- structure(list(), names = character())
  tmp <- file.path(dir, paste0(.mcdcName, ".tmp"))
  writeLines(jsonlite::toJSON(out, auto_unbox = TRUE, null = "null"), tmp)
  file.rename(tmp, file.path(dir, .mcdcName))
  .mcdc$dirty <- FALSE
  invisible(TRUE)
}
