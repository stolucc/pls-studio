# Data of Wagenmakers et al. (2018), Bayesian inference for psychology, Part II

Used by `src/rengine/wagenmakers2018.webr.test.ts`.

- `presidents.csv`, `pain.csv`, `bugs.csv`: the authors' files `Presidents.csv`, `PainThresholds.csv` and
  `ArthropodHostility.csv` from the paper's OSF project, https://osf.io/m6bi8/, released under CC BY 4.0
  (Wagenmakers, E.-J., Love, J., Marsman, M., Jamil, T., Ly, A., Verhagen, J., et al.). Columns renamed; values
  unchanged (empty cells in `bugs.csv` are the original's missing ratings).
- `singers.csv`: `singer` from the R package lattice (GPL ≥ 2; Chambers, Cleveland, Kleiner & Tukey 1983), with
  gender and the four-level pitch the paper uses (voice parts 1 and 2 of sopranos/tenors and altos/basses), as in the
  JASP data library's "Singers" file.

The kitchen-roll data (Wagenmakers et al. 2015) are not included: the test rebuilds two groups with the published
sizes, means and standard deviations, which fix the t statistic the Bayes factor depends on.

Paper: Psychonomic Bulletin & Review 25, 58–76 (2018), https://doi.org/10.3758/s13423-017-1323-7 (open access, CC BY).
