// The custom likelihood card's parameter rows and its Model tab: the model written out as the equations it fits,
// and what each expression uses (parameters, definition variables, unknown names).

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CustomMlInput } from '../rengine/customml';
import { customMlAnalysis } from './customml';
import { customMlEquations, customMlUses, ParameterRows } from './CustomMlParts';
import type { AnalysisCtx } from './types';

const normal: CustomMlInput = {
  type: 'normal',
  outcomes: ['y1', 'y2'],
  parameters: [
    { name: 'a', start: 0.5 },
    { name: 'b', start: 1 },
    { name: 'unused', start: 0 },
  ],
  logits: [],
  means: ['a + b*x', 'a'],
  variances: ['exp(b)', '1'],
  covariances: [''],
  defined: [{ name: 'ab', expr: 'a*b' }],
  se: 'model',
};

describe('the custom likelihood card’s model', () => {
  it('writes the model out as equations', () => {
    expect(customMlEquations(normal)).toEqual([
      { lhs: 'E(y1)', rhs: 'a + b*x' },
      { lhs: 'E(y2)', rhs: 'a' },
      { lhs: 'Var(y1)', rhs: 'exp(b)' },
      { lhs: 'Var(y2)', rhs: '1' },
      { lhs: 'Cov(y1, y2)', rhs: '0' },
    ]);
    expect(
      customMlEquations({ ...normal, type: 'nominal', outcomes: ['u'], logits: ['a', 'b + x'] }),
    ).toEqual([
      { lhs: 'log P(u = 1) / P(u = 3)', rhs: 'a' },
      { lhs: 'log P(u = 2) / P(u = 3)', rhs: 'b + x' },
    ]);
    expect(
      customMlEquations({
        ...normal,
        type: 'probit',
        outcomes: ['u'],
        means: ['a'],
        variances: ['1'],
        covariances: [],
      }),
    ).toEqual([
      { lhs: 'threshold of u*', rhs: 'a' },
      { lhs: 'Var(u*)', rhs: '1' },
    ]);
  });

  it('says what the expressions use: parameters, definition variables, and names that are neither', () => {
    expect(customMlUses({ ...normal, means: ['a + b*x + c', 'a'] }, ['y1', 'y2', 'x'])).toEqual({
      parameters: ['a', 'b'],
      unused: ['unused'],
      columns: ['x'],
      unknown: ['c'],
    });
  });

  it('shows it on the Model tab, and edits parameters as rows', () => {
    const View = customMlAnalysis.ModelView!;
    const ctx = { data: { names: ['y1', 'y2', 'x'], cols: [] } } as unknown as AnalysisCtx;
    const h = renderToStaticMarkup(<View options={normal} ctx={ctx} />);
    expect(h).toContain('y1 and y2 are multivariate normal');
    expect(h).toContain('<td class="lhs">E(y1)</td><td>=</td><td class="rhs">a + b*x</td>');
    expect(h).toContain('<td class="lhs">ab</td><td>:=</td><td class="rhs">a*b</td>');
    expect(h).toContain('Varying from case to case (definition variables, Mplus CONSTRAINT =): x');
    expect(h).toContain('Not used in any expression: unused.');
    const rows = renderToStaticMarkup(
      <ParameterRows value={normal.parameters} onChange={() => {}} />,
    );
    expect(rows.match(/aria-label="Start value of /g)).toHaveLength(3);
    expect(rows).toContain('+ Parameter');
  });
});
