// @vitest-environment happy-dom
// The sum-score benchmark tab (SumScores.tsx): the paths of PLS and of sum scores side by side for the model on the
// canvas, and why it is not shown for another weighting approach.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../../engine/dataset';
import { estimatePls } from '../../engine/pls';
import type { PlsResult } from '../../engine/types';
import { toSpec } from '../../model/project';
import { plsOptionsOf } from '../../runOptions';
import { emptyModel, useStore } from '../../store';
import { SumScoreBenchmarkView } from './SumScores';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const s = () => useStore.getState();
const data = parseCsv(
  readFileSync(join(__dirname, '..', '..', 'engine', '__fixtures__', 'mobi.csv'), 'utf8'),
).dataset;

function mount(pls: PlsResult) {
  const host = document.createElement('div');
  const root = createRoot(host);
  act(() => root.render(<SumScoreBenchmarkView pls={pls} />));
  return { host, unmount: () => act(() => root.unmount()) };
}

describe('the sum-score benchmark tab', () => {
  it('shows each path, R² and score agreement for PLS and sum scores', () => {
    useStore.setState({ model: emptyModel(), past: [], future: [], data });
    const sat = s().addConstruct(0, 0, ['CUSA1', 'CUSA2', 'CUSA3']);
    const loy = s().addConstruct(300, 0, ['CUSL1', 'CUSL2', 'CUSL3']);
    s().addPath(sat, loy);
    useStore.setState({ settings: { ...s().settings, method: 'pls', consistent: false } });
    const pls = estimatePls(data, toSpec(s().model), plsOptionsOf(s().settings));
    const { host, unmount } = mount(pls);
    const text = host.textContent ?? '';
    expect(text).toContain('Path coefficients: PLS and sum scores');
    expect(text).toContain('How closely each PLS score follows its sum score');
    expect(host.querySelectorAll('table')).toHaveLength(3);
    // the PLS path is the result's own
    expect(text).toContain(pls.pathCoef[0][1].toFixed(3));
    unmount();
  });

  it('says why it is not shown for another weighting approach', () => {
    const pls = { approach: 'GSCA' } as PlsResult;
    const { host, unmount } = mount(pls);
    expect(host.textContent).toMatch(/choose PLS path modeling/);
    unmount();
  });
});
