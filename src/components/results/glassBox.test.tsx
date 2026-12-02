// @vitest-environment happy-dom
// The Mathematics tab (GlassBox.tsx): the steps of the ML fit for the model on the canvas, and why it is not shown for
// another estimator.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../../engine/dataset';
import { emptyModel, useStore } from '../../store';
import { GlassBoxView } from './GlassBox';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const s = () => useStore.getState();
const data = parseCsv(
  readFileSync(join(__dirname, '..', '..', 'engine', '__fixtures__', 'mobi.csv'), 'utf8'),
).dataset;

function mount() {
  const host = document.createElement('div');
  const root = createRoot(host);
  act(() => root.render(<GlassBoxView />));
  return { host, unmount: () => act(() => root.unmount()) };
}

describe('the Mathematics tab', () => {
  it('shows S, the four matrices, Σ(θ), F_ML, the iterations, χ² and the standard errors of the model', () => {
    useStore.setState({ model: emptyModel(), past: [], future: [], data });
    const a = s().addConstruct(0, 0, ['IMAG1', 'IMAG2', 'IMAG3']);
    const b = s().addConstruct(300, 0, ['CUSA1', 'CUSA2', 'CUSA3']);
    s().addPath(a, b);
    useStore.setState({ settings: { ...s().settings, method: 'cbsem', estimator: 'ML' } });
    const { host, unmount } = mount();
    const text = host.textContent ?? '';
    for (const step of [
      'The data: the sample covariance matrix S',
      'The model as four matrices',
      'Σ(θ) = Λ (I − B)⁻¹ Ψ (I − B)⁻ᵀ Λᵀ + Θ',
      'F_ML(θ) = log|Σ(θ)| + tr(S Σ(θ)⁻¹) − log|S| − p',
      'Iterations',
      'χ² = N · F_ML(θ̂)',
      'Var(θ̂) = I(θ̂)⁻¹ / N',
    ])
      expect(text).toContain(step);
    // 21 moments, 13 parameters (4 loadings, 1 path, 2 factor variances, 6 error variances): 8 df
    expect(text).toContain('21 − 13 = 8 degrees of freedom');
    expect(host.querySelectorAll('.glass-free').length).toBeGreaterThan(13);
    unmount();
  });

  it('numbers the iterations as integers', () => {
    const { host, unmount } = mount();
    const table = [...host.querySelectorAll('table')].find((t) =>
      t.textContent?.includes('Largest scaled gradient'),
    );
    const first = table?.querySelector('tbody tr td')?.textContent;
    expect(first).toBe('0');
    unmount();
  });

  it('says why it is not shown for another estimator', () => {
    useStore.setState({ settings: { ...s().settings, estimator: 'MLR' } });
    const { host, unmount } = mount();
    expect(host.textContent).toMatch(/shown for maximum likelihood/);
    unmount();
  });
});
