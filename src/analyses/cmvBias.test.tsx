// The common method bias calculator card: options survive a project file, what it still needs, the inputs it
// computes from, and the view. (The formulas against Siemsen, Roth & Oliveira 2010 and a simulation:
// src/engine/cmvBias.test.ts.)

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import { cmvBias, cmvBiasAnalysis as cb, cmvBiasBlocked, type CmvBiasOptions } from './cmvBias';
import { ANALYSIS_TYPES } from './registry';
import type { AnalysisCtx } from './types';

const ctx = {
  data: null,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
} as unknown as AnalysisCtx;
const o = cb.defaults(ctx);

describe('common method bias calculator card', () => {
  it('is in the Add menu under Measurement, needs no data, and parses its options', () => {
    expect(ANALYSIS_TYPES.find((t) => t.id === 'cmvbias')?.group).toBe('Measurement');
    expect(cb.blocked(o, ctx)).toBeNull();
    expect(cb.parseOptions(null)).toBeNull();
    expect(cb.parseOptions(o)).toEqual(o);
    expect(
      cb.parseOptions({
        model: 'cubic',
        entry: 'share',
        outcome: 2,
        predictors: [{ name: '', method: -1, rz: 3 }, 'x'],
        rxx: 'a',
      }),
    ).toEqual({
      model: 'linear',
      entry: 'share',
      outcome: 0.95,
      predictors: [{ name: 'X1', method: 0, rz: 0.99 }],
      rxx: 0,
    });
    // loadings may exceed 1
    expect(cb.parseOptions({ ...o, entry: 'loading', outcome: 2 })!.outcome).toBe(2);
    expect(cb.parseOptions({ ...o, predictors: [] })!.predictors).toHaveLength(1);
  });

  it('computes from shares or loadings alike, and uses one predictor for a quadratic, two for an interaction', () => {
    const share = cmvBias(o);
    const load = cmvBias({
      ...o,
      entry: 'loading',
      outcome: share.bz,
      predictors: [{ name: 'X', method: share.rows[0].b, rz: 0.3 }],
    });
    expect(load.rows[0].observedSlope).toBeCloseTo(share.rows[0].observedSlope!, 12);
    expect(share.rows[0].observedSlope).toBeCloseTo(0.524, 3);
    const three: CmvBiasOptions = {
      ...o,
      predictors: [
        { name: 'X', method: 0.32, rz: 0.3 },
        { name: 'Y', method: 0.32, rz: 0.3 },
        { name: 'W', method: 0.32, rz: 0.3 },
      ],
    };
    expect(cmvBias({ ...three, model: 'quadratic' }).rows).toHaveLength(1);
    expect(cmvBias({ ...three, model: 'interaction', rxx: 0.3 }).rows).toHaveLength(2);
    // equal effects and correlations, uncorrelated predictors: K* = 1 / r
    expect(cmvBias(three).kStar).toBeCloseTo(1 / 0.3, 12);
    expect(cmvBias({ ...three, rxx: 0.2 }).kStar).toBeUndefined();
    // one predictor: Figure 1's curve, no bias at share 0 when only Z carries method variance
    expect(share.curve![0]).toEqual({ share: 0, bias: 0 });
  });

  it('says what it still needs: two predictors for an interaction, possible correlations', () => {
    expect(cmvBiasBlocked({ ...o, model: 'interaction' })).toMatch(/two predictors/);
    expect(
      cmvBiasBlocked({
        ...o,
        predictors: [
          { name: 'X', method: 0, rz: 0.9 },
          { name: 'Y', method: 0, rz: -0.9 },
        ],
        rxx: 0.9,
      }),
    ).toMatch(/R² ≥ 1/);
  });

  it('shows the slopes with their bias, or the deflation of a quadratic or interaction term', () => {
    const lin = renderToStaticMarkup(<cb.View result={cmvBias(o)} options={o} current />);
    expect(lin).toContain('Common method bias in the slopes');
    expect(lin).toContain('0.524');
    expect(lin).toContain('inflates exactly when b_Z / b_X &gt; r');
    expect(lin).toContain('Bias over the predictor’s method share');
    const q = { ...o, model: 'quadratic' as const };
    const quad = renderToStaticMarkup(<cb.View result={cmvBias(q)} options={q} current />);
    expect(quad).toContain('True quadratic effect / observed = 2.163');
    const form = renderToStaticMarkup(
      <cb.Options options={o} set={() => {}} ctx={ctx} disabled={false} />,
    );
    expect(form).toContain('Method share: outcome');
    expect(form).toContain('Add predictor');
  });
});
