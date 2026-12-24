// @vitest-environment happy-dom
// The GLMM card's form through the life of a project: the "import raw data" message, the full form once data arrive,
// and the message again when the data are closed, in one mounted component. Its hook sits above the early return
// (the linter's rules-of-hooks rule enforces that; React itself only notices a dropped hook once a component has two).

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import { glmmAnalysis as glmm } from './glmm';
import type { AnalysisCtx } from './types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const col = (...v: number[]) => Float64Array.from(v);
const base: AnalysisCtx = {
  data: null,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
};
const withData: AnalysisCtx = {
  ...base,
  data: { names: ['y', 'g', 'x'], cols: [col(0, 1, 0), col(1, 1, 2), col(0.5, 1, 2)] },
};

describe('the GLMM form', () => {
  it('renders without data, with data and without again, in the same component', () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const options = glmm.defaults(withData);
    const render = (ctx: AnalysisCtx) =>
      act(() =>
        root.render(<glmm.Options options={options} set={() => {}} ctx={ctx} disabled={false} />),
      );
    render(base);
    expect(host.textContent).toMatch(/Import raw data first/);
    render(withData);
    expect(host.textContent).toMatch(/Data layout/);
    render(base);
    expect(host.textContent).toMatch(/Import raw data first/);
    act(() => root.unmount());
  });
});

describe('the GLMM form’s interaction terms', () => {
  it('offers categorical predictors, and a zero-part picker that adds a term of its predictors', () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const ctx: AnalysisCtx = {
      ...base,
      data: {
        names: ['y', 'g', 'x', 'u'],
        cols: [col(0, 1, 0), col(1, 1, 2), col(0.5, 1, 2), col(1, 2, 1)],
      },
    };
    const options = {
      ...glmm.defaults(ctx),
      outcome: 'y',
      cluster: 'g',
      predictors: ['x', 'u'],
      categorical: ['u'],
      family: 'zinb' as const,
      ziPredictors: ['x', 'u'],
    };
    let got: typeof options | null = null;
    act(() =>
      root.render(
        <glmm.Options
          options={options}
          set={(o) => (got = o as typeof options)}
          ctx={ctx}
          disabled={false}
        />,
      ),
    );
    expect(host.textContent).toContain('Interaction terms');
    expect(host.textContent).toContain('Interaction terms of the zero part');
    const fields = [...host.querySelectorAll('.field')].filter((f) =>
      f.querySelector('label')?.textContent?.startsWith('Interaction terms of the zero part'),
    );
    const zero = fields[0];
    const boxes = [...zero.querySelectorAll('input[type=checkbox]')] as HTMLInputElement[];
    expect(boxes.length).toBe(2);
    act(() => boxes.forEach((b) => b.click()));
    const add = [...zero.querySelectorAll('button')].find((b) => b.textContent === 'Add term')!;
    act(() => add.click());
    expect(got!.ziInteractions).toEqual([['x', 'u']]);
    act(() => root.unmount());
  });
});
