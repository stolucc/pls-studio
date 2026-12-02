# Feature gaps versus Mplus, AMOS, SmartPLS 4 and JASP

Research of 2026-10-30. "In webR" means the package is listed in the webR repository for
R 4.6 (repo.r-wasm.org); it has not been load-tested yet. Status was checked by searching the
source, so an item marked missing may exist under another name — verify before starting.

## Status (2026-12-02)

The tables below are the original research of 2026-10-30. Since then nearly every item has been
built (found in the source by search; validation evidence per feature is in
`src/validation/features.ts`), including SPSS/Stata/Excel import, Bollen-Stine, BCa and
one-tailed bootstrap options, pairwise parameter comparisons, factor score weights, specification
search, alignment, MNLFA, plausible values, bifactor rotations, Mplus syntax interop, latent
transition analysis, counterfactual mediation with sensitivity analysis, penalized SEM, semPower,
WPLS, orthogonalising moderation, repeated-indicator higher-order constructs, Kock & Hadaya
sample size, Bayesian SEM (blavaan) and Bayesian reliability, network analysis and EGA, MASEM,
DSEM / mlVAR, survival and selection models.

Done on 2026-12-02, the last three open items:

- Excel export: every results table has an Excel button, and the report dialog writes a workbook
  (a contents sheet, then one sheet per table; numbers stored as numbers). `src/report/xlsx.ts`.
- Heatmap shading of HTMT, Fornell–Larcker, correlation, residual and loading tables, behind one
  Heatmap switch. `src/components/results/heatmap.ts`.
- Complex survey designs with strata (CB-SEM): the model is fitted to design-based moments from
  `survey`, as lavaan.survey does (Oberski, 2014), with the sampling clusters as primary sampling
  units and the weights as design weights; checked against lavaan.survey
  (`scripts/validation/survey.R`). Mplus export writes STRATIFICATION. Refits that would ignore
  the design (bootstrap, Bollen-Stine and the like) are refused.

Nothing from the original list is open.

## Mplus

Already covered (2026-10-29): WLSMV, FIML, MODEL CONSTRAINT / MODEL TEST, multigroup and
invariance, ESEM, LMS/QML (XWITH), growth, RI-CLPM, two-level, IRT, LCA, growth mixture,
multiple imputation, Monte Carlo, sampling weights.

### Tier 1 — cheap, in webR, high value

| Mplus feature | Gap | Route |
|---|---|---|
| TYPE=COMPLEX | No single-level cluster-robust SEs; weights + cluster refused (`src/rengine/R/lavaan.R`) | lavaan `cluster=` in a single-level model; `survey` for strata |
| Alignment optimization | Missing | `sirt::invariance.alignment` |
| MNLFA | Missing | `mnlfa` (invariance across continuous / several moderators) |
| Plausible values, factor-score SEs | Missing | `semTools::plausibleValues`, `lavPredict(se=)` |
| Bifactor rotations (bi-geomin, target) | ESEM has geomin/oblimin/quartimin/varimax/target only | lavaan `rotation="bigeomin"` / `"bigquartimin"`; omega-h, ECV |
| TECH4 / TECH10 | Latent means/covariances and bivariate fit for categorical items not shown | `lavInspect(cov.lv / mean.lv)`, `lavTables` |
| Mplus syntax interop | Missing | Import `.inp` via `lavaan::mplus2lavaan`; export `.inp` from our spec (TS); `MplusAutomation`; helper could run a licensed local Mplus |

### Tier 2 — medium effort, in webR

- Mixture round-out: latent profile analysis (`mclust` is not in webR, so `tidyLPA` is unusable —
  use `flexmix` (already pinned) or `depmixS4`); latent transition analysis (`LMest`, `depmixS4`,
  `seqHMM`); class enumeration (BLRT, VLMR, entropy — own parametric bootstrap); 3-step
  auxiliary variables / BCH / R3STEP (`multilevLCA`, `glca`).
- Counterfactual mediation with binary/count mediators and sensitivity analysis
  (`mediation::mediate`, `medsens`).
- Count / censored / nominal outcomes for observed-variable path models (`pscl`, `glmmTMB`,
  `VGAM`; per-outcome GLMs with bootstrapped indirect effects). Not possible at the latent level in lavaan.
- Approximate invariance without Bayes: penalized SEM (`lslx`, `regsem`).
- Power: `semPower`, `simsem`.

### Tier 3 — hard or blocked in the browser

- Bayesian SEM: `blavaan`, `rstan`, `rjags`, `OpenMx` are not in webR; `brms`/`nimble` are listed
  but need a compiler at run time. See "Bayesian SEM" below.
- DSEM (intensive longitudinal): Mplus's is Bayesian; closest in webR is `mlVAR`; `ctsem` missing.
- Random slopes on latent variables, three-level, cross-classified, multilevel mixture: no route.
- MNAR (selection, pattern-mixture), survival: niche.

## AMOS

Covered: diagram drawing, multigroup, modification indices, bootstrap indirect effects,
user-defined estimands, Mahalanobis outliers.

| AMOS feature | Status | Route |
|---|---|---|
| Bollen-Stine bootstrap p | Only in the built-in engine (`src/engine/bootstrap.ts`) | `bootstrapLavaan(type = "bollen.stine")` |
| Critical ratios for differences (pairwise parameter z-tests) | Missing | Pairwise Wald tests from `vcov` |
| Specification search (optional paths ranked by BIC/AIC) | Missing | Enumerate lavaan models; grows combinatorially |
| Factor score weights table | Probably missing | lavaan factor-score weights |
| Data imputation written to a file | mice used for analysis only | Save completed datasets from mice |
| Bayesian SEM, ordinal/censored Bayes | Missing | Desktop helper + blavaan |
| Means/intercepts on the diagram | Check | lavaan meanstructure |

## SmartPLS 4

Covered: PLSc, CB-SEM, PROCESS, NCA, IPMA, MICOM/MGA, FIMIX, POS, PLSpredict, CVPAT, CTA,
copula endogeneity (as a card, and as terms in the PLS model: `src/engine/pls.ts`), GSCA, second-order constructs, quadratic effects, Fornell-Larcker, cross-loadings.

| SmartPLS feature | Status |
|---|---|
| Weighted PLS (WPLS) | Open |
| Moderation: orthogonalising and product-indicator approaches | Only mentioned in an example description; not options |
| Higher-order constructs: repeated indicators, disjoint two-stage | Only two-stage |
| Minimum sample size (Kock & Hadaya: inverse square root, gamma-exponential) | Missing; small formula |
| Bootstrap options: one-tailed tests (BCa — check) | Missing |
| Report export to Excel / HTML | Missing (`openxlsx`/`writexl`, or SheetJS in the browser) |
| Heatmap colouring of result tables | Missing |
| Missing-value treatment options (mean replacement, pairwise) | Check |

## JASP

| JASP feature | Status | Route |
|---|---|---|
| Import .sav / .xlsx / .ods | Import looks CSV-only | `haven` (pinned), `readxl` |
| APA tables, full HTML/PDF report, notes in output | Missing (LaTeX tables exist) | `apaTables`, `rempsyc`, or own |
| Network psychometrics (EBICglasso, bootnet stability, centrality) | Missing | `bootnet`, `qgraph`, `psychonetrics` |
| Exploratory graph analysis | Missing | `EGAnet` |
| Bayesian reliability (omega/alpha with credible intervals) | Missing | `Bayesrel` (no Stan needed) |
| Meta-analytic SEM | Missing | `metaSEM` |
| Computed columns, filter constructor, value labels | Partial (reverse coding, case exclusion) | TS |
| Bayesian t-tests/ANOVA/regression | Out of scope | — |

## Suggested order

1. `.sav` / `.xlsx` import.
2. Bollen-Stine p, pairwise parameter comparisons, factor score weights.
3. WPLS, orthogonalising / product-indicator moderation, repeated-indicator HOCs.
4. Excel/HTML report and APA tables.
5. Network analysis and EGA.
6. Mplus Tier 1: COMPLEX → alignment → bifactor → plausible values → Mplus import/export.
7. Mixture round-out, counterfactual mediation.

## Bayesian SEM

The blocker is native R, not "web vs desktop" as such.

- `blavaan` with its default `target = "stan"` uses Stan models precompiled inside the CRAN binary
  package: no C++ toolchain is needed on macOS/Windows. (`target = "jags"` also needs JAGS.)
- The desktop helper (`helper/`) already runs native `Rscript` workers. Work needed: add
  `blavaan` to `pls-studio-helper setup`; an R bridge for `bcfa`/`bsem` (priors, PPP,
  DIC/WAIC/LOO, posterior draws); a "needs desktop R" capability flag in the UI; exportable R script.
- Native R also unblocks `OpenMx`, `mclust`/`tidyLPA`, `mirt`, `lavaan.survey`, a licensed local
  Mplus, and real multicore bootstrapping. Still hard: `ctsem`, `brms` (compile per model → toolchain).

Options considered:

| Option | Pros | Cons |
|---|---|---|
| Helper + blavaan (recommended now) | Small; reuses helper pairing/security | Users must install R |
| Standalone app (Tauri/Electron + portable R) | One installer, offline, everything works | ~0.5–1 GB, per-OS signing/notarisation, R/package updates, R.framework relocation on macOS, two products to test |
| Stan compiled to WebAssembly (tinystan / Stan Playground style) | Bayes in the browser | Fragile shim of `rstan::sampling` inside blavaan; ~2–3× slower than native |

Recommendation: helper + blavaan first; wrap web app + helper + portable R in a Tauri shell later
if R installation is the friction; WebAssembly Stan as an optional experiment.
First check: install the blavaan binary into the isolated `scratchpad/rlib` and run `bcfa` on
HolzingerSwineford1939.
