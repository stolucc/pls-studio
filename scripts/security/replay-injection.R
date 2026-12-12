# Injection check for the R bridge (src/rengine/R). Bridge functions write R
# code that contains values from the request (column, construct and group
# names, options, numbers). Requests can come from imported or shared project
# files, and with the desktop helper (helper/) that code runs in the user's
# own R, so no request value may ever become R code.
#
# This script replays recorded bridge calls (from the webR tests:
#   PS_RECORD_REQUESTS=calls.jsonl WEBR_TESTS=1 npx vitest run webr.test)
# with every string and number of the request replaced, one at a time, by a
# payload that breaks out of any quoting and calls PWNED_CANARY(). For every
# variant it checks the code the bridge generates, both the exported script
# (export = TRUE) and the code it would run (ps_run, replaced by a stub that
# only parses): the code must parse, and PWNED_CANARY must not appear in it
# as code (inside a string it is harmless). Nothing is executed.
#
# Options a recorded request leaves out (at their defaults) are checked too:
# every field the function reads from the request (req$x, req$x$y, and through
# a variable, x <- req$x; x$y), when the request does not carry it, is added
# as a payload string, a vector of payload strings and a payload number.
#
# Strings a package evaluates later are not code in the script: model syntax
# handed to lavaan (which evaluates c() / start() modifiers and turns
# constraints into R functions) is a string input of ps_run. So every
# string is also replaced by model
# syntax that calls PWNED_CANARY in modifiers and constraints; that payload
# must never reach a string input of ps_run, which is how the bridges hand
# text to a package (a bridge that takes model syntax must refuse it, as
# ps_growth does; the exported script embeds the same inputs).
#
#   R_LIBS=<lib with the packages> Rscript scripts/security/replay-injection.R calls.jsonl [max per function] [function regex]

suppressPackageStartupMessages(library(jsonlite))
`%||%` <- function(a, b) if (is.null(a)) b else a
args <- commandArgs(trailingOnly = TRUE)
max_per_fn <- if (length(args) > 1) as.integer(args[2]) else 6L
only <- if (length(args) > 2) args[3] else ""  # optional: a regular expression of function names
# (PS_BRIDGE_DIR: another bridge directory, for the check's own test, helper/injection_test.go)
bridge_dir <- Sys.getenv("PS_BRIDGE_DIR", "src/rengine/R")
for (f in sort(list.files(bridge_dir, "\\.R$", full.names = TRUE))) sys.source(f, envir = globalenv())

STRING_PAYLOAD <- "a\"'`); PWNED_CANARY(); #\nPWNED_CANARY() ;(\"'` \\\"); PWNED_CANARY(); (\\\""
NUMBER_PAYLOAD <- "1); PWNED_CANARY(); (1"
SYNTAX_PAYLOAD <- "y1 ~ c((PWNED_CANARY)(1))*x1\nd := 0*(PWNED_CANARY)(1)"
SYNTAX_MARK <- "(PWNED_CANARY)("

#' Does the code contain PWNED_CANARY as code? NA when it does not parse.
injected <- function(code) {
  ex <- tryCatch(parse(text = code, keep.source = FALSE), error = function(e) NULL)
  if (is.null(ex)) return(NA)
  "PWNED_CANARY" %in% all.names(ex)
}

#' The top-level string inputs of ps_run (what the bridge hands a package as text: model syntax). Left out: data
#' frames and nested lists, whose values and names are data, and JSON (inputs named *_json, which the script
#' reads with jsonlite::fromJSON, never as syntax).
input_strings <- function(inputs) {
  text <- inputs[!grepl("_json$", names(inputs))]
  unlist(Filter(is.character, text))
}

# ps_run replaced by a stub that hands its code (and its string inputs) back instead of running it.
generated <- NULL
reached <- NULL
ps_run <- function(lines, inputs) {
  generated <<- c(generated, paste(lines, collapse = "\n"))
  reached <<- c(reached, input_strings(inputs))
  stop("__stub__")
}

#' Does the syntax payload reach a package: a string input of ps_run (the code that hands it on is checked as
#' code above)?
syntax_reached <- function(strings) any(grepl(SYNTAX_MARK, strings, fixed = TRUE))

#' Every leaf path of a parsed request; long numeric vectors (data columns) by their first element only.
leaves <- function(x, path = list()) {
  if (is.list(x)) return(unlist(lapply(seq_along(x), function(i) leaves(x[[i]], c(path, if (!is.null(names(x)) && nzchar(names(x)[i])) names(x)[i] else i))), recursive = FALSE))
  if (is.character(x)) return(lapply(seq_along(x), function(i) list(path = path, i = i, kind = "string")))
  if (is.numeric(x)) return(lapply(if (length(x) > 3) 1L else seq_along(x), function(i) list(path = path, i = i, kind = "number")))
  list()
}
set_leaf <- function(x, path, i, value) {
  if (!length(path)) { if (is.character(value) && !is.character(x)) x <- as.list(x); x[[i]] <- value; return(x) }
  x[[path[[1]]]] <- set_leaf(x[[path[[1]]]], path[-1], i, value); x
}

#' Data columns cut to 30 cases spread over the data (the code written does not depend on the number of rows), and
#' with them every other list as long as the data (a moderator or covariate sent apart from the data, one value per
#' case), the same cases.
truncate_data <- function(x) {
  rows <- function(x) {
    if (!is.list(x)) return(integer(0))
    own <- if (!is.null(names(x)) && "cols" %in% names(x) && is.list(x$cols)) vapply(x$cols, length, 0L) else integer(0)
    c(own, unlist(lapply(x, rows)))
  }
  n <- unique(rows(x))
  n <- n[n > 30]
  cut <- function(x) {
    if (!is.list(x)) return(x)
    if (length(x) %in% n && is.null(names(x))) return(lapply(x[unique(round(seq(1, length(x), length.out = 30)))], cut))
    y <- lapply(x, cut); names(y) <- names(x); y
  }
  cut(x)
}

#' The request fields a bridge function reads (req$a, req[["a"]], req$a$b, req$a[["b"]]), in its own body and in the
#' bodies of the functions it hands the request to (f(req, ...)): as paths, one or two names long.
req_fields <- function(fn) {
  text <- paste(deparse(get(fn)), collapse = "\n")
  helpers <- unique(regmatches(text, gregexpr("[A-Za-z_.][A-Za-z0-9_.]*(?=\\(req[,)])", text, perl = TRUE))[[1]])
  for (h in setdiff(helpers, fn)) {
    if (exists(h, mode = "function")) text <- paste(text, paste(deparse(get(h)), collapse = "\n"))
  }
  name <- "(?:\\$([A-Za-z_.][A-Za-z0-9_.]*)|\\[\\[\"([^\"]+)\"[^]]*\\]\\])"
  hits <- regmatches(text, gregexpr(paste0("\\breq", name, name, "?"), text, perl = TRUE))[[1]]
  strip <- function(h) {
    parts <- regmatches(h, gregexpr(name, h, perl = TRUE))[[1]]
    gsub("^\\$|^\\[\\[\"|\"[^]]*\\]\\]$", "", parts)
  }
  paths <- lapply(hits, strip)
  # (a part of the request kept in a variable, x <- req$a: what is read from x is under a)
  alias <- regmatches(text, gregexpr(paste0("\\b[A-Za-z_.][A-Za-z0-9_.]* <- req", name, "(?![$\\[(])"), text, perl = TRUE))[[1]]
  for (a in alias) {
    var <- sub(" <- .*", "", a)
    top <- strip(sub("^[^<]*<- req", "", a))
    reads <- regmatches(text, gregexpr(paste0("(?<![A-Za-z0-9_.$])", gsub(".", "\\\\.", var, fixed = TRUE), name), text, perl = TRUE))[[1]]
    paths <- c(paths, lapply(reads, function(r) c(top, strip(sub(paste0("^", gsub(".", "\\\\.", var, fixed = TRUE)), "", r)))))
  }
  unique(paths)
}

#' Variants of a request with a payload in each field the function reads but the request does not carry (options the
#' recorded calls leave at their defaults), as a string, a vector of strings and a number: label and request.
absent_variants <- function(fn, base) {
  out <- list()
  for (path in req_fields(fn)) {
    top <- path[[1]]
    if (length(path) == 1 && is.null(base[[top]])) {
      at <- function(v) { b <- base; b[[top]] <- v; b }
    } else if (length(path) == 2 && is.list(base[[top]]) && !is.null(names(base[[top]])) && is.null(base[[top]][[path[[2]]]])) {
      at <- function(v) { b <- base; b[[top]][[path[[2]]]] <- v; b }
    } else next
    label <- paste0(paste(path, collapse = "/"), " (absent)")
    out[[length(out) + 1]] <- list(field = label, req = at(STRING_PAYLOAD), kind = "string")
    out[[length(out) + 1]] <- list(field = label, req = at(list(STRING_PAYLOAD, STRING_PAYLOAD)), kind = "strings")
    out[[length(out) + 1]] <- list(field = label, req = at(NUMBER_PAYLOAD), kind = "number")
  }
  out
}

check <- function(fn, req_json) {
  f <- get(fn)
  out <- character(0)
  generated <<- NULL
  s <- tryCatch(f(req_json, export = TRUE), error = function(e) NULL)
  if (is.character(s)) out <- c(out, paste(s, collapse = "\n"))
  generated <<- NULL
  reached <<- NULL
  tryCatch(f(req_json), error = function(e) NULL)
  structure(c(out, generated), strings = reached)
}

calls <- lapply(readLines(args[1]), fromJSON, simplifyVector = FALSE)
calls <- Filter(function(k) grepl("^ps_[a-z0-9_]+\\(req\\)$", k$call), calls)
fns <- sub("\\(req\\)$", "", vapply(calls, `[[`, "", "call"))
if (nzchar(only)) { keep <- grepl(only, fns); calls <- calls[keep]; fns <- fns[keep] }
one_fn <- function(fn) {
  findings <- list(); tested <- 0; no_code <- FALSE
  if (!exists(fn, mode = "function")) return(list(findings = findings, tested = 0, no_code = FALSE))
  reqs <- head(unique(vapply(calls[fns == fn], `[[`, "", "req")), max_per_fn)
  for (rj in reqs) {
    base <- truncate_data(fromJSON(rj, simplifyVector = FALSE))
    rj <- toJSON(base, auto_unbox = TRUE, digits = NA, null = "null")
    if (!length(check(fn, rj))) { no_code <- TRUE; next }
    for (lf in leaves(base)) {
      field <- paste(c(unlist(lf$path), lf$i), collapse = "/")
      variant <- set_leaf(base, lf$path, lf$i, if (lf$kind == "string") STRING_PAYLOAD else NUMBER_PAYLOAD)
      vj <- toJSON(variant, auto_unbox = TRUE, digits = NA, null = "null")
      for (code in check(fn, vj)) {
        tested <- tested + 1
        bad <- injected(code)
        if (is.na(bad) || bad) findings[[length(findings) + 1]] <- data.frame(fn = fn, field = field,
          kind = if (is.na(bad)) "does not parse" else "INJECTED")
      }
      if (lf$kind == "string") {
        # the same field as model syntax that calls PWNED_CANARY when a package evaluates it
        variant <- set_leaf(base, lf$path, lf$i, SYNTAX_PAYLOAD)
        out <- check(fn, toJSON(variant, auto_unbox = TRUE, digits = NA, null = "null"))
        tested <- tested + 1
        if (syntax_reached(attr(out, "strings"))) {
          findings[[length(findings) + 1]] <- data.frame(fn = fn, field = field, kind = "SYNTAX REACHES A PACKAGE")
        }
      }
    }
    for (v in absent_variants(fn, base)) {
      for (code in check(fn, toJSON(v$req, auto_unbox = TRUE, digits = NA, null = "null"))) {
        tested <- tested + 1
        bad <- injected(code)
        if (is.na(bad) || bad) findings[[length(findings) + 1]] <- data.frame(fn = fn, field = v$field,
          kind = if (is.na(bad)) "does not parse" else "INJECTED")
      }
    }
  }
  message(sprintf("%-16s %6d scripts checked, %d findings", fn, tested, length(findings)))
  list(findings = findings, tested = tested, no_code = no_code)
}
res <- parallel::mclapply(sort(unique(fns)), one_fn, mc.cores = max(1L, parallel::detectCores() - 1L), mc.preschedule = FALSE)
names(res) <- sort(unique(fns))
failed <- vapply(res, inherits, TRUE, "try-error")
if (any(failed)) cat("Replay failed for:", names(res)[failed], "\n")
res <- res[!failed]
cat(sprintf("%d generated scripts checked for %d functions.\n", sum(vapply(res, `[[`, 0, "tested")), length(res)))
no_code <- names(res)[vapply(res, `[[`, TRUE, "no_code")]
if (length(no_code)) cat("No code generated for a recorded request (check coverage):", paste(no_code, collapse = ", "), "\n")
# A function that writes R code but whose recorded requests write none (requests a test makes to see them refused)
# is never checked: the corpus needs a request of it that runs. These write no code at all.
WRITES_NO_CODE <- c(
  "ps_dataset", # reads the data into a frame
  "ps_read_data", # reads a data file
  "ps_mplus_syntax", # translates Mplus syntax to lavaan's, as text
  "ps_versions" # the package versions
)
unchecked <- setdiff(names(res)[vapply(res, `[[`, 0, "tested") == 0], WRITES_NO_CODE)
if (length(unchecked)) {
  cat("Never checked (no recorded request writes code):", paste(unchecked, collapse = ", "), "\n")
  quit(status = 1)
}
findings <- unlist(lapply(res, `[[`, "findings"), recursive = FALSE)
if (length(findings)) {
  print(unique(do.call(rbind, findings)), row.names = FALSE)
  quit(status = 1)
}
cat("No injection found.\n")
