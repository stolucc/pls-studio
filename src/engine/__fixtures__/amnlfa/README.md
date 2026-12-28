# Example data of the aMNLFA package (Gottfredson et al. 2019)

Used by `src/rengine/gottfredson2019.webr.test.ts`.

- `calibration.dat`: `inst/extdata/calibration.dat` of the R package aMNLFA 1.1.2 (GPL-2; Gottfredson, N. C., Cole,
  V. T., Giordano, M. L., Bauer, D. J., Hussong, A. M., & Ennett, S. T.), archived on CRAN at
  https://cran.r-project.org/src/contrib/Archive/aMNLFA/. Simulated: one record per person (N = 500) drawn by
  aMNLFA.sample from the package's `xstudy` data. Tab separated, no header; columns ID, BIN_1 … BIN_12 (binary items),
  AGE, GENDER, STUDY. Values unchanged.

The test compares the card with the package's own Mplus 8.3 output for the final calibration model,
`inst/extdata/round3calibration.out` (estimates typed in from that file).

Paper: Addictive Behaviors 94, 65–73 (2019), https://doi.org/10.1016/j.addbeh.2018.10.031.
