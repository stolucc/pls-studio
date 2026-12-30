// Third-party notices: npm dependencies (app and server), webR and the R
// packages (from scripts/webr/webr-lock.json), fonts, datasets, the published
// sources whose numbers the examples reproduce, and trademarks. Writes
// THIRD_PARTY_NOTICES.md and src/generated/third-party.json (for the app's
// About dialog). Run after changing dependencies: npm run notices

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const json = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

function npmDeps(dir) {
  const pkg = json(join(dir, 'package.json'));
  return Object.keys(pkg.dependencies ?? {})
    .sort()
    .map((name) => {
      const p = json(join(dir, 'node_modules', name, 'package.json'));
      const repo = typeof p.repository === 'string' ? p.repository : p.repository?.url;
      let url = (repo ?? p.homepage ?? `https://www.npmjs.com/package/${name}`)
        .replace(/^git\+/, '')
        .replace(/\.git$/, '')
        .replace(/^git:\/\//, 'https://')
        .replace(/^ssh:\/\/git@/, 'https://');
      if (/^[\w.-]+\/[\w.-]+$/.test(url)) url = `https://github.com/${url}`; // "owner/repo" shorthand
      // webR's package.json points to its licence file: binaries GPL-3, JavaScript API MIT.
      const license =
        name === 'webr' ? 'MIT (JavaScript API); GPL-3 (R binaries)' : (p.license ?? 'see package');
      return { name, version: p.version, license, url };
    });
}

const lock = json('scripts/webr/webr-lock.json');

/**
 * The examples' datasets from R packages, bundled with the app (scripts/examples/bundle-data.mjs): each under its
 * package's licence (R's own datasets package: R's licence).
 */
function bundledExampleData() {
  const { datasets, versions } = json('src/examples/bundledData.json');
  const byPackage = new Map();
  for (const key of Object.keys(datasets)) {
    const [, pkg, name] = /^([^:]+)::([^?]+)/.exec(key);
    if (!byPackage.get(pkg)?.includes(name))
      byPackage.set(pkg, [...(byPackage.get(pkg) ?? []), name]);
  }
  const licence = (pkg) =>
    pkg === 'datasets' ? 'GPL-2 | GPL-3 (R)' : (lock.packages[pkg]?.license ?? 'see package');
  const pkgs = [...byPackage.keys()].sort((a, b) => a.localeCompare(b));
  return {
    name: `Datasets of the examples from R packages (${Object.keys(datasets).length} datasets of ${pkgs.length} packages)`,
    where:
      'public/examples/data: copies of what the packages provide, bundled so that an example opens without starting R (scripts/examples/bundle-data.mjs; checked against R by src/examples/bundledData.webr.test.ts)',
    license: `each under its package’s licence: ${pkgs.map((p) => `${p} ${licence(p)}`).join('; ')}`,
    credit: `Distributed with the R packages (versions read: src/examples/bundledData.json): ${pkgs
      .map((p) => `${p} ${versions[p] ?? ''} (${byPackage.get(p).join(', ')})`)
      .join('; ')}. Each example links to its documentation and the dataset’s original source.`,
    url: '',
  };
}
// (dynamic: the CRAN release is archived; the app ships a build of the maintained repository at a pinned commit, see scripts/webr/fetch.mjs)
const UPSTREAM = {
  nloptr: 'https://github.com/astamm/nloptr',
  sass: 'https://github.com/rstudio/sass',
  vroom: 'https://github.com/tidyverse/vroom',
  dynamic: 'https://github.com/melissagwolf/dynamic/tree/90aa51f7cd34d7de936dc36ff99a7b8363ed10d7',
};
// Packages the browser's R runs in a build patched by PLS Studio (scripts/webr/fetch.mjs PATCHED; the patch is
// scripts/webr/vendor/<name>_<version>.patch and the modified source is served with the app, public/webr/src, as
// AGPL-3 and GPL-3 require): one hard import made a suggested package loaded on demand, nothing else.
const PATCHED = {
  dynamic:
    'GenOrd moved from Imports to Suggests, loaded when likertHB2() needs it (GenOrd imported cubature, whose WebAssembly build webR cannot load)',
  GenOrd:
    'cubature moved from Imports to Suggests, loaded when pmvt.alt() (a Student’s t copula with a non-integer df) needs it (cubature’s WebAssembly build webR cannot load)',
};
const data = {
  app: {
    name: 'PLS Studio',
    license: 'GPL-2.0-or-later',
    url: 'https://github.com/stolucc/pls-studio',
  },
  npm: npmDeps('.'),
  server: npmDeps('server'),
  webr: {
    version: lock.webr,
    r: lock.r,
    license: 'GPL-3 (webR binaries, including R); MIT (webR JavaScript API)',
    url: `https://github.com/r-wasm/webr/releases/tag/v${lock.webr}`,
  },
  rPackages: Object.entries(lock.packages).map(([name, p]) => ({
    name,
    version: p.version,
    license: p.license,
    url: UPSTREAM[name] ?? `https://cran.r-project.org/package=${name}`,
    ...(PATCHED[name]
      ? { patched: PATCHED[name], patch: `scripts/webr/vendor/${name}_${p.version}.patch` }
      : {}),
  })),
  fonts: [
    { name: 'Inter', license: 'OFL-1.1', url: 'https://github.com/rsms/inter' },
    {
      name: 'JetBrains Mono',
      license: 'OFL-1.1',
      url: 'https://github.com/JetBrains/JetBrainsMono',
    },
  ],
  datasets: [
    {
      name: 'Gamification in software engineering (covariance and NACOV matrices)',
      where: 'src/examples/emse-*.csv, validation fixtures',
      license: 'CC BY 4.0',
      credit:
        'Stol, K., Schaarschmidt, M. & Goldblit, S. (2022). Gamification in software engineering: the mediating role of developer engagement and job satisfaction. Empirical Software Engineering 27:35. Replication package: doi:10.5281/zenodo.6322761',
      url: 'https://doi.org/10.5281/zenodo.6322761',
    },
    {
      name: 'PoliticalDemocracy (Bollen 1989)',
      where: 'src/examples/political_democracy.csv, validation fixtures',
      license: 'GPL (>= 2), from the lavaan package',
      credit:
        'Bollen, K. A. (1989). Structural Equations with Latent Variables. Wiley. Distributed with lavaan (Rosseel 2012).',
      url: 'https://cran.r-project.org/package=lavaan',
    },
    {
      name: 'HolzingerSwineford1939',
      where: 'validation fixtures',
      license: 'GPL (>= 2), from the lavaan package',
      credit: 'Holzinger, K. & Swineford, F. (1939). Distributed with lavaan.',
      url: 'https://cran.r-project.org/package=lavaan',
    },
    {
      name: 'mobi and corp_rep_data',
      where:
        'validation fixtures; mobi also shipped with the examples estimated by the built-in engine',
      license: 'GPL-3, from the seminr package',
      credit:
        'ECSI mobile phone data (Tenenhaus et al. 2005) and corporate reputation data (Hair et al. 2021), distributed with seminr.',
      url: 'https://cran.r-project.org/package=seminr',
    },
    {
      name: 'satisfaction and threecommonfactors',
      where: 'validation fixtures',
      license: 'GPL-3, from the cSEM package',
      credit: 'Distributed with cSEM (Rademaker & Schuberth).',
      url: 'https://cran.r-project.org/package=cSEM',
    },
    {
      name: 'Customer experience example',
      where: 'generated in the app (src/sample.ts)',
      license: 'GPL-2.0-or-later (synthetic)',
      credit: 'Synthetic data generated by PLS Studio.',
      url: '',
    },
    {
      name: 'bfi',
      where: 'public/examples/samples/bfi.csv (the parcels example)',
      license: 'GPL (>= 2), from the psych package',
      credit:
        'Revelle, W. psych: Procedures for Psychological, Psychometric, and Personality Research; the SAPA project’s Big Five items',
    },
    bundledExampleData(),
    {
      name: 'Example files shipped in R packages (iris.sav, datasets.xlsx)',
      where: 'read at run time from the packages in the browser (not stored here)',
      license: 'per package (haven, readxl)',
      credit:
        'The SPSS and Excel example files of haven and readxl; each example links to its documentation.',
      url: '',
    },
    {
      name: 'NCA example data (nca.example)',
      where: 'public/examples/nca, validation fixtures',
      license: 'GPL (>= 3), from the NCA package',
      credit:
        'Distributed with NCA (Dul); shipped with the app because NCA cannot run in the browser.',
      url: 'https://cran.r-project.org/package=NCA',
    },
    {
      name: 'RSA example data (motcon)',
      where: 'public/examples/rsa, validation fixtures',
      license: 'GPL (>= 2), from the RSA package',
      credit:
        'Distributed with RSA (Schönbrodt & Humberg); shipped with the app because RSA cannot run in the browser.',
      url: 'https://cran.r-project.org/package=RSA',
    },
    {
      name: 'Mplus User’s Guide example data',
      where:
        'not distributed: downloaded from statmodel.com each time an example is opened (passed through by the PLS Studio server or the desktop helper, nothing stored); tests: .cache/mplus (npm run data:fetch)',
      license:
        'Simulated data published with the Mplus User’s Guide examples at statmodel.com (no licence stated, so not redistributed)',
      credit:
        'Muthén, L. K. & Muthén, B. O. (1998–2017). Mplus User’s Guide (8th ed.). Los Angeles, CA: Muthén & Muthén. Generated data of the user’s guide examples, read from the guide’s input and data files when an example opens; each example links to its page.',
      url: 'https://www.statmodel.com/ugexcerpts.shtml',
    },
    {
      name: 'RI-CLPM tutorial data (RICLPM.dat)',
      where:
        'not distributed: downloaded from the tutorial’s GitHub repository (pinned commit) each time the example is opened; tests: .cache/riclpm (npm run data:fetch)',
      license:
        'Simulated data in github.com/JeroenDMulder/RI-CLPM (no licence stated, so not redistributed)',
      credit:
        'Mulder, J. D. & Hamaker, E. L. (2021). Three extensions of the random intercept cross-lagged panel model. Structural Equation Modeling, 28(4), 638–648. Tutorial data from the authors’ repository.',
      url: 'https://github.com/JeroenDMulder/RI-CLPM',
    },
    {
      name: 'Tables from R help pages (sleep, RoundingTimes, plastic film, tuna, party identification, job satisfaction, Mendel’s cross, five categories, Conover’s peas, Cohen’s table, Shrout & Fleiss’s ratings)',
      where: 'public/examples/tests, public/examples/bayes, validation fixtures',
      license: 'GPL (>= 2), from R’s datasets and stats help pages and the psych package',
      credit:
        'The data the R help pages (?t.test, ?friedman.test, ?summary.manova, ?cor.test, ?chisq.test, ?fisher.test, ?binom.test; psych’s ?cohen.kappa and ?ICC) type in and analyse, coded as there.',
      url: 'https://www.r-project.org',
    },
    {
      name: 'Polit & Beck’s (2006) Table 1 (fictitious content-validity ratings: 10 items, 3 experts)',
      where: 'public/examples/tests/polit2006.csv',
      license:
        'A worked example printed in the article (fictitious ratings, re-coded as 4 = relevant, 2 = not)',
      credit:
        'Polit, D. F. & Beck, C. T. (2006). The content validity index: Are you sure you know what’s being reported? Critique and recommendations. Research in Nursing & Health, 29(5), 489–497.',
      url: 'https://doi.org/10.1002/nur.20147',
    },
    {
      name: 'chickwts, puzzles, raceDolls and a 15-of-25 proportion',
      where: 'public/examples/bayes, validation fixtures',
      license: 'GPL (>= 2), from R’s datasets package and BayesFactor',
      credit:
        'chickwts (R datasets); puzzles and raceDolls distributed with BayesFactor (Morey & Rouder); the proportion of ?proportionBF.',
      url: 'https://cran.r-project.org/package=BayesFactor',
    },
    {
      name: 'HSMiss (Holzinger & Swineford with missing values)',
      where: 'public/examples/mi, validation fixtures',
      license: 'GPL (>= 2), from lavaan and lavaan.mi',
      credit:
        'HolzingerSwineford1939 (lavaan) with the missing values lavaan.mi’s ?lavaan.mi creates.',
      url: 'https://cran.r-project.org/package=lavaan.mi',
    },
    {
      name: 'Dobson (1990) and clotting (McCullagh & Nelder)',
      where: 'public/examples/regression, validation fixtures',
      license: 'GPL (>= 2), from R’s ?glm help page',
      credit: 'The data ?glm types in.',
      url: 'https://www.r-project.org',
    },
    {
      name: 'Monte Carlo sample (Muthén & Muthén 2002 population)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 150 drawn with lavaan::simulateData from the population of Muthén & Muthén (2002), seed 53487.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Rönkkö & Evermann 2013 population)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 100 per path value (β = 0 and .3) drawn with lavaan::simulateData from the population of Rönkkö & Evermann (2013), seed 2013.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Henseler et al. 2014 conditions)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample per condition (β = .5; N = 500; loadings .5, .7, .9; four constructs) drawn with lavaan::simulateData from the populations of Henseler et al. (2014), seed 2013.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Goodhue, Lewis & Thompson 2012 population)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 90 with normal and one with skewed indicators (skewness 1.75, excess kurtosis 3.75) drawn with lavaan::simulateData from the population of Goodhue et al. (2012), seed 2012.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Henseler, Ringle & Sarstedt 2015 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 250 per population (loadings .7, .9 or .5/.7/.9; factor correlation 1 or .9) drawn with lavaan::simulateData from the populations of Henseler et al. (2015), seed 2015.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Rönkkö & Cho 2022 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 250 per population (three factors of three or nine items; loadings .8 or .9/.6/.3; correlation of the first two 1 or .9) drawn with lavaan::simulateData from the populations of Rönkkö & Cho (2022), seed 2022.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Franke & Sarstedt 2019 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 500 per population (two factors; loadings .71 or .85/.71; factor correlation .85 or .9) drawn with lavaan::simulateData from the populations of Franke & Sarstedt (2019), seed 2019.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Sarstedt et al. 2016 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 250 per population (seven common factors with loadings .5/.5 or .5/.5/.9/.9, or seven composites with weights .4 ×4 or .3/.9) drawn with MASS::mvrnorm from the populations of Sarstedt, Hair, Ringle, Thiele & Gudergan (2016), seed 2016.',
      url: '',
    },
    {
      name: 'Monte Carlo sample (Dijkstra & Henseler 2015 population)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 500 (five common factors, 20 indicators) drawn with lavaan::simulateData from the population of Dijkstra & Henseler (2015), Figure 4, seed 2015.',
      url: '',
    },
    {
      name: 'Monte Carlo sample (Rhemtulla et al. 2020, composite population)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 250 (X → M → Y, .6 each; M an error-free composite of three components correlated .5) drawn with MASS::mvrnorm, after Part A of Rhemtulla, van Bork & Borsboom (2020), seed 2020.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Aguirre-Urreta et al. 2013 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 300 per population (three common factors of three indicators, loadings around .6 or .4) drawn with lavaan::simulateData from the populations of Aguirre-Urreta, Marakas & Ellis (2013), Figure 4, seed 2013.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Aguirre-Urreta & Rönkkö 2018 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 250 per population (four common factors predicting a fifth, three indicators each loading .7, .8 and .9; predictors uncorrelated or correlated .3) drawn with lavaan::simulateData from the simple model of Aguirre-Urreta & Rönkkö (2018), seed 2018.',
      url: '',
    },
    {
      name: 'Population sample (Beribisky & Hancock 2024, Table 2)',
      where: 'public/examples/rmsead',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'Two groups of 5,000 drawn with MASS::mvrnorm (empirical = TRUE, seed 20240801) so that each group’s covariance matrix is the one-factor population of Beribisky & Hancock (2024), Table 2, pattern 1 with twelve indicators (scripts/validation/rmseaD.R).',
      url: 'https://doi.org/10.1177/00131644231202949',
    },
    {
      name: 'Monte Carlo samples (Chin et al. 2003 population)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 100 per design (two common factors and their product predicting a third, 2, 6 or 8 indicators each) drawn in base R from the population of Chin, Marcolin & Newsted (2003), Figure 2, seeds 2003, 2004 and 2005 (one per design).',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Qureshi & Compeau 2009 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'Two groups of 250 per design (four common factors, the baseline and a comparison model of Figure 1, 3 or 6 indicators each) drawn with lavaan::simulateData from the population of Qureshi & Compeau (2009), seeds 2009 and 2010.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Wolf et al. 2013 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 200 per population (a two-factor CFA, a latent mediation model, a single-indicator path model) drawn with lavaan::simulateData from the populations of Wolf, Harrington, Clark & Miller (2013), seed 53487.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Curran et al. 1996 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 200 per population (three factors; severely non-normal, or with two cross-loadings) drawn with lavaan::simulateData from the populations of Curran, West & Finch (1996), seed 1996.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Hu & Bentler 1999 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 250 per population (three factors of five indicators, with or without a cross-loading) drawn with lavaan::simulateData from the populations of Hu & Bentler (1999), seed 1999; one of 250 from their complex population with all three cross-loadings (hu1999-complex3.csv, MASS::mvrnorm, seed 1999, scripts/validation/huBentlerComplexSample.R).',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Chen et al. 2008 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 400 per population model of Chen, Curran, Bollen, Kirby & Paxton (2008), Figures 1-3 (chen2008-m1.csv, -m2.csv, -m3.csv; MASS::mvrnorm, seed 2008, scripts/validation/chen2008Sample.R).',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Bandalos 2002 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One continuous sample of 400 per generating model of Bandalos (2002), Figures 1 and 2 (bandalos2002-m1.csv, -m2.csv; MASS::mvrnorm, seed 2002), and the Model 1 sample cut into categories as each Study 1 condition (bandalos2002-cat<k>-type<t>.csv); scripts/validation/bandalos2002Sample.R.',
      url: '',
    },
    {
      name: 'Monte Carlo sample (Goodhue et al. 2012, Study 4 population)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 150 (seven common factors, loadings .7/.8/.9) drawn with lavaan::simulateData from the population of Goodhue, Lewis & Thompson (2012), Figure 5, seed 2012.',
      url: '',
    },
    {
      name: 'Monte Carlo sample (Kock & Hadaya 2018, Experiment 2 population)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 300 (six common factors, loadings .8) drawn with lavaan::simulateData from the Experiment 2 population of Kock & Hadaya (2018), seed 2018.',
      url: '',
    },
    {
      name: 'Monte Carlo sample (Henseler & Sarstedt 2013 population)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 100 (three common factors in a mediation chain, loadings .6/.7/.8) drawn with lavaan::simulateData from the population of Henseler & Sarstedt (2013), Figure 3, seed 2013.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Reinartz et al. 2009 population)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 250 per condition (six common factors; four indicators with loadings .7, or two with .5) drawn with lavaan::simulateData from the population of Reinartz, Haenlein & Henseler (2009), Figure 1, seed 2009.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Hair et al. 2017 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 250 per population (seven composites with weights .1/.3/.5/.7 or .25 ×8) drawn with MASS::mvrnorm from the populations of Hair, Hult, Ringle, Sarstedt & Thiele (2017), seed 2017.',
      url: '',
    },
    {
      name: 'Monte Carlo sample (Hwang et al. 2010 population)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 300 (three common factors with cross-loadings) drawn with lavaan::simulateData from the population of Hwang, Malhotra, Kim, Tomiuk & Hong (2010), Figure 1, seed 2010.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Cho, Sarstedt & Hwang 2022 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One sample of 500 per population (the simple model with one draw of the paths; four components with Table S10’s block or four common factors, loadings .6/.7/.8) drawn with MASS::mvrnorm after Cho, Sarstedt & Hwang (2022), seed 2022.',
      url: '',
    },
    {
      name: 'Monte Carlo samples (Rhemtulla, Brosseau-Liard & Savalei 2012 and Flora & Curran 2004 populations)',
      where: 'public/examples/montecarlo',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'One ordinal sample per card, drawn with MASS::mvrnorm from two-factor populations and cut at the papers’ thresholds: Rhemtulla et al. (2012), Model 1, 600 cases (2 and 5 symmetric categories, 5 extremely asymmetric alternating), seed 2012; Flora & Curran (2004), Models 3 and 4, 500 cases, 5 categories, seed 2004 (scripts/validation/ordinalSamples.R).',
      url: '',
    },
    {
      name: 'Simulated survey with common method variance',
      where: 'public/examples/tests/cmv-survey.csv',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'Four constructs of four items (N = 300) with a response style loading .4 on every item, after the design of Richardson, Simmering & Sturman (2009), seed 2009 (scripts/validation/methodVarianceSample.R).',
      url: '',
    },
    {
      name: 'Williams, Hartman & Cavazotte (2010) example data',
      where: 'public/examples/tests/williams-marker.csv',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'Item-level data (N = 148) drawn with MASS::mvrnorm (empirical = TRUE) from the population of the Method-U Model of Williams, Hartman & Cavazotte (2010), Organizational Research Methods 13(3), Table 4 and text, seed 2010 (scripts/validation/williamsSample.R). The study’s own data are not included.',
      url: '',
    },
    {
      name: 'Williams & Anderson (1994) example data',
      where: 'public/examples/tests/williams-anderson-1994.csv',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'Indicator-level data (N = 232) drawn with MASS::mvrnorm (empirical = TRUE) to have exactly the means, standard deviations and correlations published in Williams & Anderson (1994), Journal of Applied Psychology 79(3), Table 1, seed 1994 (scripts/validation/williamsAnderson1994Sample.R). The study’s own data are not included.',
      url: '',
    },
    {
      name: 'Lindell & Whitney (2001) example data',
      where: 'public/examples/tests/lindell-whitney.csv',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'Item-level data (N = 87, four items a scale) drawn with MASS::mvrnorm (empirical = TRUE) so that the scale correlations and coefficient alphas are exactly those of the hypothetical Table 2 of Lindell & Whitney (2001), Journal of Applied Psychology 86(1), seed 2001 (scripts/validation/lindellWhitneySample.R).',
      url: '',
    },
    {
      name: 'Multitrait-multimethod samples (Brown 2015; Green, Goldman & Salovey 1993; Eid 2000)',
      where: 'public/examples/mtmm',
      license: 'GPL-2.0-or-later (generated by PLS Studio)',
      credit:
        'Cases drawn with MASS::mvrnorm (empirical = TRUE) to have published matrices exactly: Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., Table 6.1 (N = 500), seed 2015; Green, Goldman & Salovey (1993), Table 7, as printed in Brown (2015), Figure 6.3 (N = 304), seed 1993; Eid (2000), Psychometrika 65(2), Table 3 (N = 515), seed 2000 (scripts/validation/mtmmSamples.R). Only the correlations, standard deviations and covariances are taken from the publications.',
      url: '',
    },
    {
      name: 'REndo example data (dataCopCont2, dataHetIV, dataHigherMoments, dataLatentIV)',
      where: 'public/examples/rendo, validation fixtures',
      license: 'GPL-3, from the REndo package',
      credit:
        'Simulated data distributed with REndo (Gui, Meierer, Algesheimer & Schilter); shipped with the app because REndo cannot run in the browser.',
      url: 'https://cran.r-project.org/package=REndo',
    },
    {
      name: 'Digman97 (correlation matrices of 14 studies of the Big Five)',
      where: 'public/examples/metasem, validation fixtures',
      license: 'GPL (>= 2), from the metaSEM package',
      credit:
        'Digman, J. M. (1997). Higher-order factors of the Big Five. Journal of Personality and Social Psychology, 73, 1246–1256; distributed with metaSEM (Cheung); shipped with the app because metaSEM cannot run in the browser.',
      url: 'https://cran.r-project.org/package=metaSEM',
    },
    {
      name: 'lgcm (simulated latent growth curve data)',
      where: 'public/examples/semtree, validation fixtures',
      license: 'GPL-3, from the semtree package',
      credit:
        'Simulated data distributed with semtree (Brandmaier, Prindle & Arnold); shipped with the app because semtree cannot run in the browser.',
      url: 'https://cran.r-project.org/package=semtree',
    },
    {
      name: 'randomSlopes (simulated two-level data with random slopes)',
      where: 'public/examples/plssem, validation fixtures',
      license: 'GPL-3, from the plssem package',
      credit:
        'Simulated data distributed with plssem (Kjell Solem Slupphaug); shipped with the app because plssem 0.2.0 does not run in the browser.',
      url: 'https://cran.r-project.org/package=plssem',
    },
    {
      name: 'Brazoria NWR prairie resilience data (Chinese tallow and fire)',
      where: 'validation fixtures',
      license: 'Public domain (U.S. Geological Survey data release, no use constraints)',
      credit:
        'Grace, J. B. (2018). Brazoria NWR prairie resilience data. U.S. Geological Survey data release, doi:10.5066/P9MOHC0C (Grace et al. 2005; used in Grace, Johnson, Lefcheck & Byrnes 2018, Ecosphere 9(6), e02283).',
      url: 'https://doi.org/10.5066/P9MOHC0C',
    },
  ],
  // Publications whose printed numbers the examples use: their matrices (typed from the publication or its companion
  // files) as data, and their printed estimates and fit as the references the validation compares with. Only numbers
  // are used; no text, tables or figures are reproduced.
  publishedSources: [
    {
      credit:
        'Cañizares-Cedeño, L. (2026). CPB Ecuador Universities: Customer Participation Behavior Survey Data (N=429) (Version 3) [Data set and code]. Zenodo.',
      use: 'The bifactor sample project (CC BY 4.0; the 14 items, unchanged).',
      url: 'https://doi.org/10.5281/zenodo.23301690',
    },
    {
      credit:
        'Verisya, A. (2026). Perceptions and Intentions of Designers In Using AI-Based User Interface Design Tools [Data set]. Zenodo.',
      use: 'The TAM sample project (CC BY 4.0; the items used, unchanged).',
      url: 'https://doi.org/10.5281/zenodo.22206708',
    },
    {
      credit:
        'Purba, I. G. D. (2026). Dataset Penelitian Pengaruh Faktor UTAUT terhadap Keputusan Menggunakan SeaBank di Medan [Data set]. Zenodo.',
      use: 'The UTAUT sample project (CC BY 4.0; the items of the eligible respondents, unchanged).',
      url: 'https://doi.org/10.5281/zenodo.21942087',
    },
    {
      credit:
        'Inegbedion, H. et al. (2020). Perception of workload balance and employee job satisfaction in work organisations. Heliyon 6, e03160; data on Dryad (mirrored on Zenodo).',
      use: 'The employee-retention sample project (CC0; the items used).',
      url: 'https://doi.org/10.5061/dryad.612jm6434',
    },
    {
      credit:
        'Muthén, L. K. & Muthén, B. O. (1998–2017). Mplus User’s Guide (8th ed.). Los Angeles, CA: Muthén & Muthén.',
      use: 'The example data (see Datasets) and the printed output of each example, as validation references.',
      url: 'https://www.statmodel.com/ugexcerpts.shtml',
    },
    {
      credit:
        'Kline, R. B. (2023). Principles and Practice of Structural Equation Modeling (5th ed.). New York: Guilford Press.',
      use: 'Correlation matrices, standard deviations and means of the detailed examples (companion files) and the chi-squares of their output.',
      url: 'https://www.guilford.com/add/kline',
    },
    {
      credit:
        'Brown, T. A. (2015). Confirmatory Factor Analysis for Applied Research (2nd ed.). New York: Guilford Press.',
      use: 'Correlations and standard deviations of the examples (companion site) and printed results.',
      url: 'https://sites.bu.edu/tabrown/cfabook/',
    },
    {
      credit: 'Bollen, K. A. (1989). Structural Equations with Latent Variables. New York: Wiley.',
      use: 'Covariance and correlation matrices of the worked examples and printed estimates.',
      url: '',
    },
    {
      credit:
        'Bollen, K. A. & Curran, P. J. (2004). Autoregressive latent trajectory (ALT) models: a synthesis of two traditions. Sociological Methods & Research, 32(3), 336–383.',
      use: 'The artificial covariance matrix of the illustration.',
      url: 'https://doi.org/10.1177/0049124103260222',
    },
    {
      credit:
        'Hayduk, L. A. (1987). Structural Equation Modeling with LISREL: Essentials and Advances. Baltimore: Johns Hopkins University Press.',
      use: 'Covariance matrices, means and reliabilities of the smoking examples, and printed results.',
      url: '',
    },
    {
      credit:
        'Bentler, P. M. (2006). EQS 6 Structural Equations Program Manual. Encino, CA: Multivariate Software.',
      use: 'Data printed in the manual’s input files and the chi-squares it prints.',
      url: '',
    },
    {
      credit:
        'Jöreskog, K. G. & Sörbom, D. LISREL user’s guides (Scientific Software International): Kerckhoff (1974) and Hodge & Treiman (1968) correlation matrices.',
      use: 'Data of the Kerckhoff and MIMIC examples.',
      url: '',
    },
    {
      credit:
        'Schumacker, R. E. & Lomax, R. G. (2004). A Beginner’s Guide to Structural Equation Modeling (2nd ed.). Mahwah, NJ: Erlbaum.',
      use: 'Printed results of the MIMIC example.',
      url: '',
    },
    {
      credit:
        'SAS Institute Inc. SAS/STAT User’s Guide: The CALIS Procedure. Thurstone & Thurstone (1941) mental tests.',
      use: 'Correlation matrix and printed results of the second-order example.',
      url: '',
    },
    {
      credit:
        'Wheaton, B., Muthén, B., Alwin, D. F. & Summers, G. F. (1977). Assessing reliability and stability in panel models. Sociological Methodology, 8, 84–136.',
      use: 'Covariance matrix (as in lavaan’s ?getCov).',
      url: '',
    },
    {
      credit:
        'Duncan, O. D., Haller, A. O. & Portes, A. (1968). Peer influences on aspirations: a reinterpretation. American Journal of Sociology, 74(2), 119–137.',
      use: 'Correlation matrix (as in the sem package’s documentation).',
      url: '',
    },
    {
      credit:
        'Hair, J. F., Hult, G. T. M., Ringle, C. M., Sarstedt, M., Danks, N. P. & Ray, S. (2021). Partial Least Squares Structural Equation Modeling (PLS-SEM) Using R. Cham: Springer (open access).',
      use: 'Printed results of the corporate reputation models, as validation references.',
      url: 'https://doi.org/10.1007/978-3-030-80519-7',
    },
    {
      credit:
        'Monecke, A. & Leisch, F. (2012). semPLS: structural equation modeling using partial least squares. Journal of Statistical Software, 48(3).',
      use: 'Printed path coefficients and loadings of the ECSI model, as validation references.',
      url: 'https://doi.org/10.18637/jss.v048.i03',
    },
    {
      credit:
        'Hayes, A. F. (2022). Introduction to Mediation, Moderation, and Conditional Process Analysis (3rd ed.). New York: Guilford Press.',
      use: 'The numbering of the PROCESS models; PROCESS for R as a validation reference.',
      url: 'https://www.processmacro.org',
    },
  ],
  // Products named in the app or its documentation, to say whose methods, defaults or results PLS Studio follows or
  // compares with. None is affiliated with PLS Studio.
  trademarks: [
    { name: 'Mplus', owner: 'Muthén & Muthén' },
    { name: 'SmartPLS', owner: 'SmartPLS GmbH' },
    {
      name: 'IBM SPSS Statistics, IBM SPSS Amos',
      owner: 'International Business Machines Corporation',
    },
    { name: 'Stata', owner: 'StataCorp LLC' },
    { name: 'SAS, SAS/STAT', owner: 'SAS Institute Inc.' },
    { name: 'LISREL', owner: 'Scientific Software International, Inc.' },
    { name: 'EQS', owner: 'Multivariate Software, Inc.' },
    { name: 'ADANCO', owner: 'Composite Modeling GmbH & Co. KG' },
    { name: 'JASP', owner: 'the JASP team, University of Amsterdam' },
    { name: 'PROCESS', owner: 'Andrew F. Hayes (the PROCESS macro)' },
    { name: 'Microsoft Excel, Microsoft Word', owner: 'Microsoft Corporation' },
    { name: 'Google', owner: 'Google LLC' },
  ],
  trademarkNotice:
    'Product and company names are used only to identify the software whose methods, defaults, file formats, diagram styles or published results PLS Studio follows, reads, resembles or compares with. They are trademarks or registered trademarks of their owners. PLS Studio is independent software: it is not affiliated with, endorsed by or sponsored by any of them, and it does not include or reproduce their software.',
};
writeFileSync(
  join(ROOT, 'src', 'generated', 'third-party.json'),
  JSON.stringify(data, null, 1) + '\n',
);

const table = (rows, cols) =>
  [
    `| ${cols.map((c) => c[0]).join(' | ')} |`,
    `|${cols.map(() => '---').join('|')}|`,
    ...rows.map(
      (r) => `| ${cols.map((c) => String(c[1](r) ?? '').replace(/\|/g, '\\|')).join(' | ')} |`,
    ),
  ].join('\n');
writeFileSync(
  join(ROOT, 'THIRD_PARTY_NOTICES.md'),
  [
    '# Third-party notices',
    '',
    'PLS Studio is licensed under GPL-2.0-or-later (see LICENSE). It uses the components below, which keep their own licences.',
    'This file is generated by `npm run notices`.',
    '',
    '## R runtime and packages (served to the browser)',
    '',
    `webR ${data.webr.version} (R ${data.webr.r}): ${data.webr.license}. ${data.webr.url}`,
    '',
    'The R packages below are downloaded at build time (`npm run webr:fetch`, versions pinned in scripts/webr/webr-lock.json) and served with the app, together with the source of each version (public/webr/src: CRAN source tarballs and the webR release source). Development builds without a CRAN release link to their upstream repository.',
    '',
    table(data.rPackages, [
      ['Package', (r) => r.name],
      ['Version', (r) => r.version],
      ['Licence', (r) => r.license],
      ['Source', (r) => r.url],
    ]),
    '',
    'Two of them run in the browser in a build patched by PLS Studio so that they load in webR (cubature’s WebAssembly build cannot be loaded there); each patch turns one hard import into a suggested package loaded on demand, and changes nothing else. The patches are in scripts/webr/vendor, and the modified source of each is the one served with the app (public/webr/src), as its licence requires of a modified version:',
    '',
    ...data.rPackages
      .filter((r) => r.patched)
      .map((r) => `- ${r.name} ${r.version} (${r.license}): ${r.patched}. Patch: ${r.patch}.`),
    '',
    '## npm packages (bundled with the app)',
    '',
    table(data.npm, [
      ['Package', (r) => r.name],
      ['Version', (r) => r.version],
      ['Licence', (r) => r.license],
      ['Source', (r) => r.url],
    ]),
    '',
    '## npm packages (collaboration server)',
    '',
    table(data.server, [
      ['Package', (r) => r.name],
      ['Version', (r) => r.version],
      ['Licence', (r) => r.license],
      ['Source', (r) => r.url],
    ]),
    '',
    '## Fonts',
    '',
    table(data.fonts, [
      ['Font', (r) => r.name],
      ['Licence', (r) => r.license],
      ['Source', (r) => r.url],
    ]),
    '',
    '## Datasets',
    '',
    table(data.datasets, [
      ['Data', (r) => r.name],
      ['Where', (r) => r.where],
      ['Licence', (r) => r.license],
      ['Credit', (r) => r.credit],
    ]),
    '',
    '## Published sources',
    '',
    'The examples use numbers from these publications: matrices typed from the publication or its companion files as data, and printed estimates and fit statistics as the references the validation compares with. Only numbers are used; no text, tables or figures are reproduced.',
    '',
    table(data.publishedSources, [
      ['Source', (r) => r.credit],
      ['Used for', (r) => r.use],
      ['Link', (r) => r.url],
    ]),
    '',
    '## Trademarks',
    '',
    data.trademarkNotice,
    '',
    table(data.trademarks, [
      ['Name', (r) => r.name],
      ['Owner', (r) => r.owner],
    ]),
    '',
  ].join('\n'),
);
console.log(
  `Notices: ${data.npm.length} app + ${data.server.length} server npm packages, ${data.rPackages.length} R packages.`,
);
