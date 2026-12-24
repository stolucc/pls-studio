// Lenth, R. V. (2016), "Least-squares means: The R package lsmeans", Journal of Statistical Software 69(1),
// section 5 (p. 11): the multilevel regression card (R ps_lmm, lme4 with emmeans) on nlme's Oats, a split plot
// (Yates 1935): log(yield) ~ Variety * factor(nitro) with random intercepts for the blocks and the plots in them,
// (1 | Block / Variety), and the polynomial contrasts of the nitrogen levels' marginal means, averaged over the
// varieties: linear 1.50565129 (SE 0.1440469, df 45, t 10.453), quadratic −0.14510997 (0.0644197, t −2.253),
// cubic 0.00273198 (0.1440469). The card needs interaction terms of categorical predictors and a second cluster
// level with its marginal means; the contrasts' df are Kenward–Roger's (pbkrtest), as lsmeans printed them.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near, same } from '../validation/record';
import { rCall } from './bridge';
import { lmmR, lmmScriptR, type LmmInput } from './mixed';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const PAPER = {
  label:
    'Lenth, R. V. (2016). Least-squares means: The R package lsmeans. Journal of Statistical Software 69(1), 1–33, section 5',
  url: 'https://doi.org/10.18637/jss.v069.i01',
};

/** nlme's Oats with log(yield) and the plot (the variety's code: the card nests it in the block) added. */
async function oats(): Promise<Dataset> {
  const raw = await rCall<{
    names: string[];
    cols: (number | null)[][];
    levels: Record<string, string[]>;
  }>('ps_dataset', { package: 'nlme', name: 'Oats', na: [] }, 'nlme');
  const cols = raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN)));
  const y = cols[raw.names.indexOf('yield')];
  return {
    names: [...raw.names, 'logyield', 'plot'],
    cols: [
      ...cols,
      Float64Array.from(y, Math.log),
      Float64Array.from(cols[raw.names.indexOf('Variety')]),
    ],
    categories: raw.levels,
  };
}

const input: LmmInput = {
  outcome: 'logyield',
  predictors: ['Variety', 'nitro'],
  cluster: 'plot',
  slopes: [],
  center: 'none',
  estimation: 'REML',
  interactions: [['Variety', 'nitro']],
  levels: [{ cluster: 'Block', slopes: [] }],
  factors: ['Variety', 'nitro'],
  emm: {
    terms: [['nitro']],
    posthoc: [],
    adjust: ['none'],
    gamesHowell: false,
    simple: null,
    contrasts: [{ factor: 'nitro', type: 'polynomial', reference: 'first', weights: [] }],
    plot: null,
    df: 'kenward-roger',
  },
  confidence: 0.95,
};

describe('Lenth (2016), section 5: marginal means of a split plot (nlme’s Oats)', () => {
  it('reproduces the polynomial contrasts of the nitrogen levels', async () => {
    cite(PAPER);
    const r = await lmmR(await oats(), input);
    same('observations', r.n, 72);
    same('plots (Variety within Block)', r.clusters, 18);
    const k = r.emm!.contrasts[0];
    expect(k.factor).toBe('nitro');
    const want = [
      { est: 1.50565129, se: 0.1440469, t: 10.453 },
      { est: -0.14510997, se: 0.0644197, t: -2.253 },
      { est: 0.00273198, se: 0.1440469, t: 0.019 },
    ];
    ['linear', 'quadratic', 'cubic'].forEach((name, i) => {
      const row = k.rows[i];
      near(`${name}: estimate`, row.estimate, want[i].est, 1e-6);
      near(`${name}: SE`, row.se, want[i].se, 1e-6);
      near(`${name}: df`, row.df!, 45, 1e-6);
      near(`${name}: t`, row.t, want[i].t, 5e-4);
    });
    // (the interaction term's coefficients carry both factors' levels)
    expect(r.fixed.some((f) => f.term === 'Variety [Marvellous] × nitro [0.2]')).toBe(true);
  }, 900_000);

  it('the exported script makes the factors, fits lme4 with both levels and runs emmeans', async () => {
    const script = await lmmScriptR(await oats(), input);
    expect(script).toContain('factor(data$');
    expect(script).toContain('fit <- lmer(');
    expect(script).toContain('library(emmeans)');
  }, 600_000);
});
