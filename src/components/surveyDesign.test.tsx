// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { emptyModel, useStore } from '../store';
import { StrataEditor } from './GroupsEditor';

const s = () => useStore.getState();
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mount(el: React.ReactElement) {
  const host = document.createElement('div');
  const root = createRoot(host);
  act(() => root.render(el));
  return { host, unmount: () => act(() => root.unmount()) };
}

function choose(host: HTMLElement, label: string, value: string) {
  const select = host.querySelector(`select[aria-label="${label}"]`) as HTMLSelectElement;
  expect(select, label).toBeTruthy();
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('the survey section with sampling clusters and no strata', () => {
  it('offers the design-based fit (lavaan.survey), then its options with the unstratified jackknife', () => {
    const col = (f: (i: number) => number) => Float64Array.from({ length: 40 }, (_, i) => f(i));
    useStore.setState({
      model: { ...emptyModel(), cluster: 'school' },
      data: {
        names: ['y1', 'school', 'region'],
        cols: [col((i) => i % 5), col((i) => i % 8), col((i) => i % 2)],
      },
      past: [],
      future: [],
    });
    const { host, unmount } = mount(<StrataEditor />);
    expect(host.querySelector('select[aria-label="Design variance"]')).toBeNull();
    choose(host, 'Clusters and weights without strata', 'design');
    expect(s().model.designBased).toBe(true);
    expect(host.textContent).toContain('Delete-one-cluster jackknife (survey JK1 replicates)');
    choose(host, 'Design variance', 'jackknife');
    expect(s().model.surveyVariance).toBe('jackknife');
    choose(host, 'Clusters and weights without strata', 'lavaan');
    expect(s().model).not.toHaveProperty('designBased');
    expect(s().model).not.toHaveProperty('surveyVariance');
    expect(host.querySelector('select[aria-label="Design variance"]')).toBeNull();
    unmount();
  });

  it('is not offered without clusters or weights', () => {
    useStore.setState({
      model: emptyModel(),
      data: { names: ['y1', 'region'], cols: [Float64Array.of(1, 2, 3), Float64Array.of(1, 1, 2)] },
      past: [],
      future: [],
    });
    const { host, unmount } = mount(<StrataEditor />);
    expect(
      host.querySelector('select[aria-label="Clusters and weights without strata"]'),
    ).toBeNull();
    unmount();
  });
});
