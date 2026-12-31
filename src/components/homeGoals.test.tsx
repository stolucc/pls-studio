// @vitest-environment happy-dom
// The home screen does not open on hundreds of examples: a few to start with and the goals; the cards of a goal
// show once it is chosen, a screenful at a time. Every example belongs to at least one goal.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { PACKAGE_EXAMPLES } from '../examples/packages';
import { exampleTags } from '../examples/tags';
import { exampleGoals, STARTERS } from '../examples/goals';
import { EXAMPLES, EXAMPLES_SHOWN, HomeScreen } from './HomeScreen';
import { showEveryCard } from './homeTestUtils';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mount = () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  act(() => createRoot(host).render(<HomeScreen />));
  return host;
};
const goal = (host: HTMLElement, title: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('.goal-card')].find((b) =>
    b.textContent?.startsWith(title),
  )!;

it('opens on the starters and the goals, not on the example cards', () => {
  const host = mount();
  expect(host.querySelectorAll('.example-card').length).toBe(0);
  expect(host.querySelectorAll('.starter-card').length).toBe(STARTERS.length);
  expect(host.querySelectorAll('.goal-card').length).toBeGreaterThan(10);
  expect(host.textContent).toContain('Compare two groups');
});

it('every starter is an example that exists', () => {
  const ids = new Set([...EXAMPLES.map((e) => e.id), ...PACKAGE_EXAMPLES.map((e) => e.id)]);
  expect(STARTERS.filter((s) => !ids.has(s.id)).map((s) => s.id)).toEqual([]);
});

it('opens a starter’s details in the side panel', () => {
  const host = mount();
  act(() => (host.querySelector('.starter-card') as HTMLButtonElement).click());
  expect(host.querySelector('.example-detail')).not.toBeNull();
});

it('shows a goal’s examples once chosen, a screenful at a time, and hides them again', () => {
  const host = mount();
  act(() => goal(host, 'Compare groups').click());
  const compare = [
    ...EXAMPLES.filter((e) => exampleGoals(e.tags).includes('compare')),
    ...PACKAGE_EXAMPLES.filter((e) =>
      exampleGoals(exampleTags(e), e.panel?.kind).includes('compare'),
    ),
  ];
  showEveryCard(host);
  const titles = [...host.querySelectorAll('.example-card .example-title')].map(
    (t) => t.textContent,
  );
  expect(titles.length).toBe(compare.length);
  expect(titles).toContain('Independent-samples t-test: fuel use by transmission');
  act(() => goal(host, 'Compare groups').click());
  expect(host.querySelectorAll('.example-card').length).toBe(0);
  act(() => goal(host, 'All examples').click());
  expect(host.querySelectorAll('.example-card').length).toBeLessThanOrEqual(2 * EXAMPLES_SHOWN);
  expect(host.querySelector('.example-more')!.textContent).toMatch(/^Show all \d+$/);
});

it('puts every example under at least one goal, and the opened card’s goal first', () => {
  for (const e of PACKAGE_EXAMPLES)
    expect(exampleGoals(exampleTags(e), e.panel?.kind).length).toBeGreaterThan(0);
  expect(exampleGoals(['Basic statistics', 't-test'], 'ttest')).toEqual(['compare']);
  expect(exampleGoals(['CB-SEM', 'Growth curve'])).toEqual(['time']);
  expect(exampleGoals(['CB-SEM', 'Covariance input'])).toEqual(['model']);
});
