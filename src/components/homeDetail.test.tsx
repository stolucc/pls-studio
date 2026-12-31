// @vitest-environment happy-dom
// Home-screen example cards are all one size; clicking one shows the whole example in the panel on the right.

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGE_EXAMPLES } from '../examples/packages';
import { HomeScreen } from './HomeScreen';
import { showEveryExample } from './homeTestUtils';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mount = () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  act(() => {
    createRoot(host).render(<HomeScreen />);
  });
  showEveryExample(host);
  return host;
};

it('opens the details of a card in the side panel, switches between cards, and closes by ×, Escape or a second click', () => {
  const host = mount();
  expect(host.querySelector('.example-detail')).toBeNull();
  // a package example whose data are downloaded at use: its import button is in the panel, not on the card
  const remote = PACKAGE_EXAMPLES.find((e) => e.data.remote)!;
  const cards = [...host.querySelectorAll<HTMLElement>('.example-card')];
  const card = cards.find((c) => c.querySelector('.example-title')!.textContent === remote.title)!;
  expect(card.textContent).not.toContain('Import downloaded files');
  act(() => {
    card.click();
  });
  let panel = host.querySelector('.example-detail')!;
  expect(panel.getAttribute('aria-label')).toBe(`Example: ${remote.title}`);
  expect(panel.textContent).toContain(remote.description);
  expect(panel.textContent).toContain(remote.source);
  expect(panel.textContent).toContain('Import downloaded files');
  expect(card.classList.contains('selected')).toBe(true);
  expect(host.querySelector('.home')!.classList.contains('with-detail')).toBe(true);
  expect(card.querySelector('.example-title')!.getAttribute('aria-expanded')).toBe('true');
  // another card replaces it
  const other = cards.find((c) => c !== card)!;
  act(() => {
    other.querySelector<HTMLElement>('.example-title')!.click();
  });
  panel = host.querySelector('.example-detail')!;
  expect(panel.getAttribute('aria-label')).toBe(
    `Example: ${other.querySelector('.example-title')!.textContent}`,
  );
  // a second click on the same card closes it
  act(() => {
    other.click();
  });
  expect(host.querySelector('.example-detail')).toBeNull();
  // × and Escape close it
  act(() => {
    card.click();
  });
  act(() => {
    host.querySelector<HTMLElement>('.example-detail-close')!.click();
  });
  expect(host.querySelector('.example-detail')).toBeNull();
  act(() => {
    card.click();
  });
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  });
  expect(host.querySelector('.example-detail')).toBeNull();
  expect(host.querySelector('.home')!.classList.contains('with-detail')).toBe(false);
});

it('the Open button on a card opens the example without opening the details', () => {
  const host = mount();
  const btn = host.querySelector<HTMLElement>('.example-card .example-foot .btn')!;
  expect(btn.textContent).toBe('Open example');
  // (the foot stops the click: the details stay closed)
  const foot = btn.closest('.example-foot')!;
  act(() => {
    foot.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(host.querySelector('.example-detail')).toBeNull();
});

it('gives every card the same height and keeps the full text for the panel', () => {
  const css = readFileSync(join(__dirname, '..', 'styles.css'), 'utf8');
  const rule = css.match(/\n\.example-card \{[^}]*\}/)![0];
  expect(rule).toMatch(/height: 320px/);
  expect(rule).toMatch(/overflow: hidden/);
  expect(css).toMatch(/\.example-detail \{[^}]*position: fixed/);
});
