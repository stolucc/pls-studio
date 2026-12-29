# Reference results for the NCA difference test card from the NCA package's nca_difference (Dul 2027, "Advanced
# functions"), on its example nca.example2 (48 buyer-supplier relations): the book's three tests, all three
# ceiling lines, with set.seed(123) and 1000 permutations.
#   contrast:    Goodwill trust vs Competence trust for Innovation, the data normalised to 0–1 (nca_util_normalize)
#   independent: Contractual detail for Innovation, rows 1–24 vs rows 25–48 (a group column, 1 and 2)
#   paired:      Contractual detail for Innovation at T1 (the data) and T2 (the book's simulated second measurement)
# Plus a contrast with a theoretical common scope. The p-values depend on the NCA version (5.0 drew the
# permutation seeds from 1 … 2^15, 5.1 from 1 … 10^9), so the script stores the results under the version it
# ran with and keeps the other's; run it with each:
#   R_LIBS=/lib/with/NCA-5.0.2 Rscript scripts/validation/nca-difference.R
#   R_LIBS=/lib/with/NCA-5.1.0 Rscript scripts/validation/nca-difference.R
# With discrete data many permuted differences equal the observed one; NCA's floating-point sums put some of
# them just below it, so they are not counted as "at least as large". The script therefore also recomputes each
# p from NCA's own effect sizes (nca_analysis), with NCA's comparison ("strict", which must equal the package's p)
# and with those ties counted ("tieAware").

suppressPackageStartupMessages({
  library(jsonlite)
  library(NCA)
})
out <- "src/engine/__fixtures__/nca/difference.json"
version <- as.character(packageVersion("NCA"))
key <- if (packageVersion("NCA") >= "5.1.0") "nca5.1" else "nca5.0"
data(nca.example2)
d <- nca.example2

# The book's second measurement (Dul 2027): Contractual detail perturbed by −1, 0 or +1 within 1–5, Innovation
# one lower from 4 up.
set.seed(123)
t2x <- pmin(5, pmax(1, d[["Contractual detail"]] + sample(-1:1, nrow(d), TRUE)))
t2y <- pmax(1, ifelse(d$Innovation >= 4, d$Innovation - 1, d$Innovation))
cols <- list(
  "Innovation" = d$Innovation,
  "Contractual detail" = d[["Contractual detail"]],
  "Goodwill trust" = d[["Goodwill trust"]],
  "Competence trust" = d[["Competence trust"]],
  "Group" = rep(1:2, each = 24),
  "Contractual detail T2" = t2x,
  "Innovation T2" = t2y
)
ceilings <- c("ce_fdh", "cr_fdh", "c_lp")
mm <- unlist(lapply(d, range))
dn <- nca_util_normalize(data = d, scale = c(0, 1), min_max = mm)
cd <- "Contractual detail"
one <- d[1:24, c(cd, "Innovation")]
two <- d[25:48, c(cd, "Innovation")]
t1 <- d[, c(cd, "Innovation")]
t2 <- t1
t2[[cd]] <- t2x
t2$Innovation <- t2y
range4 <- function(a, b) c(range(c(a[[1]], b[[1]])), range(c(a[[2]], b[[2]])))

cases <- list(
  list(name = "contrast, normalised", request = list(type = "contrast", x1 = "Goodwill trust", x2 = "Competence trust",
    y1 = "Innovation", scope = "normalized"),
    run = function() nca_difference(data1 = dn, x = c("Goodwill trust", "Competence trust"), y = "Innovation",
      ceilings = ceilings, common_scope = c(0, 1, 0, 1), test.rep = 1000, test.type = "contrast"),
    sides = list(list(x = dn[["Goodwill trust"]], y = dn$Innovation), list(x = dn[["Competence trust"]], y = dn$Innovation)),
    scope = c(0, 1, 0, 1)),
  list(name = "contrast, theoretical scope", request = list(type = "contrast", x1 = "Goodwill trust", x2 = "Competence trust",
    y1 = "Innovation", scope = c(0, 8, 0, 8)),
    run = function() nca_difference(data1 = d, x = c("Goodwill trust", "Competence trust"), y = "Innovation",
      ceilings = ceilings, common_scope = c(0, 8, 0, 8), test.rep = 1000, test.type = "contrast"),
    sides = list(list(x = d[["Goodwill trust"]], y = d$Innovation), list(x = d[["Competence trust"]], y = d$Innovation)),
    scope = c(0, 8, 0, 8)),
  list(name = "independent, pooled", request = list(type = "independent", x1 = cd, y1 = "Innovation", group = "Group",
    levels = c(1, 2), scope = "pooled"),
    run = function() nca_difference(data1 = one, data2 = two, x = cd, y = "Innovation", ceilings = ceilings,
      common_scope = range4(one, two), test.rep = 1000, test.type = "independent"),
    sides = list(list(x = one[[1]], y = one[[2]]), list(x = two[[1]], y = two[[2]])),
    scope = range4(one, two)),
  list(name = "paired, pooled", request = list(type = "paired", x1 = cd, y1 = "Innovation", x2 = "Contractual detail T2",
    y2 = "Innovation T2", scope = "pooled"),
    run = function() nca_difference(data1 = t1, data2 = t2, x = cd, y = "Innovation", ceilings = ceilings,
      common_scope = range4(t1, t2), test.rep = 1000, test.type = "paired"),
    sides = list(list(x = t1[[1]], y = t1[[2]]), list(x = t2[[1]], y = t2[[2]])),
    scope = range4(t1, t2))
)

# NCA's effect size of one side for one ceiling, from nca_analysis (purity metrics skipped, as nca_difference does).
effect <- function(x, y, scope, ceiling) {
  m <- suppressWarnings(nca_analysis(data.frame(x = x, y = y), "x", "y", ceilings = ceiling, scope = scope))
  as.numeric(m$summaries[[1]]$params["Effect size", 1])
}

# One permuted arrangement of the two sides, as p_perm_test draws it after set.seed(seed).
shuffle <- function(type, s, seed) {
  set.seed(seed)
  a <- s[[1]]
  b <- s[[2]]
  if (type == "contrast") {
    swap <- sample(c(TRUE, FALSE), length(a$x), replace = TRUE)
    return(list(list(x = ifelse(swap, b$x, a$x), y = a$y), list(x = ifelse(swap, a$x, b$x), y = b$y)))
  }
  if (type == "independent") {
    x <- c(a$x, b$x)
    y <- c(a$y, b$y)
    g <- sample(c(rep(1, length(a$x)), rep(2, length(b$x))))
    return(list(list(x = x[g == 1], y = y[g == 1]), list(x = x[g == 2], y = y[g == 2])))
  }
  flip <- sample(c(TRUE, FALSE), length(a$x), replace = TRUE)
  list(list(x = ifelse(flip, b$x, a$x), y = ifelse(flip, b$y, a$y)), list(x = ifelse(flip, a$x, b$x), y = ifelse(flip, a$y, b$y)))
}

# The permutation p of every ceiling as nca_difference draws it (after set.seed(123): one seeds draw per ceiling,
# the generator back after each, as 5.1 restores it and 5.0's parallel cluster leaves it), from NCA's own effect
# sizes: "strict" with NCA's comparison abs(perm) >= abs(obs) (it must equal nca_difference's p), "tieAware" with
# the permuted differences equal to the observed one counted, whatever their last digits.
reference_p <- function(type, s, scope, rep, old) {
  set.seed(123)
  seed_sets <- lapply(ceilings, function(cl) if (old) sample(1:2^15, rep) else sample(1:max(1e9, 2 * rep), rep))
  names(seed_sets) <- ceilings
  lapply(setNames(ceilings, ceilings), function(cl) {
    obs <- effect(s[[2]]$x, s[[2]]$y, scope, cl) - effect(s[[1]]$x, s[[1]]$y, scope, cl)
    perm <- unlist(parallel::mclapply(seed_sets[[cl]], function(seed) {
      p <- shuffle(type, s, seed)
      effect(p[[2]]$x, p[[2]]$y, scope, cl) - effect(p[[1]]$x, p[[1]]$y, scope, cl)
    }, mc.cores = 8))
    count <- function(hits) max((sum(hits) + 1) / (rep + 1), 1 / rep)
    list(strict = count(abs(perm) >= abs(obs)), tieAware = count(abs(perm) >= abs(obs) - 1e-9))
  })
}

old <- key == "nca5.0"
NCA:::p_setenv(NCA:::p_skip_purity)
results <- lapply(cases, function(cs) {
  set.seed(123)
  r <- cs$run()
  NCA:::p_setenv(NCA:::p_skip_purity)
  ref <- reference_p(cs$request$type, cs$sides, cs$scope, 1000, old)
  list(
    name = cs$name,
    ceilings = lapply(setNames(ceilings, ceilings), function(cl) {
      v <- r[[cl]]
      list(d1 = v$observed1, d2 = v$observed2, difference = v$observed, p = v$p_value,
        strict = ref[[cl]]$strict, tieAware = ref[[cl]]$tieAware)
    })
  )
})

previous <- if (file.exists(out)) fromJSON(out, simplifyVector = FALSE) else list()
fixture <- list(
  source = "NCA package nca_difference (Dul 2027, Advanced functions), nca.example2, set.seed(123), 1000 permutations",
  data = list(names = names(cols), cols = unname(cols)),
  cases = lapply(cases, function(cs) list(name = cs$name, request = cs$request)),
  results = previous$results
)
fixture$results[[key]] <- list(version = version, cases = results)
writeLines(toJSON(fixture, auto_unbox = TRUE, digits = NA, pretty = TRUE), out)
cat("wrote", out, "for NCA", version, "\n")
