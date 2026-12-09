// Computational reproducibility (after Lakens, Improving Your Statistical Inferences, chapter 14): the numbers in his
// main_analysis.Rmd for the Stroop data, computed from the raw data as the R Markdown file computes them, so that a
// choice (which year, which outliers) visibly changes the report; and his advice on naming files.

import { tTestP } from '../engine/stats';
import { hasUnpaddedNumber, stemOf } from './naming';

export interface StroopChoices {
  /** Analyse one year, or both (null). */
  year: number | null;
  /** Exclude participants whose difference lies more than this many SDs from the mean difference (null: none). */
  outlierSd: number | null;
}

export interface StroopReport {
  n: number;
  excluded: number;
  congruent: { m: number; sd: number };
  incongruent: { m: number; sd: number };
  r: number;
  t: number;
  df: number;
  p: number;
  /** Hedges' g_av with the approximate correction 1 − 3 / (4(N − 1) − 1), as in the R Markdown file. */
  gav: number;
}

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
const sd = (x: number[]) => {
  const m = mean(x);
  return Math.sqrt(x.reduce((a, v) => a + (v - m) ** 2, 0) / (x.length - 1));
};

/** The paired analysis of main_analysis.Rmd on the rows the choices keep. */
export function stroopReport(
  data: { congruent: number[]; incongruent: number[]; year: number[] },
  choices: StroopChoices,
): StroopReport {
  let rows = data.congruent
    .map((c, i) => ({ c, i: data.incongruent[i], y: data.year[i] }))
    .filter((row) => choices.year === null || row.y === choices.year);
  const before = rows.length;
  if (choices.outlierSd !== null) {
    const diffs = rows.map((row) => row.i - row.c);
    const m = mean(diffs);
    const s = sd(diffs);
    const limit = choices.outlierSd;
    rows = rows.filter((row) => Math.abs(row.i - row.c - m) <= limit * s);
  }
  const c = rows.map((row) => row.c);
  const inc = rows.map((row) => row.i);
  const diff = rows.map((row) => row.i - row.c);
  const n = rows.length;
  const mc = mean(c);
  const mi = mean(inc);
  const cov = rows.reduce((a, row) => a + (row.c - mc) * (row.i - mi), 0) / (n - 1);
  const t = mean(diff) / (sd(diff) / Math.sqrt(n));
  const sav = Math.sqrt((sd(c) ** 2 + sd(inc) ** 2) / 2);
  return {
    n,
    excluded: before - n,
    congruent: { m: mc, sd: sd(c) },
    incongruent: { m: mi, sd: sd(inc) },
    r: cov / (sd(c) * sd(inc)),
    t,
    df: n - 1,
    p: tTestP(t, n - 1),
    gav: (1 - 3 / (4 * (n - 1) - 1)) * (mean(diff) / sav),
  };
}

/** The R Markdown file's p-value: "= 0.012" with three decimals, or "< 0.001". */
export const reportP = (p: number) => (p > 0.001 ? `= ${p.toFixed(3)}` : '< 0.001');

/** Lakens's file-naming advice, applied to a name: what to change, if anything. */
export function fileNameAdvice(name: string): string[] {
  const advice: string[] = [];
  if (/\s/.test(name)) advice.push('No spaces: use underscores, camelCase or dashes');
  if (hasUnpaddedNumber(stemOf(name))) {
    advice.push('Number with leading zeroes (01, 02, …) so files sort in order');
  }
  if (/[^A-Za-z0-9_.-]/.test(name.replace(/\s/g, ''))) {
    advice.push('Avoid special characters');
  }
  if (name.length > 40) advice.push('Keep names short, but clear');
  return advice;
}
