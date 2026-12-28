// @vitest-environment happy-dom
// Pull-down items must fit the card and inspector panes: the browser draws an open <select> list as wide as its
// longest item, so a long item spills far past the pane. Detail belongs in the hint under the pull-down.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import { ANALYSIS_TYPES } from './registry';
import type { AnalysisCtx } from './types';

vi.mock('../figure/ggplot', () => ({ ggplotFile: vi.fn(), ggplotScript: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The longest item, in characters, that fits a pull-down in the narrowest pane. */
const MAX = 44;

const data = {
  names: ['y', 'a', 'b', 'g', 'n', 'w', 'k'],
  cols: Array.from({ length: 7 }, (_, k) => Float64Array.from([k, k + 1, k + 2, k + 3])),
  categories: { g: ['x', 'y', 'z'] },
};
const ctx = {
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
} as unknown as AnalysisCtx;

const text = (x: Element) => (x.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('pull-down items fit the pane', () => {
  it('every card’s pull-downs, at its defaults, its Add-menu entries and one choice further', () => {
    const long: string[] = [];
    for (const a of ANALYSIS_TYPES) {
      const presets = [
        a.defaults(ctx),
        ...(a.entries ?? []).map((e) => e.options(a.defaults(ctx), ctx)),
      ];
      const host = document.createElement('div');
      const root = createRoot(host);
      let next: unknown[] = [];
      const draw = (o: unknown) => {
        act(() =>
          root.render(
            <a.Options
              options={o as never}
              set={(n: unknown) => next.push(n)}
              ctx={ctx}
              disabled={false}
            />,
          ),
        );
        host.querySelectorAll('option').forEach((x) => {
          if (text(x).length > MAX) long.push(`${a.id}: ${text(x)}`);
        });
      };
      for (const o of presets) {
        draw(o);
        // every value of every pull-down, so that items shown only after a choice are seen too
        const menus = [...host.querySelectorAll('select')].map((s) =>
          [...s.options].map((x) => x.value),
        );
        menus.forEach((values, i) => {
          for (const v of values) {
            draw(o);
            const sel = host.querySelectorAll('select')[i] as HTMLSelectElement | undefined;
            if (!sel) continue;
            next = [];
            act(() => {
              sel.value = v;
              sel.dispatchEvent(new Event('change', { bubbles: true }));
            });
            for (const n of next) if (n && typeof n === 'object') draw(n);
          }
        });
      }
      act(() => root.unmount());
    }
    expect([...new Set(long)]).toEqual([]);
  });

  it('the inspector’s written-out pull-down items', () => {
    const files = [
      'src/components/GroupsEditor.tsx',
      'src/components/Inspector.tsx',
      'src/components/inspector/ModelSections.tsx',
      'src/components/inspector/ConstructSections.tsx',
    ];
    const long: string[] = [];
    for (const f of files) {
      const s = readFileSync(join(process.cwd(), f), 'utf8');
      for (const m of s.matchAll(/<option\b[^>]*>([^<{]+?)<\/option>/g)) {
        const t = m[1].replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
        if (t.length > MAX) long.push(`${f}: ${t}`);
      }
    }
    // and the inspector as rendered (its markup snapshots), for items built from lists
    const snap = readFileSync(
      join(process.cwd(), 'src/components/inspector/__snapshots__/inspector.test.tsx.snap'),
      'utf8',
    );
    for (const m of snap.matchAll(/<option\b[^>]*>([^<]*)<\/option>/g)) {
      const t = m[1].replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
      if (t.length > MAX) long.push(`inspector: ${t}`);
    }
    expect([...new Set(long)]).toEqual([]);
  });
});
