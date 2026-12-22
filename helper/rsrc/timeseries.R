# Time series: ARIMA models (Box & Jenkins), with seasonal terms, intervention (regression) terms, identification by
# the autocorrelation and partial autocorrelation functions, the Ljung-Box test of the residuals, and forecasts.
# Base R only (stats::arima, stats::acf, stats::Box.test). Checked against the NIST/SEMATECH e-Handbook's
# Box-Jenkins analysis of seasonal data (the airline series, section 6.4.4.10).

#' The analysis, as a script runs it: `y` the series (in row order), the orders, the period, a constant or not, the
#' estimation method, an optional matrix of intervention (regression) columns, the forecasts and their level, the
#' transform and how forecasts are taken back from it, and the number of lags for the correlograms and Ljung-Box.
PS_ARIMA_LINES <- c(
  "arima_analysis <- function(y, order, seasonal, period, include.mean, method, xreg, h, level, transform,",
  "                           backtransform, lags) {",
  "  z <- if (transform == \"log\") log(y) else y",
  "  z <- ts(z, frequency = period)",
  "  fit <- arima(z, order = order, seasonal = list(order = seasonal, period = period),",
  "    include.mean = include.mean, method = method, xreg = xreg)",
  "  co <- coef(fit)",
  "  se <- rep(NA_real_, length(co))",
  "  free <- fit$mask",
  "  se[free] <- sqrt(diag(fit$var.coef))",
  "  est <- data.frame(parameter = names(co), estimate = unname(co), se = se,",
  "    z = unname(co) / se, p = 2 * pnorm(-abs(unname(co) / se)))",
  "  k <- sum(free) + 1",
  "  # (the values the likelihood uses: after differencing)",
  "  n <- fit$nobs",
  "  aic <- fit$aic",
  "  fitstats <- list(sigma2 = fit$sigma2, loglik = fit$loglik, aic = aic,",
  "    aicc = aic + 2 * k * (k + 1) / (n - k - 1), bic = aic + (log(n) - 2) * k, n = n)",
  "  # (the differenced series, as the model sees it, for the correlograms)",
  "  w <- z",
  "  if (seasonal[2] > 0) w <- diff(w, lag = period, differences = seasonal[2])",
  "  if (order[2] > 0) w <- diff(w, differences = order[2])",
  "  w <- as.numeric(na.omit(w))",
  "  nw <- length(w)",
  "  r <- acf(w, lag.max = lags, plot = FALSE)$acf[-1]",
  "  pr <- pacf(w, lag.max = lags, plot = FALSE)$acf",
  "  # (Bartlett's standard error of each autocorrelation, under an MA of the lags before it)",
  "  bartlett <- sqrt((1 + 2 * cumsum(c(0, r[-lags]^2))) / nw)",
  "  correlogram <- data.frame(lag = seq_len(lags), acf = r, se = bartlett, pacf = pr, pse = 1 / sqrt(nw))",
  "  res <- as.numeric(na.omit(fit$residuals))",
  "  fitdf <- order[1] + order[3] + seasonal[1] + seasonal[3]",
  "  lb <- Box.test(res, lag = lags, type = \"Ljung-Box\", fitdf = fitdf)",
  "  ra <- acf(res, lag.max = lags, plot = FALSE)$acf[-1]",
  "  forecasts <- NULL",
  "  if (h > 0) {",
  "    fc <- stats::predict(fit, n.ahead = h)",
  "    q <- qnorm(1 - (1 - level / 100) / 2)",
  "    lo <- fc$pred - q * fc$se",
  "    hi <- fc$pred + q * fc$se",
  "    point <- fc$pred",
  "    if (transform == \"log\") {",
  "      # (the median back-transform exp(mu); the mean adds half the forecast variance)",
  "      point <- if (backtransform == \"mean\") exp(fc$pred + fc$se^2 / 2) else exp(fc$pred)",
  "      lo <- exp(lo)",
  "      hi <- exp(hi)",
  "    }",
  "    forecasts <- data.frame(step = seq_len(h), forecast = as.numeric(point), se = as.numeric(fc$se),",
  "      lower = as.numeric(lo), upper = as.numeric(hi))",
  "  }",
  "  list(estimates = est, fit = fitstats, correlogram = correlogram, residual_acf = ra,",
  "    ljung = c(q = unname(lb$statistic), df = unname(lb$parameter), p = lb$p.value),",
  "    forecasts = forecasts, nw = nw)",
  "}"
)

#' ARIMA model of one series. The request: series (a column, the rows in time order), transform ("none" | "log"),
#' order (p, d, q), seasonal (P, D, Q), period, mean (a constant, when the model has no differencing), method
#' ("CSS-ML" | "ML" | "CSS"), interventions (columns entered as regressors), h (forecasts), level (their %),
#' backtransform ("median" | "mean", with the log transform), lags.
ps_arima <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  series <- req$series
  if (!is.character(series) || length(series) != 1 || !nzchar(series)) stop("Choose the series.")
  inter <- unlist(req$interventions %||% list())
  if (!is.null(inter) && !is.character(inter)) stop("Invalid intervention columns in the request.")
  if (series %in% inter) stop("The series cannot also be an intervention.")
  if (anyDuplicated(inter)) stop("An intervention column is listed twice.")
  int_in <- function(x, lo, hi, what) {
    x <- ps_number(x, what)
    if (x != round(x) || x < lo || x > hi) stop(sprintf("The %s must be a whole number from %d to %d.", what, lo, hi))
    as.integer(x)
  }
  ord <- unlist(req$order)
  sea <- unlist(req$seasonal)
  if (length(ord) != 3 || length(sea) != 3) stop("Invalid model orders in the request.")
  p <- int_in(ord[1], 0, 10, "AR order p")
  d <- int_in(ord[2], 0, 2, "differencing d")
  q <- int_in(ord[3], 0, 10, "MA order q")
  P <- int_in(sea[1], 0, 3, "seasonal AR order P")
  D <- int_in(sea[2], 0, 1, "seasonal differencing D")
  Q <- int_in(sea[3], 0, 3, "seasonal MA order Q")
  period <- int_in(req$period %||% 1, 1, 366, "seasonal period")
  if (P + D + Q > 0 && period < 2) stop("A seasonal part needs a period of at least 2.")
  transform <- req$transform %||% "none"
  if (!identical(transform, "none") && !identical(transform, "log")) stop("Unknown transform.")
  method <- req$method %||% "CSS-ML"
  if (!(is.character(method) && length(method) == 1 && method %in% c("CSS-ML", "ML", "CSS"))) {
    stop("Unknown estimation method.")
  }
  back <- req$backtransform %||% "median"
  if (!identical(back, "median") && !identical(back, "mean")) stop("Unknown back-transform.")
  include_mean <- isTRUE(req$mean) && d + D == 0
  h <- int_in(req$h %||% 0, 0, 120, "number of forecasts")
  if (h > 0 && length(inter)) {
    stop("Forecasts need the future values of the interventions: set the number of forecasts to 0.")
  }
  level <- ps_number(req$level %||% 95, "forecast level")
  if (level <= 0 || level >= 100) stop("The forecast level must be between 0 and 100 (per cent).")
  lags <- int_in(req$lags %||% 24, 1, 200, "number of lags")

  fr <- ps_long_frame(req, unique(c(series, inter)))
  v <- fr$v
  sv <- unname(v[[series]])
  y <- fr$data[[sv]]
  # (missing values inside the series are fine for the Kalman filter; leading and trailing ones are dropped)
  ok <- which(!is.na(y))
  if (length(ok) < 3) stop("The series has fewer than three values.")
  keep <- seq(min(ok), max(ok))
  if (transform == "log" && any(y[keep] <= 0, na.rm = TRUE)) {
    stop("The log transform needs every value of the series to be positive.")
  }
  if (length(inter) && anyNA(fr$data[keep, unname(unlist(v[inter])), drop = FALSE])) {
    stop("The intervention columns have missing values within the series: fill them in.")
  }
  npar <- p + q + P + Q + length(inter) + include_mean
  nused <- length(keep) - d - D * period
  if (nused <= npar + 1) stop("The series is too short for this model: fewer values after differencing than parameters.")
  if (lags >= nused) stop(sprintf("Choose fewer lags than the differenced series has values (%d).", nused))
  if (lags <= p + q + P + Q) stop("Choose more lags than the model has AR and MA parameters (Ljung-Box needs df > 0).")

  xreg <- if (length(inter)) {
    sprintf("as.matrix(data[keep, %s, drop = FALSE])", ps_q(unname(unlist(v[inter]))))
  } else {
    "NULL"
  }
  body <- c(
    sprintf("keep <- %d:%d", min(keep), max(keep)),
    PS_ARIMA_LINES,
    sprintf(
      paste0(
        "res <- arima_analysis(data[keep, %s], order = c(%d, %d, %d), seasonal = c(%d, %d, %d), period = %d,",
        " include.mean = %s, method = \"%s\", xreg = %s, h = %d, level = %s, transform = \"%s\",",
        " backtransform = \"%s\", lags = %d)"
      ),
      ps_q(sv), p, d, q, P, D, Q, period, if (include_mean) "TRUE" else "FALSE", method, xreg, h,
      format(level, digits = 15), transform, back, lags
    )
  )
  inputs <- list(data = fr$data)
  if (export) return(ps_script("ARIMA model", character(0), inputs, body, "res"))
  env <- ps_run(body, inputs)
  r <- env$res
  # (the intervention columns' coefficients, named by their columns rather than R's safe names)
  pars <- r$estimates$parameter
  for (j in seq_along(inter)) pars[pars == unname(v[[inter[j]]])] <- inter[j]
  ps_json(list(
    series = series,
    interventions = I(as.character(inter)),
    transform = transform,
    order = I(c(p, d, q)),
    seasonal = I(c(P, D, Q)),
    period = period,
    mean = include_mean,
    method = method,
    backtransform = back,
    level = level,
    estimates = lapply(seq_along(pars), function(i) list(
      parameter = pars[i],
      estimate = r$estimates$estimate[i],
      se = if (is.na(r$estimates$se[i])) NULL else r$estimates$se[i],
      z = if (is.na(r$estimates$z[i])) NULL else r$estimates$z[i],
      p = if (is.na(r$estimates$p[i])) NULL else r$estimates$p[i]
    )),
    fit = lapply(r$fit, function(x) if (is.na(x)) NULL else x),
    correlogram = lapply(seq_len(nrow(r$correlogram)), function(i) as.list(r$correlogram[i, ])),
    residualAcf = I(r$residual_acf),
    ljung = as.list(r$ljung),
    forecasts = if (is.null(r$forecasts)) NULL else
      lapply(seq_len(nrow(r$forecasts)), function(i) as.list(r$forecasts[i, ])),
    differenced = r$nw,
    warnings = env$.warnings,
    engine = list(package = "stats", version = as.character(getRversion()))
  ))
}
