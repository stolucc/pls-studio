// @vitest-environment happy-dom
// Labels that must follow what the engines compute: the PLS fit and path tables say which definition of d_G and f²
// the result uses (the built-in engine's, or the R package's), the ULS hint and note describe lavaan's robust
// standard errors and residual-based χ², and CB-SEM says it does not mean-replace missing values.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FitTestResult } from '../../engine/bootstrap';
import type { CbResult } from '../../engine/cbsem';
import { PLS_DEFINITION_NOTES, type PlsResult } from '../../engine/types';
import { DEFAULT_SETTINGS } from '../../model/project';
import { useStore } from '../../store';
import { EstimatorOptions, MissingValues } from '../inspector/ModelSections';
import { CbTab } from './CbTabs';
import { PlsTab, type PlsTabId } from './PlsTabs';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const disc = (srmr: number) => ({ srmr, dULS: 0.3, dG: 0.2 });
const plsBase = {
  fit: { saturated: disc(0.05), estimated: disc(0.06) },
  moderations: [],
  constructs: ['A', 'B'],
  hasPath: [
    [false, true],
    [false, false],
  ],
  pathCoef: [
    [0, 0.5],
    [0, 0],
  ],
  fSquare: [
    [null, 0.33],
    [null, null],
  ],
  vifInner: [
    [null, 1],
    [null, null],
  ],
};
const fitTest = {
  hi95: { saturated: disc(0.07), estimated: disc(0.07) },
  hi99: { saturated: disc(0.08), estimated: disc(0.08) },
} as unknown as FitTestResult;

const renderPls = (tab: PlsTabId, extra: Partial<PlsResult> = {}) => {
  useStore.setState({ job: null });
  const pls = { ...plsBase, ...extra } as unknown as PlsResult;
  act(() => root.render(<PlsTab tab={tab} pls={pls} boot={null} fitTest={fitTest} />));
  return host.textContent ?? '';
};

describe('PLS definitions', () => {
  it('labels d_G as natural-log based for built-in results, which carry no definitions field', () => {
    const text = renderPls('fit');
    expect(text).toContain(PLS_DEFINITION_NOTES.dG.ln);
    expect(text).not.toContain(PLS_DEFINITION_NOTES.dG.log10);
  });

  it('labels d_G as log10 based when the result comes from cSEM', () => {
    const text = renderPls('fit', { definitions: { dG: 'log10', fSquare: 'regression' } });
    expect(text).toContain(PLS_DEFINITION_NOTES.dG.log10);
    expect(text).not.toContain(PLS_DEFINITION_NOTES.dG.ln);
  });

  it('says which f² the path table shows', () => {
    expect(renderPls('paths')).toContain(PLS_DEFINITION_NOTES.fSquare.reestimate);
    const cSem = renderPls('paths', { definitions: { dG: 'log10', fSquare: 'regression' } });
    expect(cSem).toContain(PLS_DEFINITION_NOTES.fSquare.regression);
    expect(cSem).not.toContain('re-estimated without the path)');
  });
});

describe('ULS', () => {
  it('no longer calls ULS standard errors non-robust in the regression note', () => {
    const cb = {
      estimator: 'ULS',
      estimates: [],
      constructs: [],
      indicators: [],
      moderations: [],
      warnings: [],
    } as unknown as CbResult;
    act(() => root.render(<CbTab tab="paths" cb={cb} boot={null} />));
    expect(host.textContent).toContain('ULS estimates; standardised = std.all.');
    expect(host.textContent).not.toContain('not robust');
  });

  it('describes lavaan’s robust standard errors and residual-based χ² in the estimator hint', () => {
    useStore.setState({ settings: { ...DEFAULT_SETTINGS, method: 'cbsem', estimator: 'ULS' } });
    act(() => root.render(<EstimatorOptions />));
    const text = host.textContent ?? '';
    expect(text).toContain('robust.sem.nt');
    expect(text).toContain('browne.residual.nt');
    expect(text).not.toContain('no χ² p-value');
  });
});

describe('CB-SEM missing values', () => {
  it('says mean replacement is not used for CB-SEM, and only for CB-SEM', () => {
    useStore.setState({ settings: { ...DEFAULT_SETTINGS, method: 'cbsem', missing: 'mean' } });
    act(() => root.render(<MissingValues />));
    expect(host.textContent).toContain('CB-SEM does not use mean replacement');
    useStore.setState({ settings: { ...DEFAULT_SETTINGS, method: 'pls', missing: 'mean' } });
    act(() => root.render(<MissingValues />));
    expect(host.textContent).not.toContain('CB-SEM does not use mean replacement');
  });
});
