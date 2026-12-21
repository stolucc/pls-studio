// The linear regression's extras: blocks and case diagnostics in the options (files, request, what blocks a run),
// the flags' cut-offs, the saved columns aligned with the data rows, and the views.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { regressionRequest, type CaseDiagnostics } from '../rengine/regression';
import { regressionAnalysis as t, parseLinearExtras, regressionColumns } from './regression';
import {
  caseColumns,
  caseCutoffs,
  caseFlags,
  CollinearityTable,
  Commonality,
  HierarchicalBlocks,
  TermDetails,
} from './regressionExtras';
import { DEFAULT_SETTINGS } from '../model/project';
import type { AnalysisCtx } from './types';

const base = { ...t.defaults({} as never), outcome: 'y', predictors: ['a'] };
const data = {
  names: ['y', 'a', 'b', 'c'],
  cols: [0, 1, 2, 3].map((k) => Float64Array.from({ length: 20 }, (_, i) => Math.sin(i + k) + i)),
};
const ctx = { data, info: null, settings: DEFAULT_SETTINGS, pls: null } as unknown as AnalysisCtx;

describe('linear regression extras: options', () => {
  it('parses blocks and case diagnostics from files, dropping empty blocks', () => {
    expect(
      parseLinearExtras({ blocks: [['b'], [], 'x', ['c', 3]], caseDiagnostics: true }),
    ).toEqual({
      blocks: [['b'], ['c']],
      caseDiagnostics: true,
    });
    expect(parseLinearExtras({ caseDiagnostics: 'yes' })).toEqual({});
    const o = t.parseOptions({ ...base, blocks: [['b', 'c']] })!;
    expect(o.blocks).toEqual([['b', 'c']]);
  });

  it('sends blocks and case diagnostics for a linear model only, with their columns', () => {
    const o = { ...base, blocks: [['b'], ['c']], caseDiagnostics: true };
    const req = regressionRequest(data, { ...o, confidence: 0.95 });
    expect(req.blocks).toEqual([['b'], ['c']]);
    expect(req.caseDiagnostics).toBe(true);
    expect(req.data.names).toEqual(['y', 'a', 'b', 'c']);
    expect(regressionColumns(o)).toEqual(['y', 'a', 'b', 'c']);
    const poisson = regressionRequest(data, { ...o, family: 'poisson', confidence: 0.95 });
    expect(poisson.blocks).toBeUndefined();
    expect(poisson.caseDiagnostics).toBeUndefined();
    // Blocks change the fingerprint (a result without them is stale).
    expect(t.fingerprint(o, ctx)).not.toBe(t.fingerprint(base, ctx));
  });

  it('blocks a predictor in two blocks, the outcome in a block, and blocks without a first block', () => {
    expect(t.blocked({ ...base, blocks: [['a']] }, ctx)).toMatch(/one block only/);
    expect(t.blocked({ ...base, blocks: [['b'], ['b']] }, ctx)).toMatch(/one block only/);
    expect(t.blocked({ ...base, blocks: [['y']] }, ctx)).toMatch(/outcome/);
    expect(t.blocked({ ...base, predictors: [], blocks: [['b']] }, ctx)).toMatch(
      /predictor|first block/,
    );
    expect(t.blocked({ ...base, blocks: [['b']] }, ctx)).toBeNull();
  });
});

const cases: CaseDiagnostics = {
  row: [1, 2, 4, 5],
  fitted: [1, 2, 3, 4],
  residual: [0.1, -0.2, 0.3, 2],
  standardized: [0.2, -0.4, 0.5, 3.5],
  studentized: [0.2, -0.4, 0.5, 5],
  leverage: [0.2, 0.3, 0.9, 0.6],
  cooks: [0.01, 0.02, 0.5, 2],
  dfbetas: [
    { term: '(Intercept)', values: [0.1, 0.2, 0.3, 0.4] },
    { term: 'a', values: [0.1, -0.2, 1.2, -0.3] },
  ],
};

describe('linear regression extras: case diagnostics', () => {
  it('flags by the usual cut-offs', () => {
    expect(caseCutoffs(cases)).toEqual({ residual: 3, leverage: 1, cooks: 1, dfbetas: 1 });
    expect(caseFlags(cases, 0).flags).toEqual([]);
    expect(caseFlags(cases, 2)).toEqual({ flags: ['DFBETAS (a)'], maxAbs: 1.2, maxTerm: 'a' });
    expect(caseFlags(cases, 3).flags).toEqual(['residual', 'Cook’s D']);
  });

  it('saves full-length columns, blank where a row was left out, under free names', () => {
    const cols = caseColumns(cases, 5, 'y', ['y', 'pred_y']);
    expect(cols.map((c) => c.name)).toEqual([
      'pred_y_2',
      'resid_y',
      'zresid_y',
      'sresid_y',
      'lever_y',
      'cook_y',
    ]);
    expect(Array.from(cols[0].col)).toEqual([1, 2, NaN, 3, 4]);
    expect(Array.from(cols[5].col)).toEqual([0.01, 0.02, NaN, 0.5, 2]);
  });
});

describe('linear regression extras: views', () => {
  it('shows the R² change of each block and the terms’ correlations', () => {
    const blocks = renderToStaticMarkup(
      <HierarchicalBlocks
        r={
          {
            input: { blocks: [['b']] },
            blocks: [
              {
                block: 1,
                r2: 0.43,
                adj_r2: 0.4,
                r2_change: 0.43,
                f_change: 16.77,
                df1: 2,
                df2: 44,
                p_change: 0.000004,
              },
              {
                block: 2,
                r2: 0.65,
                adj_r2: 0.62,
                r2_change: 0.22,
                f_change: 13.02,
                df1: 1,
                df2: 43,
                p_change: 0.00004,
              },
            ],
          } as never
        }
        o={{ predictors: ['a'], interactions: [['a', 'c']] }}
      />,
    );
    expect(blocks).toContain('R² change by block');
    expect(blocks).toContain('a, a × c');
    expect(blocks).toContain('+ b');
    expect(blocks).toContain('16.77');
    const terms = renderToStaticMarkup(
      <TermDetails
        details={[
          {
            term: 'a',
            beta: -0.2,
            zero_order: -0.6,
            partial: -0.36,
            part: -0.18,
            tolerance: 0.08,
            vif: 12.5,
          },
        ]}
      />,
    );
    expect(terms).toContain('Part r');
    expect(terms).toContain('12.50');
  });
});

describe('linear regression extras: commonality analysis', () => {
  it('parses the option, sends it for a linear model only, and changes the fingerprint', () => {
    expect(parseLinearExtras({ commonality: true })).toEqual({ commonality: true });
    expect(parseLinearExtras({ commonality: 'yes' })).toEqual({});
    const o = { ...base, predictors: ['a', 'b'], commonality: true };
    expect(regressionRequest(data, { ...o, confidence: 0.95 }).commonality).toBe(true);
    expect(
      regressionRequest(data, { ...o, family: 'poisson', confidence: 0.95 }).commonality,
    ).toBeUndefined();
    expect(t.fingerprint(o, ctx)).not.toBe(t.fingerprint({ ...o, commonality: false }, ctx));
  });

  it('refuses one predictor, more than ten, interaction terms and weights', () => {
    const o = { ...base, commonality: true };
    expect(t.blocked(o, ctx)).toMatch(/2 to 10 predictors/);
    expect(t.blocked({ ...o, predictors: ['a'], blocks: [['b']] }, ctx)).toBeNull();
    expect(t.blocked({ ...o, predictors: ['a', 'b'], interactions: [['a', 'b']] }, ctx)).toMatch(
      /interaction/,
    );
    expect(t.blocked({ ...o, predictors: ['a', 'b'], weights: 'c' }, ctx)).toMatch(/weights/);
  });

  it('shows each part with its share of R² and the total', () => {
    const html = renderToStaticMarkup(
      <Commonality
        rows={[
          { set: ['a'], size: 1, coefficient: 0.1, percent: 25 },
          { set: ['b'], size: 1, coefficient: 0.2, percent: 50 },
          { set: ['a', 'b'], size: 2, coefficient: 0.1, percent: 25 },
        ]}
      />,
    );
    expect(html).toContain('Commonality analysis');
    expect(html).toContain('a &amp; b');
    expect(html).toContain('unique');
    expect(html).toContain('common');
    expect(html).toContain('Total (R²)');
    expect(html).toContain('0.400');
  });
});

describe('linear regression extras: collinearity diagnostics', () => {
  it('parses the option, sends it for a linear model only, refuses weights, changes the fingerprint', () => {
    expect(parseLinearExtras({ collinearity: true })).toEqual({ collinearity: true });
    expect(parseLinearExtras({ collinearity: 1 })).toEqual({});
    const o = { ...base, predictors: ['a', 'b'], collinearity: true };
    expect(regressionRequest(data, { ...o, confidence: 0.95 }).collinearity).toBe(true);
    expect(
      regressionRequest(data, { ...o, family: 'poisson', confidence: 0.95 }).collinearity,
    ).toBeUndefined();
    expect(t.fingerprint(o, ctx)).not.toBe(t.fingerprint({ ...o, collinearity: false }, ctx));
    expect(t.blocked(o, ctx)).toBeNull();
    expect(t.blocked({ ...o, weights: 'c' }, ctx)).toBe(
      'Collinearity diagnostics need a model without weights.',
    );
  });

  it('shows a row per dimension with its condition index and the variance proportions, flagging high ones', () => {
    const html = renderToStaticMarkup(
      <CollinearityTable
        d={{
          terms: ['(Intercept)', 'a'],
          dimensions: [
            { eigenvalue: 1.95, condition: 1, proportions: [0.02, 0.02] },
            { eigenvalue: 0.002, condition: 31.2, proportions: [0.98, 0.98] },
          ],
        }}
      />,
    );
    expect(html).toContain('Collinearity diagnostics');
    expect(html).toContain('<th>Condition index</th>');
    expect(html).toContain('31.20');
    expect(html).toContain('0.98');
    expect(html).toContain('class="num bad"');
  });
});
