// @vitest-environment happy-dom
// The Add-analysis dialog: analyses by goal, the search with other names, the data filters, suggestions for the open
// data, the question flow, and the keyboard (Enter adds the first match, Escape clears the search, then closes).
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { AddAnalysisDialog } from './AddAnalysisDialog';
import { DEFAULT_SETTINGS } from '../../model/project';
import type { AnalysisCtx } from '../../analyses/types';
import type { CatalogEntry } from '../../analyses/catalog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function type(input: HTMLInputElement, text: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

const ctx = (names: string[], missing = 0): AnalysisCtx => ({
  data: { names, cols: names.map(() => new Float64Array([1, 2, 3])) },
  info: { fileName: 'd.csv', rows: 3, missingCells: missing, excluded: [] },
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
});

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
});

function open(c: AnalysisCtx = ctx(['a', 'b'])) {
  const onAdd = vi.fn<(e: CatalogEntry) => void>();
  const onText = vi.fn();
  const onClose = vi.fn();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <AddAnalysisDialog ctx={c} cards={0} onAdd={onAdd} onText={onText} onClose={onClose} />,
    ),
  );
  return { onAdd, onText, onClose };
}

const titles = () =>
  [...host.querySelectorAll('.add-list .add-item-title')].map((x) => x.textContent);
const search = () => host.querySelector('input[aria-label="Search analyses"]') as HTMLInputElement;
const button = (text: string) =>
  [...host.querySelectorAll('button')].find((b) =>
    b.textContent?.startsWith(text),
  ) as HTMLButtonElement;

it('lists the analyses under goals, with the goals as navigation', () => {
  open();
  const sections = [...host.querySelectorAll('.add-section h4')].map((h) => h.textContent);
  expect(sections).toContain('Compare groups or conditions');
  expect(sections).toContain('Measure a construct');
  expect(host.querySelectorAll('.add-goal').length).toBeGreaterThan(10);
  expect(titles().length).toBeGreaterThan(140);
});

it('finds an analysis by another name and adds the first match on Enter', () => {
  const { onAdd } = open();
  act(() => type(search(), 'cronbach'));
  expect(titles()).toEqual(['Scale reliability']);
  act(() => search().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  expect(onAdd).toHaveBeenCalledTimes(1);
  expect(onAdd.mock.calls[0][0].key).toBe('reliability|Scale reliability');
});

it('filters by the data an analysis needs', () => {
  open();
  act(() => button('Bayesian').click());
  const shown = titles();
  expect(shown.length).toBeGreaterThan(5);
  expect(shown.every((t) => /Bayes|hypotheses|DSEM/i.test(t!))).toBe(true);
  act(() => button('Clear filters').click());
  expect(titles().length).toBeGreaterThan(140);
});

it('suggests analyses for the open data, with the reason', () => {
  open(ctx(['id', 'dep1', 'dep2', 'dep3'], 5));
  const box = host.querySelector('[data-goal="suggested"]')!;
  expect(box.textContent).toContain('Missing data');
  expect(box.textContent).toContain('5 values are missing');
  expect(box.textContent).toContain('Latent growth curve');
});

it('leads to an analysis by questions, and back', () => {
  const { onAdd } = open();
  act(() => button('Help me choose').click());
  expect(host.querySelector('.add-question')!.textContent).toBe('What do you want to find out?');
  act(() => button('Compare groups or conditions').click());
  act(() => button('Means of a numeric variable').click());
  act(() => button('Two groups of different people').click());
  const picks = [...host.querySelectorAll('.add-chooser .add-item-title')].map(
    (x) => x.textContent,
  );
  expect(picks).toEqual(['Independent-samples t-test', 'Bayesian independent-samples t-test']);
  // the answers so far, each a way back to its question
  expect([...host.querySelectorAll('.add-trail button')].map((b) => b.textContent)).toEqual([
    'Compare groups or conditions',
    'Means of a numeric variable',
    'Two groups of different people',
  ]);
  act(() => button('‹ Back').click());
  expect(host.querySelector('.add-question')!.textContent).toBe('Which groups or occasions?');
  act(() => button('Two groups of different people').click());
  act(() => (host.querySelector('.add-chooser .add-item') as HTMLButtonElement).click());
  expect(onAdd.mock.calls[0][0].key).toBe('ttest|Independent-samples t-test');
});

it('clears the search on Escape, then closes', () => {
  const { onClose } = open();
  act(() => type(search(), 'kappa'));
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  expect(search().value).toBe('');
  expect(onClose).not.toHaveBeenCalled();
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  expect(onClose).toHaveBeenCalled();
});

it('adds a heading or a note from the Text section', () => {
  const { onText } = open();
  act(() => button('Note').click());
  expect(onText).toHaveBeenCalledWith('note');
});
