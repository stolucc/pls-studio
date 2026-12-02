// @vitest-environment happy-dom
// Heatmap shading of results tables: tints by value (diverging and sequential), the columns a scale
// shades, flagged and pre-shaded cells left alone, and one remembered switch shown only on tables
// that offer it.

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { c, Table, type Cell } from './Table';
import {
  CORRELATION_HEAT,
  heatColumn,
  HTMT_HEAT,
  OUTER_MODEL_HEAT,
  useHeatmap,
  type HeatScale,
} from './heatmap';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// happy-dom drops color-mix() as invalid CSS (browsers accept it), so inside the table the tint is
// stood in for by a plain colour that encodes the real one: rgb(tint%, 0, sequential ? 1 : 0).
// The real strings are checked directly in the heatBackground tests.
vi.mock('./heatmap', async (importOriginal) => {
  const real = await importOriginal<typeof import('./heatmap')>();
  return {
    ...real,
    heatBackground: (v: number, scale: HeatScale) => {
      const css = real.heatBackground(v, scale);
      const tint = css?.match(/(\d+)%/)?.[1];
      return tint ? `rgb(${tint}, 0, ${scale.kind === 'sequential' ? 1 : 0})` : undefined;
    },
  };
});

// The real function (the import above is the stand-in).
const { heatBackground } = await vi.importActual<typeof import('./heatmap')>('./heatmap');

describe('heatBackground', () => {
  it('tints positive and negative values by their size, full at the limit', () => {
    expect(heatBackground(1, CORRELATION_HEAT)).toBe(
      'color-mix(in srgb, var(--heat-pos) 55%, transparent)',
    );
    expect(heatBackground(-0.5, CORRELATION_HEAT)).toBe(
      'color-mix(in srgb, var(--heat-neg) 28%, transparent)',
    );
    // Beyond the limit: still full strength.
    expect(heatBackground(-3, CORRELATION_HEAT)).toContain('--heat-neg) 55%');
    expect(heatBackground(0, CORRELATION_HEAT)).toBeUndefined();
  });

  it('tints a sequential scale from its minimum to its maximum', () => {
    expect(heatBackground(0, HTMT_HEAT)).toBeUndefined();
    expect(heatBackground(0.9, HTMT_HEAT)).toBe(
      'color-mix(in srgb, var(--heat-seq) 50%, transparent)',
    );
    expect(heatBackground(1.4, HTMT_HEAT)).toContain('--heat-seq) 55%');
  });

  it('leaves non-finite values and degenerate scales untinted', () => {
    expect(heatBackground(Number.NaN, CORRELATION_HEAT)).toBeUndefined();
    const flat: HeatScale = { kind: 'sequential', min: 1, max: 1 };
    expect(heatBackground(1, flat)).toBeUndefined();
    expect(heatBackground(0.5, { kind: 'diverging', limit: 0 })).toBeUndefined();
  });

  it('shades all columns but the first, or the named ones', () => {
    const headers = ['Indicator', 'Construct', 'Type', 'Loading', 'Weight', 'VIF'];
    expect(headers.map((_, k) => heatColumn(CORRELATION_HEAT, headers, k))).toEqual([
      false,
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(headers.map((_, k) => heatColumn(OUTER_MODEL_HEAT, headers, k))).toEqual([
      false,
      false,
      false,
      true,
      true,
      false,
    ]);
  });
});

describe('Table with a heatmap', () => {
  afterEach(() => {
    useHeatmap.setState({ on: false });
    localStorage.clear();
  });

  function render(heat?: HeatScale, rows?: Cell[][]) {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    act(() =>
      root.render(
        <Table
          title="HTMT"
          file="htmt"
          columns={['', 'A', 'B']}
          rows={
            rows ?? [
              [c('A'), c(null), c(null)],
              [c('B'), c(0.5), c(0.95, 'bad')],
            ]
          }
          heat={heat}
        />,
      ),
    );
    const cell = (r: number, k: number) =>
      host.querySelectorAll('tbody tr')[r].querySelectorAll('td')[k] as HTMLElement;
    const toggle = () =>
      [...host.querySelectorAll('button')].find((b) => b.textContent === 'Heatmap');
    const done = () => {
      act(() => root.unmount());
      host.remove();
    };
    return { cell, toggle, done };
  }

  it('offers the switch only on tables with a scale', () => {
    const plain = render();
    expect(plain.toggle()).toBeUndefined();
    plain.done();
    const shaded = render(HTMT_HEAT);
    expect(shaded.toggle()).toBeDefined();
    shaded.done();
  });

  it('switches on and off, and remembers the choice', () => {
    const t = render(HTMT_HEAT);
    expect(t.toggle()!.getAttribute('aria-pressed')).toBe('false');
    act(() => t.toggle()!.click());
    expect(t.toggle()!.getAttribute('aria-pressed')).toBe('true');
    expect(useHeatmap.getState().on).toBe(true);
    expect(localStorage.getItem('pls-studio:heatmap')).toBe('1');
    act(() => t.toggle()!.click());
    expect(t.toggle()!.getAttribute('aria-pressed')).toBe('false');
    expect(localStorage.getItem('pls-studio:heatmap')).toBe('0');
    t.done();
  });

  function cells(heat: HeatScale, rows: Cell[][]): string[] {
    const t = render(heat, rows);
    const styles = [...rows[0].keys()].map((k) => t.cell(0, k).style.background);
    t.done();
    return styles;
  }

  it('tints only when switched on, and keeps flagged cells’ own colour', () => {
    const rows = [[c('B'), c(0.5), c(0.95, 'bad')]];
    expect(cells(HTMT_HEAT, rows)).toEqual(['', '', '']);
    useHeatmap.setState({ on: true });
    // 0.5 on the HTMT scale: a 28% sequential tint.
    expect(cells(HTMT_HEAT, rows)).toEqual(['', 'rgb(28, 0, 1)', '']);
    // (The cell flagged bad, above the HTMT threshold, keeps its status colour.)
  });

  it('does not override a cell that has its own shading', () => {
    useHeatmap.setState({ on: true });
    const rows = [[c('A'), { v: 0.8, bg: 'rgb(1, 2, 3)' }, c(0.8)]];
    expect(cells(CORRELATION_HEAT, rows)).toEqual(['', 'rgb(1, 2, 3)', 'rgb(44, 0, 0)']);
  });
});
