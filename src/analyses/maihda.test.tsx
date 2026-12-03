// The MAIHDA card (maihda.tsx): its options, what blocks it, the category names, the strata whose interaction part
// stands out, the tables, and the reply parser. The numbers themselves: examples/cards/maihda.webr.test.ts against
// lme4 in desktop R and Evans et al.'s (2024) tables.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import { maihdaRequest, maihdaResult, type MaihdaResult } from '../rengine/maihda';
import {
  categoryName,
  interactionStrata,
  maihdaAnalysis as card,
  MAX_MAIHDA_CATEGORIES,
  stratumName,
  withLabels,
} from './maihda';
import type { AnalysisCtx } from './types';

const col = (...v: number[]) => Float64Array.from(v);
const ctx: AnalysisCtx = {
  data: {
    names: ['y', 'sex', 'race', 'age'],
    cols: [col(1, 2, 3, 4), col(1, 2, 1, 2), col(1, 1, 2, 2), col(20, 31, 42, 53)],
    categories: { race: ['White', 'Black'] },
  },
  info: {
    fileName: 'd.dta',
    rows: 4,
    missingCells: 0,
    excluded: [],
    variables: [
      {
        name: 'sex',
        labels: [
          { value: 1, label: 'Male' },
          { value: 2, label: 'Female' },
        ],
      },
    ],
  },
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
};

const model = (vpc: number, between: number, auc: number | null) => ({
  fixed: [
    { est: -1, se: 0.1, lo: -1.2, hi: -0.8, variable: null, level: null },
    { est: 0.5, se: 0.1, lo: 0.3, hi: 0.7, variable: 'sex', level: '2' },
    { est: 0.8, se: 0.1, lo: 0.6, hi: 1, variable: 'race', level: '2' },
  ],
  between: { est: between, lo: between / 2, hi: between * 2 },
  within: null,
  vpc,
  auc,
  logLik: -100,
});
const stratum = (levels: string[], total: number, u: number, uSd: number) => ({
  levels,
  n: 10,
  observed: 0.2,
  null: { total, lo: total - 1, hi: total + 1 },
  main: { xb: total - u, u, uSd, total, lo: total - 0.5, hi: total + 0.5 },
});
const result: MaihdaResult = {
  outcome: 'y',
  family: 'binomial',
  strata: ['sex', 'race'],
  n: 40,
  nStrata: 4,
  sizes: [
    { label: '10 or more', count: 4 },
    { label: 'fewer than 10', count: 0 },
  ],
  pcv: 0.9,
  null: { ...model(0.1, 0.4, 0.68), fixed: [model(0, 0, null).fixed[0]] },
  main: model(0.01, 0.04, 0.67),
  levels: [
    ['1', '2'],
    ['1', '2'],
  ],
  strataRows: [
    stratum(['1', '1'], -1, 0.01, 0.1),
    stratum(['1', '2'], -0.2, 0.5, 0.1),
    stratum(['2', '1'], -0.5, -0.02, 0.1),
    stratum(['2', '2'], 0.3, 0, 0.1),
  ],
  warnings: [],
  engine: { package: 'lme4', version: '2.1.0' },
};

describe('MAIHDA card', () => {
  it('keeps its options and says what is missing', () => {
    const o = { outcome: 'y', strata: ['sex', 'race'], family: 'binomial' as const };
    expect(card.parseOptions(o)).toEqual(o);
    expect(card.parseOptions({})).toEqual({ outcome: '', strata: [], family: 'gaussian' });
    expect(card.parseOptions({ ...o, family: 'poisson' })!.family).toBe('gaussian');
    expect(card.fingerprint(o, ctx)).not.toBe(card.fingerprint({ ...o, family: 'gaussian' }, ctx));
    expect(card.blocked!(o, ctx)).toBeNull();
    expect(card.blocked!({ ...o, outcome: '' }, ctx)).toMatch(/outcome/);
    expect(card.blocked!({ ...o, strata: ['sex'] }, ctx)).toMatch(/at least two/);
    expect(card.blocked!({ ...o, strata: ['sex', 'y'] }, ctx)).toMatch(/cannot also/);
    expect(card.blocked!({ ...o, strata: ['sex', 'zz'] }, ctx)).not.toBeNull();
    expect(card.blocked!({ ...o, strata: Array(9).fill('sex') }, ctx)).toMatch(/at most 8/);
    expect(card.summary!(o)).toBe('y by sex × race');
  });

  it('refuses a variable with more values than a set of categories has', () => {
    const many = Float64Array.from({ length: MAX_MAIHDA_CATEGORIES + 1 }, (_, i) => i);
    const wide: AnalysisCtx = {
      ...ctx,
      data: { names: ['y', 'sex', 'income'], cols: [many, many.map((v) => v % 2), many] },
    };
    expect(
      card.blocked!({ outcome: 'y', strata: ['sex', 'income'], family: 'gaussian' }, wide),
    ).toMatch(/income has more than 20 different values/);
  });

  it('names categories by the data’s categories, then value labels, then the code', () => {
    expect(categoryName(ctx.data, ctx.info, 'race', '2')).toBe('Black');
    expect(categoryName(ctx.data, ctx.info, 'sex', '2')).toBe('Female');
    expect(categoryName(ctx.data, ctx.info, 'age', '20')).toBe('20');
    const r = withLabels(result, ctx.data, ctx.info);
    expect(r.labels).toEqual([
      ['Male', 'Female'],
      ['White', 'Black'],
    ]);
    expect(stratumName(r, r.strataRows[1])).toBe('Male · Black');
    // only the stratum whose interaction part's interval excludes zero
    expect(interactionStrata(r).map((s) => stratumName(r, s))).toEqual(['Male · Black']);
  });

  it('shows the models as odds ratios, VPC, PCV, AUC and the strata in order, in words too', () => {
    const r = withLabels(result, ctx.data, ctx.info);
    const html = renderToStaticMarkup(
      <card.View result={r} options={card.defaults(ctx)} current />,
    );
    expect(html).toContain('Models: odds ratios');
    expect(html).toContain('sex: Female (vs Male)');
    expect(html).toContain('race: Black (vs White)');
    // exp(0.8) = 2.226
    expect(html).toContain('2.226');
    expect(html).toContain('10.0% of the differences in y between people lie between the strata');
    expect(html).toContain('explain 90.0% of those between-stratum differences');
    expect(html).toContain('AUC of 0.68');
    expect(html).not.toContain('Within-stratum variance');
    // lowest prediction first: Male · White (logit −1 → 26.9%)
    expect(html.indexOf('Male · White')).toBeLessThan(html.indexOf('Female · Black'));
    expect(html).toContain('26.9%');
    expect(html).toContain('1 stratum differs from what the main effects predict');
    expect(html).toContain('Male · Black (higher)');
  });

  it('shows coefficients and the within-stratum variance for a continuous outcome', () => {
    const within = { est: 90, lo: 88, hi: 92 };
    const r = withLabels(
      {
        ...result,
        family: 'gaussian',
        null: { ...result.null, within, auc: null },
        main: { ...result.main, within, auc: null },
        strataRows: result.strataRows.map((s) => ({ ...s, main: { ...s.main, u: 0 } })),
      },
      ctx.data,
      ctx.info,
    );
    const html = renderToStaticMarkup(
      <card.View result={r} options={card.defaults(ctx)} current />,
    );
    expect(html).toContain('Models: coefficients');
    expect(html).toContain('Within-stratum variance');
    expect(html).not.toContain('AUC');
    expect(html).toContain('No stratum’s interaction part is clearly away from zero');
  });

  it('sends the chosen columns and reads the reply', () => {
    expect(() =>
      maihdaRequest(ctx.data!, { outcome: 'zz', strata: ['sex', 'race'], family: 'gaussian' }),
    ).toThrow(/not a column/);
    const req = maihdaRequest(ctx.data!, {
      outcome: 'y',
      strata: ['sex', 'race'],
      family: 'gaussian',
    });
    expect(req.data.names).toEqual(['y', 'sex', 'race']);
    const r = maihdaResult({
      ...result,
      strata: ['sex', 'race'],
      sizes: { '100 or more': 3, 'fewer than 10': 1 },
      null: { ...result.null, auc: null, within: { est: 9, lo: 8, hi: 10 } },
      main: {
        ...result.main,
        fixed: [{ est: 1, se: 0.1, lo: 0.8, hi: 1.2, variable: null, level: null }],
      },
      levels: [['1', '2'], ['1']],
      warnings: ['w'],
    });
    expect(r.sizes).toEqual([
      { label: '100 or more', count: 3 },
      { label: 'fewer than 10', count: 1 },
    ]);
    expect(r.null.within).toEqual({ est: 9, lo: 8, hi: 10 });
    expect(r.null.auc).toBeNull();
    expect(r.main.fixed[0].variable).toBeNull();
    expect(r.levels).toEqual([['1', '2'], ['1']]);
    expect(r.strataRows[1].main.u).toBe(0.5);
    expect(r.warnings).toEqual(['w']);
  });
});
