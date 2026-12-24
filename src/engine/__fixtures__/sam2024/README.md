# Rosseel & Loh (2024), Appendix C data

`appendixC.csv`: the synthetic data of Rosseel, Y., & Loh, W. W. (2024). A structural after measurement approach to
structural equation modeling. Psychological Methods, 29, 561–588 (https://doi.org/10.1037/met0000503), Appendix C,
lines 3–20: `simulateData(pop.model, sample.nobs = 200L, empirical = TRUE)` after `set.seed(1234)`, generated with
lavaan 0.7-3 in desktop R. With `empirical = TRUE` the sample covariance matrix equals the population one, so the
estimates and standard errors do not depend on the random draws. Used by `src/rengine/rosseelLoh2024.webr.test.ts`.
