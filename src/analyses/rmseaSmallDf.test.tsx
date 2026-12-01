// The RMSEA-with-few-df card: options survive a project file, df and N from the CB-SEM results or typed, what it
// still needs, and the view. (The probabilities against Kenny, Kaniskan & McCoach 2015: src/engine/rmseaSmallDf.test.ts.)

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CbResult } from '../engine/cbsem';
import { DEFAULT_SETTINGS } from '../model/project';
import { ANALYSIS_TYPES } from './registry';
import {
  parseCutoffs,
  rmseaInputs,
  rmseaSmallDf,
  rmseaSmallDfAnalysis as rs,
} from './rmseaSmallDf';
import type { AnalysisCtx } from './types';

const bare = {
  data: null,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
} as unknown as AnalysisCtx;
const cb = { n: 150, fit: { df: 1, rmsea: 0.107 } } as unknown as CbResult;
const withCb: AnalysisCtx = { ...bare, cb };

describe('RMSEA with few degrees of freedom card', () => {
  it('is in the Add menu under CB-SEM model and parses its options', () => {
    expect(ANALYSIS_TYPES.find((t) => t.id === 'rmseasmalldf')?.group).toBe('CB-SEM model');
    expect(rs.defaults(bare).source).toBe('manual');
    expect(rs.defaults(withCb).source).toBe('model');
    const o = rs.defaults(bare);
    expect(rs.parseOptions(null)).toBeNull();
    expect(rs.parseOptions(o)).toEqual(o);
    expect(rs.parseOptions({ source: 'x', df: 0.4, n: -3, cutoffs: 'a', divisor: 'N' })).toEqual({
      source: 'manual',
      df: 1,
      n: 2,
      cutoffs: [0.1, 0.08, 0.05],
      divisor: 'n-1',
    });
  });
  it('reads cutoffs from text: in (0, 1), distinct, largest first', () => {
    expect(parseCutoffs('.05, .1 0.05; 2 x .08')).toEqual([0.1, 0.08, 0.05]);
    expect(parseCutoffs([0.06])).toEqual([0.06]);
    expect(parseCutoffs('')).toEqual([0.1, 0.08, 0.05]);
  });
  it('takes df and N from the CB-SEM results, or the typed ones', () => {
    const o = rs.defaults(withCb);
    expect(rmseaInputs(o, withCb)).toEqual({ df: 1, n: 150, rmsea: 0.107 });
    expect(rmseaInputs({ ...o, source: 'manual', df: 3, n: 400 }, withCb)).toEqual({
      df: 3,
      n: 400,
      rmsea: null,
    });
    expect(rs.blocked(o, bare)).toMatch(/Calculate the CB-SEM model/);
    expect(
      rs.blocked(o, { ...bare, cb: { ...cb, fit: { df: 0 } } as unknown as CbResult }),
    ).toMatch(/no degrees of freedom/);
    expect(rs.blocked(o, withCb)).toBeNull();
    expect(rs.blocked({ ...o, source: 'manual' }, bare)).toBeNull();
  });
  it('shows the rates for the model and the paper’s grid', () => {
    const o = rs.defaults(withCb);
    const r = rmseaSmallDf(o, withCb);
    expect(r.grid).toHaveLength(42);
    expect(r.rows.map((x) => x.cutoff)).toEqual([0.1, 0.08, 0.05]);
    const html = renderToStaticMarkup(<rs.View result={r} options={o} current />);
    expect(html).toContain('RMSEA of a correct model: df = 1, N = 150');
    expect(html).toContain('The model’s RMSEA is 0.107');
    expect(html).toContain('by N and df');
    const form = renderToStaticMarkup(
      <rs.Options
        options={{ ...o, source: 'manual' }}
        set={() => {}}
        ctx={bare}
        disabled={false}
      />,
    );
    expect(form).toContain('id="rmsea-df"');
  });
});
