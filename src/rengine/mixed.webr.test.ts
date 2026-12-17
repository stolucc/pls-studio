// Mixed models in webR against native R (scripts/validation/mixed.R, plain
// package calls): lme4 + lmerTest on sleepstudy (?lmer) with Nakagawa R² from
// performance::r2_nakagawa; lcmm growth mixture models on data_hlme (?hlme).
// Native lme4 1.1-37 / lcmm 2.2.1; webR lme4 2.0-6 / lcmm 2.2.2.
// Run with npm run test:webr.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import commonR from './R/common.R?raw';
import { gmmR, gmmScriptR, lmmR, lmmScriptR, type GmmInput, type LmmInput } from './mixed';
import { helperLibrary } from './nativeR';
import { callJson, withR } from './runtime';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const DIR = join(__dirname, '..', 'engine', '__fixtures__', 'mixed');
const ref = JSON.parse(readFileSync(join(DIR, 'reference.json'), 'utf8'));
const sleep = parseCsv(readFileSync(join(DIR, 'sleepstudy.csv'), 'utf8')).dataset;
const hlme = parseCsv(readFileSync(join(DIR, 'data_hlme.csv'), 'utf8')).dataset;

describe('multilevel regression (lme4)', () => {
  const input: LmmInput = {
    outcome: 'Reaction',
    predictors: ['Days'],
    cluster: 'Subject',
    slopes: ['Days'],
    center: 'none',
    estimation: 'REML',
  };
  it('random intercepts and slopes equal native lme4 / lmerTest / performance', async () => {
    const r = await lmmR(sleep, input);
    expect(r.n).toBe(180);
    expect(r.clusters).toBe(18);
    const names: Record<string, string> = { '(Intercept)': 'Intercept', Days: 'Days' };
    for (const f of ref.lmm.fixed) {
      const mine = r.fixed.find((x) => x.term === names[f.term])!;
      expect(mine.est).toBeCloseTo(f.est, 5);
      expect(mine.se).toBeCloseTo(f.se, 4);
      expect(mine.df).toBeCloseTo(f.df, 2);
      expect(mine.p / f.p).toBeCloseTo(1, 3);
      // (95% intervals with the Satterthwaite df, as lmerTest's contest1D(confint = TRUE); not normal Wald ones)
      expect(mine.ciLow).toBeCloseTo(f.ciLow, 3);
      expect(mine.ciHigh).toBeCloseTo(f.ciHigh, 3);
    }
    for (const v of ref.lmm.random) {
      const mine = r.random.find((x) =>
        v.grp === 'Residual'
          ? x.group === 'Residual'
          : x.group === v.grp &&
            x.a === (v.var1 === '(Intercept)' ? 'Intercept' : v.var1) &&
            x.b === (v.var2 == null ? null : v.var2 === '(Intercept)' ? 'Intercept' : v.var2),
      )!;
      expect(mine, JSON.stringify(v)).toBeTruthy();
      expect(mine.variance).toBeCloseTo(v.vcov, 2);
    }
    expect(r.icc).toBeCloseTo(ref.lmm.icc, 6);
    expect(r.r2!.marginal).toBeCloseTo(ref.lmm.r2.marginal, 5);
    expect(r.r2!.conditional).toBeCloseTo(ref.lmm.r2.conditional, 5);
    expect(r.logLik).toBeCloseTo(ref.lmm.logLik, 4);
    expect(r.slopeTest!.chisq).toBeCloseTo(ref.lmm.slopeTest.chisq, 3);
    expect(r.slopeTest!.df).toBe(2);
    expect(r.lines!.intercepts).toHaveLength(18);
    const script = await lmmScriptR(sleep, input);
    expect(script).toContain(
      'fit <- lmer(Reaction ~ Days + (1 + Days | Subject), data = data, REML = TRUE)',
    );
  }, 900_000);

  it('uncorrelated slopes (the general version): 95% intervals with the Satterthwaite df, as lmerTest’s contest1D', async () => {
    const r = await lmmR(sleep, { ...input, independent: ['Days'] });
    // (native lmerTest 3.2.1: lmer(Reaction ~ Days + (1 | Subject) + (0 + Days | Subject)), contest1D(confint = TRUE))
    const want: Record<string, [number, number]> = {
      Intercept: [236.948371650654, 265.861838046315],
      Days: [7.19277083933165, 13.7418010798601],
    };
    for (const [term, [lo, hi]] of Object.entries(want)) {
      const f = r.fixed.find((x) => x.term === term)!;
      expect(f.ciLow, `${term} lower`).toBeCloseTo(lo, 3);
      expect(f.ciHigh, `${term} upper`).toBeCloseTo(hi, 3);
    }
  }, 900_000);

  it('shrinkage: each subject’s own least-squares line (lme4::lmList) against its empirical Bayes line (coef)', async () => {
    const r = await lmmR(sleep, input);
    const l = r.lines!;
    expect(l.ols!.n).toEqual(Array(18).fill(10));
    // Desktop lme4 1.1: coef(lmList(Reaction ~ Days | Subject, sleepstudy)) and coef(fm1)$Subject, subjects 308–310.
    const REF = [
      [244.1926691, 21.764702424, 253.6636558, 19.666261725],
      [205.0549455, 2.261785455, 211.0063668, 1.847605344],
      [203.4842255, 6.114898788, 212.4446959, 5.01842949],
    ];
    REF.forEach(([oa, ob, a, b], i) => {
      expect(l.ols!.intercepts[i]).toBeCloseTo(oa, 6);
      expect(l.ols!.slopes[i]).toBeCloseTo(ob, 7);
      expect(l.intercepts[i]).toBeCloseTo(a, 3);
      expect(l.slopes[i]).toBeCloseTo(b, 3);
    });
    // (the slopes' standard deviation: 6.558 own lines, 5.455 empirical Bayes)
    const sd = (v: number[]) => {
      const m = v.reduce((a, b) => a + b, 0) / v.length;
      return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
    };
    expect(sd(l.ols!.slopes as number[])).toBeCloseTo(6.558227, 5);
    expect(sd(l.slopes)).toBeCloseTo(5.455216, 3);
  }, 900_000);

  it('within / between: cluster-mean centring with cluster means, as plain lme4 code', async () => {
    // Unbalanced (later days missing for odd subjects), so the cluster means of Days differ.
    const keep = Array.from({ length: sleep.cols[0].length }, (_, i) => i).filter(
      (i) => !(sleep.cols[2][i] % 2 === 1 && sleep.cols[1][i] > 6),
    );
    const unbalanced = {
      names: sleep.names,
      cols: sleep.cols.map((c) => Float64Array.from(keep, (i) => c[i])),
    };
    const r = await lmmR(unbalanced, { ...input, slopes: [], center: 'cluster', estimation: 'ML' });
    // (two fixed slopes, Days and its cluster mean: no single least-squares line per cluster to shrink)
    expect(r.lines!.ols).toBeUndefined();
    const own = (await withR(['jsonlite', 'lme4'], { common: commonR }, (webR) =>
      callJson(
        webR,
        `
      d <- lme4::sleepstudy; s <- as.integer(as.character(d$Subject)); d <- d[!(s %% 2 == 1 & d$Days > 6), ]
      d$Days_cm <- ave(d$Days, d$Subject); d$Days_w <- d$Days - d$Days_cm
      f <- lme4::lmer(Reaction ~ Days_w + Days_cm + (1 | Subject), d, REML = FALSE)
      ps_json(list(n = nrow(d), fe = unname(lme4::fixef(f)), ll = as.numeric(logLik(f))))`,
        null,
      ),
    )) as { n: number; fe: number[]; ll: number };
    expect(r.n).toBe(own.n);
    expect(r.fixed.map((f) => f.term)).toEqual(['Intercept', 'Days', 'Days (cluster mean)']);
    r.fixed.forEach((f, i) => expect(f.est).toBeCloseTo(own.fe[i], 6));
    expect(r.logLik).toBeCloseTo(own.ll, 6);
  }, 900_000);
});

describe('growth mixture models (lcmm)', () => {
  it('1-3 classes on long data equal native lcmm with gridsearch', async () => {
    const r = await gmmR(hlme, {
      format: 'long',
      subject: 'ID',
      time: 'Time',
      outcome: 'Y',
      covariates: ['X1'],
      shape: 'linear',
      random: 'slope',
      classes: [1, 2, 3],
      nrep: 50,
      seed: 1,
    });
    expect(r.n).toBe(100);
    expect(r.models.map((m) => m.k)).toEqual([1, 2, 3]);
    for (const m of r.models) {
      const n = ref.gmm.models[String(m.k)];
      expect(m.logLik, `k = ${m.k}`).toBeCloseTo(n.logLik, 2);
      expect(m.bic).toBeCloseTo(n.bic, 2);
      expect(m.npar).toBe(n.npar);
      expect([...m.shares].sort()).toEqual(
        [...(Array.isArray(n.shares) ? n.shares : [n.shares])].sort(),
      );
      expect(m.trajectories).toHaveLength(m.k);
      expect(m.trajectories[0]).toHaveLength(41);
    }
    expect(r.models[1].params.some((p) => p.name === 'X1')).toBe(true);
    expect(r.models[2].params.slice(0, 2).map((p) => p.name)).toEqual([
      'membership: class 1 vs 3',
      'membership: class 2 vs 3',
    ]);
    expect(r.models[1].entropy).toBeGreaterThan(0);
  }, 1_800_000);

  it('wide data are reshaped to long', async () => {
    // Four occasions per person: two classes of linear change.
    const n = 120,
      times = [0, 1, 2, 3];
    const cols = times.map((t) =>
      Float64Array.from(
        { length: n },
        (_, i) =>
          (i < 60 ? 10 + 0.2 * t : 12 - 1.5 * t) +
          Math.sin(i * 7.3 + t) * 0.8 +
          Math.cos(i * 1.7) * 0.6,
      ),
    );
    const data = { names: ['y0', 'y1', 'y2', 'y3'], cols };
    const r = await gmmR(data, {
      format: 'wide',
      measures: ['y0', 'y1', 'y2', 'y3'],
      times,
      covariates: [],
      shape: 'linear',
      random: 'intercept',
      classes: [1, 2],
      nrep: 5,
      seed: 3,
    });
    expect(r.observations).toBe(480);
    expect(r.observedTimes).toEqual(times);
    const two = r.models[1];
    expect([...two.shares].sort()).toEqual([0.5, 0.5]);
    expect(two.observed).toHaveLength(2);
    expect(two.bic).toBeLessThan(r.models[0].bic);
    const script = await gmmScriptR(data, {
      format: 'wide',
      measures: ['y0', 'y1', 'y2', 'y3'],
      times,
      covariates: [],
      shape: 'linear',
      random: 'intercept',
      classes: [1, 2],
      nrep: 5,
      seed: 3,
    });
    expect(script).toContain('Wide to long');
    expect(script).toContain('gridsearch(rep = 5');
  }, 1_800_000);

  // (ten persons, three occasions each: one class can be estimated, three cannot; a failing number of classes once
  // stopped the whole card, the one-class solution with it, with lcmm's raw message. Two classes depend on the lcmm
  // version: native lcmm 2.2.1 stops ("NA/NaN/Inf in foreign function call"), webR's 2.2.2 converges with one
  // person in the second class.)
  it('a number of classes lcmm cannot estimate is reported, and the others are kept', async () => {
    const col = (s: string) =>
      Float64Array.from(s.split(','), (v) => (v === 'NA' ? NaN : Number(v)));
    const few = {
      names: ['ID', 'Y', 'Time', 'X1'],
      cols: [
        col('1,1,1,2,2,2,3,3,3,4,4,4,4,5,5,5,6,6,6,7,7,7,8,8,8,9,9,9,10,10'),
        col(
          '22.82,20.622,18.34,24.39,NA,18.188,NA,19.423,17.428,21.491,17.971,16.522,NA,32.326,32.358,29.236,18.174,13.88,9.725,32.358,29.213,26.755,26.724,24.877,NA,25.582,23.411,21.151,32.469,34.306',
        ),
        col(
          '1.831,3.831,5.831,0.089,2.089,4.089,1.678,3.678,5.678,0.346,NA,4.346,6.346,1.135,3.135,5.135,NA,3.047,5.047,NA,2.306,4.306,1.799,3.799,5.799,0.965,2.965,4.965,0.385,2.385',
        ),
        col('1,NA,1,1,1,1,0,0,0,0,0,0,0,1,1,1,0,0,0,NA,1,1,1,1,1,1,NA,1,1,1'),
      ],
    };
    const input: GmmInput = {
      format: 'long',
      subject: 'ID',
      time: 'Time',
      outcome: 'Y',
      covariates: ['X1'],
      shape: 'linear',
      random: 'slope',
      classes: [1, 2, 3],
      nrep: 50,
      seed: 1,
    };
    const r = await gmmR(few, input);
    const estimated = r.models.map((m) => m.k);
    const failed = r.failed?.map((f) => f.k) ?? [];
    expect(estimated[0]).toBe(1);
    expect(failed).toContain(3);
    // every number of classes asked for is either kept or reported, never both, never lost
    expect([...estimated, ...failed].sort()).toEqual([1, 2, 3]);
    expect(r.failed?.every((f) => f.message.length > 0)).toBe(true);
    // The script keeps the same shape: the failed numbers of classes left out of the summary, and listed.
    const script = await gmmScriptR(few, input);
    expect(script).toContain('failed <- list()');
    expect(script).toContain('do.call(summarytable, c(lapply(estimated, as.name)');
  }, 900_000);

  it('refuses a person column that does not identify persons', async () => {
    // X2 is 0/1: two "persons" with many rows at the same times would crash lcmm's compiled code.
    const base = {
      format: 'long' as const,
      time: 'Time',
      outcome: 'Y',
      covariates: [],
      shape: 'linear' as const,
      random: 'slope' as const,
      classes: [1, 2],
      nrep: 5,
      seed: 1,
    };
    await expect(gmmR(hlme, { ...base, subject: 'X2' })).rejects.toThrow(/Only 2 persons/);
    // A column name with quotes stays inside the R string.
    const odd = {
      ...hlme,
      names: hlme.names.map((n) => (n === 'X2' ? 'X2"); stop("injected' : n)),
    };
    await expect(gmmR(odd, { ...base, subject: 'X2"); stop("injected' })).rejects.toThrow(
      /Only 2 persons/,
    );
    // Two rows of one person at the same time: a warning, not an error.
    const dup = {
      names: [...hlme.names],
      cols: hlme.cols.map((c, j) =>
        Float64Array.from([...c, c[0]], (v, i) =>
          i === c.length && hlme.names[j] === 'Y' ? v + 1 : v,
        ),
      ),
    };
    const w = await gmmR(dup, { ...base, subject: 'ID', classes: [1] });
    expect(w.warnings.some((x) => /two rows at the same time/.test(x))).toBe(true);
    // The session still works afterwards.
    const ok = await gmmR(hlme, { ...base, subject: 'ID', classes: [1] });
    expect(ok.n).toBe(100);
  }, 900_000);

  it('after a crash of compiled code, R is restarted for the next calculation', async () => {
    // lcmm's Fortran code fails in WebAssembly for two "persons" with 160+ rows each (native R copes).
    const crash = withR(['jsonlite', 'lcmm'], { common: commonR }, (webR) =>
      callJson(
        webR,
        `
      suppressPackageStartupMessages(library(lcmm)); m <- hlme(Y ~ Time, random = ~ Time, subject = "X2", ng = 1, data = data_hlme); ps_json(m$conv)`,
        null,
      ),
    );
    await expect(crash).rejects.toThrow(/R has been restarted/);
    const ok = await gmmR(hlme, {
      format: 'long',
      subject: 'ID',
      time: 'Time',
      outcome: 'Y',
      covariates: [],
      shape: 'linear',
      random: 'slope',
      classes: [1, 2],
      nrep: 5,
      seed: 1,
    });
    expect(ok.models[1].logLik).toBeLessThan(0);
  }, 900_000);

  // (desktop R only: Rscript runs the exported script as a user would; its report gave summarytable the list of the
  // larger models as one argument, and the script stopped at "length of 'dimnames' [1] not equal to array extent")
  it.runIf(process.env.PS_NATIVE_R)(
    'the exported script runs and its summary table shows the app’s BICs',
    async () => {
      const input: GmmInput = {
        format: 'long',
        subject: 'ID',
        time: 'Time',
        outcome: 'Y',
        covariates: ['X1'],
        shape: 'linear',
        random: 'slope',
        classes: [1, 2, 3],
        nrep: 50,
        seed: 1,
      };
      const r = await gmmR(hlme, input);
      const dir = mkdtempSync(join(tmpdir(), 'ps-gmm-'));
      try {
        writeFileSync(join(dir, 'script.R'), await gmmScriptR(hlme, input));
        const libs = [helperLibrary(), process.env.R_LIBS].filter(Boolean).join(':');
        const out = execFileSync('Rscript', ['--vanilla', 'script.R'], {
          cwd: dir,
          env: { ...process.env, R_LIBS: libs },
          encoding: 'utf8',
          stdio: 'pipe',
        });
        for (const m of r.models) {
          // (row: name, G, loglik, npm, BIC, ...)
          const row = out.split('\n').find((l) => l.startsWith(`classes_${m.k} `));
          expect(row, `k = ${m.k}`).toBeDefined();
          const [, g, , npm, bic] = row!.trim().split(/\s+/);
          expect(Number(g)).toBe(m.k);
          expect(Number(npm)).toBe(m.npar);
          expect(Number(bic)).toBeCloseTo(m.bic, 2);
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    900_000,
  );
});
