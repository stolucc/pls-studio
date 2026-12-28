# Difference-in-differences. Two designs: a treated group and a post period
# (two-way fixed effects by fixest, with an event study around the first
# treated period and a pre-trend test), or staggered adoption (Callaway &
# Sant'Anna 2021 by did: group-time ATTs aggregated overall and by time since
# treatment, with did's pre-test of parallel trends). Estimation is the
# package's; this file writes the script and shapes the output.

ps_did <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  design <- req$design %||% "twfe"
  if (!design %in% c("twfe", "staggered")) stop("Invalid design in the request.")
  y <- req$outcome
  id <- req$unit
  tm <- req$time
  tr <- req$treated
  post <- req$post %||% ""
  covs <- unlist(req$covariates)
  if (!all(nzchar(c(y, id, tm, tr)))) {
    stop("Choose the outcome, the unit, the time and the treatment columns.")
  }
  first <- req$firstPeriod
  control <- req$control %||% "nevertreated"
  if (!control %in% c("nevertreated", "notyettreated")) {
    stop("Invalid control group in the request.")
  }
  event <- isTRUE(req$eventStudy)
  # Staggered adoption: did's estimator for each ATT(g, t), the base period of
  # the pre-treatment cells, and which aggregations to report (Callaway &
  # Sant'Anna 2021, Table 3: simple, by group, event study, by calendar time,
  # event study on a balanced set of groups, and the two-way fixed effects
  # coefficient beside them).
  est_method <- req$estMethod %||% "dr"
  if (!est_method %in% c("dr", "ipw", "reg")) stop("Invalid estimation method in the request.")
  base_period <- req$basePeriod %||% "varying"
  if (!base_period %in% c("varying", "universal")) stop("Invalid base period in the request.")
  # Treatment anticipation (did's anticipation): the number of periods before its first treated period in which
  # a group may already respond; its base period moves back that many periods.
  anticipation <- as.integer(ps_number(req$anticipation %||% 0, "anticipation periods"))
  if (is.na(anticipation) || anticipation < 0 || anticipation > 100) {
    stop("The anticipation must be between 0 and 100 periods.")
  }
  by_group <- isTRUE(req$byGroup)
  by_calendar <- isTRUE(req$byCalendar)
  balance_e <- req$balanceE
  if (!is.null(balance_e)) {
    balance_e <- ps_number(balance_e, "balanced event-study length")
    if (balance_e < 0 || balance_e != round(balance_e)) {
      stop("The balanced event study needs a whole number of periods since treatment (0 or more).")
    }
  }
  twfe_compare <- isTRUE(req$twfeCompare)
  seed <- as.integer(req$seed %||% 1)
  conf <- ps_number(req$confidence %||% 0.95, "confidence level")
  cols <- unique(c(y, id, tm, tr, if (nzchar(post)) post, covs))
  fr <- ps_long_frame(req, cols)
  v <- fr$v
  Y <- v[[y]]
  ID <- v[[id]]
  TM <- v[[tm]]
  TR <- v[[tr]]
  X <- unname(v[covs])
  xs <- if (length(X)) paste(X, collapse = " + ") else NULL
  z <- qnorm(1 - (1 - conf) / 2)
  if (design == "twfe") {
    if (!nzchar(post) && (is.null(first) || !is.finite(first))) {
      stop("Give the post-treatment indicator, or the first treated period.")
    }
    P <- if (nzchar(post)) v[[post]] else "post"
    body <- c(
      "suppressPackageStartupMessages(library(fixest))",
      sprintf("data <- data[complete.cases(data[, %s]), ]", ps_q(c(Y, ID, TM, TR, if (nzchar(post)) P, X))),
      sprintf("# Treated group: the higher of the two values of %s.", ps_comment(tr)),
      sprintf(
        "vals <- sort(unique(data$%s)); if (length(vals) != 2) stop(\"The treatment group column must have exactly two values.\")",
        TR
      ),
      sprintf("data$%s <- as.integer(data$%s == vals[2])", TR, TR),
      if (!nzchar(post)) sprintf("data$post <- as.integer(data$%s >= %s)  # post-treatment periods", TM, ps_num(first)),
      "# Two-way fixed effects (unit and period), standard errors clustered by unit.",
      sprintf(
        "est <- feols(%s ~ %s:%s%s | %s + %s, data = data, cluster = ~%s)",
        Y,
        TR,
        P,
        if (!is.null(xs)) paste0(" + ", xs) else "",
        ID,
        TM,
        ID
      ),
      if (event) {
        c(
          "# Event study: the treated group's deviation in each period, relative to the last pre-treatment period.",
          sprintf(
            "ref <- %s  # the last period before treatment",
            if (!is.null(first) && is.finite(first)) sprintf("max(data$%s[data$%s < %s])", TM, TM, ps_num(first)) else sprintf("max(data$%s[data$%s == 0])", TM, P)
          ),
          sprintf(
            "es <- feols(%s ~ i(%s, %s, ref)%s | %s + %s, data = data, cluster = ~%s)",
            Y,
            TM,
            TR,
            if (!is.null(xs)) paste0(" + ", xs) else "",
            ID,
            TM,
            ID
          ),
          "# Pre-trends: are the pre-treatment deviations jointly zero?",
          sprintf("evn <- grep(\"^%s::\", names(coef(es)), value = TRUE)", TM),
          sprintf("pre <- evn[as.numeric(sub(\"^%s::([^:]+):.*$\", \"\\\\1\", evn)) < ref]", TM),
          "pretrend <- if (length(pre)) fixest::wald(es, keep = paste0(\"^\", gsub(\"([.|()\\\\^{}+$*?]|\\\\[|\\\\])\", \"\\\\\\\\\\\\1\", pre), \"$\"), print = FALSE) else NULL"
        )
      }
    )
    inputs <- list(data = fr$data)
    if (export) {
      return(ps_script("Difference-in-differences (fixest, two-way fixed effects)", "fixest", inputs, body, c("summary(est)", if (event) c("summary(es)", "iplot(es)", "pretrend"))))
    }
    env <- ps_run(body, inputs)
    ct <- fixest::coeftable(env$est)
    k <- grep(sprintf("^%s:%s$|^%s:%s$", TR, P, P, TR), rownames(ct))
    if (!length(k)) {
      stop("The treatment-by-post term could not be estimated (is the treatment constant within periods?).")
    }
    ci <- stats::confint(env$est, level = conf) # (fixest: t with the cluster degrees of freedom, as its p values)
    att <- list(
      est = ct[k, 1],
      se = ct[k, 2],
      t = ct[k, 3],
      p = ct[k, 4],
      ciLow = ci[rownames(ct)[k], 1],
      ciHigh = ci[rownames(ct)[k], 2]
    )
    ev <- NULL
    pt <- NULL
    if (event) {
      ce <- fixest::coeftable(env$es)
      rows <- grep(sprintf("^%s::", TM), rownames(ce))
      times <- as.numeric(sub(sprintf("^%s::([^:]+):.*$", TM), "\\1", rownames(ce)[rows]))
      cie <- stats::confint(env$es, level = conf)
      # Relative time counts observed periods (periods need not be consecutive integers): the reference is -1.
      periods <- sort(unique(env$data[[TM]]))
      relt <- function(t) match(t, periods) - match(env$ref, periods) - 1
      ev <- lapply(
        seq_along(rows),
        function(i) list(time = times[i], rel = relt(times[i]), est = ce[rows[i], 1], se = ce[rows[i], 2], ciLow = cie[rownames(ce)[rows[i]], 1], ciHigh = cie[rownames(ce)[rows[i]], 2])
      )
      ev <- c(ev, list(list(time = env$ref, rel = -1, est = 0, se = 0, ciLow = 0, ciHigh = 0)))
      ev <- ev[order(vapply(ev, function(e) e$time, 0))]
      if (!is.null(env$pretrend)) {
        pt <- list(
          stat = unname(env$pretrend$stat),
          df1 = unname(env$pretrend$df1),
          df2 = unname(env$pretrend$df2),
          p = unname(env$pretrend$p)
        )
      }
    }
    d <- env$data
    ps_json(list(
      design = "twfe",
      att = att,
      event = ev,
      preTrend = pt,
      n = nrow(d),
      units = length(unique(d[[ID]])),
      periods = length(unique(d[[TM]])),
      treatedUnits = length(unique(d[[ID]][d[[TR]] == 1])),
      warnings = env$.warnings,
      engine = ps_engine("fixest")
    ))
  } else {
    body <- c(
      "suppressPackageStartupMessages(library(did))",
      sprintf("data <- data[complete.cases(data[, %s]), ]", ps_q(c(Y, ID, TM, TR, X))),
      sprintf("# %s: the first period in which a unit is treated (0 for never treated).", ps_comment(tr)),
      sprintf("set.seed(%d)  # (did bootstraps its standard errors)", seed),
      "# Group-time average treatment effects (Callaway & Sant'Anna 2021), then aggregated.",
      sprintf(
        "out <- att_gt(yname = \"%s\", tname = \"%s\", idname = \"%s\", gname = \"%s\", xformla = %s, data = data, control_group = \"%s\", est_method = \"%s\", base_period = \"%s\"%s, alp = %s)",
        Y,
        TM,
        ID,
        TR,
        if (is.null(xs)) "NULL" else paste0("~", xs),
        control,
        est_method,
        base_period,
        if (anticipation > 0) sprintf(", anticipation = %d", anticipation) else "",
        ps_num(1 - conf)
      ),
      "overall <- aggte(out, type = \"simple\")   # one ATT over all treated groups and periods",
      if (event) "dynamic <- aggte(out, type = \"dynamic\")  # by length of exposure (event study)",
      if (by_group) "group <- aggte(out, type = \"group\")  # by the period a group was first treated",
      if (by_calendar) "calendar <- aggte(out, type = \"calendar\")  # by calendar period",
      if (!is.null(balance_e)) {
        sprintf(
          "balanced <- aggte(out, type = \"dynamic\", balance_e = %d)  # event study on the groups observed for %d period(s) after treatment",
          as.integer(balance_e),
          as.integer(balance_e)
        )
      },
      if (twfe_compare) {
        c(
          "# For comparison: two-way fixed effects with one post-treatment dummy (biased under staggered adoption with changing effects).",
          sprintf("data$treated_post <- as.integer(data$%s > 0 & data$%s >= data$%s)", TR, TM, TR),
          sprintf("twfe <- fixest::feols(%s ~ treated_post | %s + %s, data = data, cluster = ~%s)", Y, ID, TM, ID)
        )
      }
    )
    inputs <- list(data = fr$data)
    if (export) {
      shown <- c(
        "summary(out)",
        "summary(overall)",
        if (event) c("summary(dynamic)", "ggdid(dynamic)"),
        if (by_group) "summary(group)",
        if (by_calendar) "summary(calendar)",
        if (!is.null(balance_e)) "summary(balanced)",
        if (twfe_compare) "summary(twfe)"
      )
      return(ps_script("Difference-in-differences with staggered adoption (did, Callaway & Sant'Anna)", "did", inputs, body, shown))
    }
    env <- ps_run(body, inputs)
    out <- env$out
    ov <- env$overall
    att <- list(
      est = ov$overall.att,
      se = ov$overall.se,
      t = ov$overall.att / ov$overall.se,
      p = 2 * pnorm(-abs(ov$overall.att / ov$overall.se)),
      ciLow = ov$overall.att - z * ov$overall.se,
      ciHigh = ov$overall.att + z * ov$overall.se
    )
    gt <- lapply(
      seq_along(out$att),
      function(i) list(group = out$group[i], time = out$t[i], est = out$att[i], se = out$se[i])
    )
    # An aggregation's effects (with did's simultaneous critical value when it
    # has one) and its overall effect (pointwise, as did reports it).
    effect <- function(est, se) {
      list(est = est, se = se, t = est / se, p = 2 * pnorm(-abs(est / se)), ciLow = est - z * se, ciHigh = est + z * se)
    }
    rows_of <- function(ag, key) {
      cv <- if (!is.null(ag$crit.val.egt) && is.finite(ag$crit.val.egt)) ag$crit.val.egt else z
      lapply(seq_along(ag$egt), function(i) {
        r <- list(est = ag$att.egt[i], se = ag$se.egt[i], ciLow = ag$att.egt[i] - cv * ag$se.egt[i], ciHigh = ag$att.egt[i] + cv * ag$se.egt[i])
        r[[key]] <- ag$egt[i]
        r
      })
    }
    ev <- NULL
    dyn_overall <- NULL
    if (event) {
      dy <- env$dynamic
      ev <- lapply(rows_of(dy, "rel"), function(r) c(list(time = NA), r))
      dyn_overall <- effect(dy$overall.att, dy$overall.se)
    }
    agg <- function(ag, key) list(rows = rows_of(ag, key), overall = effect(ag$overall.att, ag$overall.se))
    grp <- if (by_group) agg(env$group, "group") else NULL
    cal <- if (by_calendar) agg(env$calendar, "time") else NULL
    bal <- if (!is.null(balance_e)) c(agg(env$balanced, "rel"), list(length = as.integer(balance_e))) else NULL
    tw <- NULL
    if (twfe_compare) {
      ct <- fixest::coeftable(env$twfe)
      ci <- stats::confint(env$twfe, level = conf)
      tw <- list(est = ct[1, 1], se = ct[1, 2], t = ct[1, 3], p = ct[1, 4], ciLow = ci[1, 1], ciHigh = ci[1, 2])
    }
    pt <- if (!is.null(out$Wpval) && is.finite(out$Wpval)) {
      list(stat = unname(out$W), p = unname(out$Wpval))
    } else {
      NULL
    }
    d <- env$data
    ps_json(list(
      design = "staggered",
      att = att,
      event = ev,
      groupTime = gt,
      preTrend = pt,
      n = nrow(d),
      units = length(unique(d[[ID]])),
      periods = length(unique(d[[TM]])),
      treatedUnits = length(unique(d[[ID]][d[[TR]] > 0])),
      control = control,
      estMethod = est_method,
      basePeriod = base_period,
      anticipation = anticipation,
      eventOverall = dyn_overall,
      byGroup = grp,
      byCalendar = cal,
      balanced = bal,
      twfe = tw,
      warnings = env$.warnings,
      engine = ps_engine("did")
    ))
  }
}
