// The Stroop report of inference lesson 13 against R, running Lakens's main_analysis.Rmd computations (t.test paired,
// cor, his g_av) on stroop.txt: all 131 participants, 2014 only, and without the one difference beyond 3 SD.

import { describe, expect, it } from 'vitest';
import { fileNameAdvice, reportP, stroopReport } from './reproducibility';
import { STROOP } from './stroop-data';

describe('computational reproducibility', () => {
  it('reproduces the report of main_analysis.Rmd', () => {
    expect(STROOP.congruent).toHaveLength(131);
    const r = stroopReport(STROOP, { year: null, outlierSd: null });
    expect(r.n).toBe(131);
    expect(r.congruent.m).toBeCloseTo(15.1019389313, 9);
    expect(r.congruent.sd).toBeCloseTo(4.0994324387, 9);
    expect(r.incongruent.m).toBeCloseTo(23.0047251908, 9);
    expect(r.incongruent.sd).toBeCloseTo(4.7835955692, 9);
    expect(r.r).toBeCloseTo(0.3706151073, 9);
    expect(r.t).toBeCloseTo(18.0353486058, 8);
    expect(r.df).toBe(130);
    expect(r.gav).toBeCloseTo(1.7637914929, 9);
    expect(reportP(r.p)).toBe('< 0.001');
  });

  it('a different choice gives different numbers', () => {
    const y2014 = stroopReport(STROOP, { year: 2014, outlierSd: null });
    expect(y2014.n).toBe(48);
    expect(y2014.r).toBeCloseTo(0.58012814, 7);
    expect(y2014.t).toBeCloseTo(13.680822, 5);
    expect(y2014.gav).toBeCloseTo(1.8301634, 6);
    const trimmed = stroopReport(STROOP, { year: null, outlierSd: 3 });
    expect(trimmed.excluded).toBe(1);
    expect(trimmed.t).toBeCloseTo(18.875918, 5);
    expect(trimmed.gav).toBeCloseTo(1.8060063, 6);
  });

  it('formats p as the R Markdown file does', () => {
    expect(reportP(0.0123)).toBe('= 0.012');
    expect(reportP(0.0004)).toBe('< 0.001');
  });

  it('gives Lakens’s file-naming advice', () => {
    expect(fileNameAdvice('data_analysis_project.R')).toEqual([]);
    expect(fileNameAdvice('my analysis.R')).toContain(
      'No spaces: use underscores, camelCase or dashes',
    );
    // the same numbering rule as the FAIR lesson: study-2 also needs a leading zero
    expect(fileNameAdvice('study-2_data.csv')).toEqual([
      'Number with leading zeroes (01, 02, …) so files sort in order',
    ]);
    expect(fileNameAdvice('study-02_data.csv')).toEqual([]);
    expect(fileNameAdvice('1_start.R')).toContain(
      'Number with leading zeroes (01, 02, …) so files sort in order',
    );
    expect(fileNameAdvice('01_start.R')).toEqual([]);
    expect(fileNameAdvice('résumé&data.csv')).toContain('Avoid special characters');
  });
});
