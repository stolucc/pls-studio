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
