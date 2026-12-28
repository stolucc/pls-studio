import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { RsaResult } from '../rengine/rsa';
import { rsaAnalysis as t } from './rsa';

const param = (name: string, est: number) => ({
  name,
  est,
  se: 0.01,
  stat: 2,
  p: 0.05,
  ciLow: est - 0.02,
  ciHigh: est + 0.02,
});

const result = (estimation: RsaResult['estimation'], tests: RsaResult['tests']): RsaResult => ({
  estimation,
  coefficients: [{ ...param('', 23.3), term: 'Intercept' }],
  surface: [param('a1', 0.34)],
  steps: [],
  tests,
  fit: { r2: 0.424, n: 172 },
  grid: [-1, 1],
  z: [
    [0, 1],
    [1, 2],
  ],
  points: { x: [0], y: [0] },
  block: [1],
  rows: [1],
  nTotal: 1,
  warnings: [],
  engine: { package: 'stats', version: '4.6.0' },
});

const options = {
  outcome: 'z',
  x: 'x',
  y: 'y',
  controls: [] as string[],
  estimation: 'OLS' as const,
  center: 'none' as const,
  midpoint: 3,
};
const text = (r: RsaResult) =>
  renderToStaticMarkup(
    <t.View result={{ ...r, confidence: 0.95 }} options={options} current={false} />,
  ).replace(/<[^>]+>/g, ' ');

describe('polynomial regression card: Edwards’ tests against the full model', () => {
  it('shows the F tests of the congruence constraints and the cubic terms with OLS', () => {
    const s = text(
      result('OLS', [
        { test: 'congruence', kind: 'F', stat: 9.874, df1: 4, df2: 166, p: 0.0000004 },
        { test: 'higherOrder', kind: 'F', stat: 2.313, df1: 4, df2: 162, p: 0.06 },
      ]),
    );
    expect(s).toContain('Tests against the full model (Edwards 1994)');
    expect(s).toContain('Congruence constraints (squared difference)');
    expect(s).toContain('Higher-order (cubic) terms');
    expect(s).toContain('9.874');
    expect(s).toContain('2.313');
    expect(s).toContain('166');
    expect(s).toContain('F tests of the change in fit');
  });

  it('labels them Wald χ² tests, robust with MLR, and drops the second df', () => {
    const s = text(
      result('MLR', [
        { test: 'congruence', kind: 'chisq', stat: 41.2, df1: 4, df2: null, p: 0.0001 },
        { test: 'higherOrder', kind: 'chisq', stat: 8.1, df1: 4, df2: null, p: 0.09 },
      ]),
    );
    expect(s).toContain('Wald χ²');
    expect(s).toContain('robust standard errors');
    expect(s).not.toContain('df2');
    expect(s).toContain('41.200');
  });
});
