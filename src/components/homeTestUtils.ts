// For the home-screen tests: the examples list only shows once a goal (or a search, or a filter) is chosen, a
// screenful at a time; these show every one of them.
import { act } from 'react';

/** Clicks "Show all" under every list of example cards. */
export function showEveryCard(host: HTMLElement) {
  for (const b of [...host.querySelectorAll<HTMLButtonElement>('.example-more')])
    act(() => b.click());
}

/** Chooses "All examples" among the goals and shows every card. */
export function showEveryExample(host: HTMLElement) {
  const all = [...host.querySelectorAll<HTMLButtonElement>('.goal-card')].find((b) =>
    b.textContent?.startsWith('All examples'),
  )!;
  act(() => all.click());
  showEveryCard(host);
}
