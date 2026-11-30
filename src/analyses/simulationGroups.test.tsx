// @vitest-environment happy-dom
// The second group of a two-group design lists only the paths that differ from the first group's, so a path
// left alone follows the first group (McDesign.groups).
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { threeFormBlocks, threeFormShare, type McDesign } from '../engine/montecarlo';
import { DEFAULT_SETTINGS, type ModelState } from '../model/project';
import { mcAnalysis as t } from './simulation';
import type { AnalysisCtx } from './types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const K = (id: string) => ({
  id,
  name: id,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: [1, 2, 3].map((i) => `${id.toLowerCase()}${i}`),
  x: 0,
  y: 0,
  side: 'left' as const,
});
const model: ModelState = {
  constructs: [K('A'), K('B'), K('C')],
  paths: [
    { id: 'p', from: 'A', to: 'C' },
    { id: 'q', from: 'B', to: 'C' },
  ],
  moderations: [],
};
const ctx: AnalysisCtx = {
  data: null,
  info: null,
  settings: { ...DEFAULT_SETTINGS, engine: 'r' },
  pls: null,
  projectName: 'p',
  model,
};

function mount(options: McDesign, set: (d: McDesign) => void) {
  const host = document.createElement('div');
  const root = createRoot(host);
  act(() => root.render(<t.Options options={options} set={set} ctx={ctx} disabled={false} />));
  return { host, unmount: () => act(() => root.unmount()) };
}

/** The second group's value field of a path (the row reading "A → C … second"). */
const secondField = (host: HTMLElement, path: string) =>
  [...host.querySelectorAll('.mc-misspec-row')]
    .find((row) => row.textContent?.startsWith(path))!
    .querySelector('input') as HTMLInputElement;

const type = (input: HTMLInputElement, text: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });

describe('two groups: the second group’s paths', () => {
  it('start the same as the first group’s and store only the ones changed', () => {
    const d = t.defaults(ctx);
    const first = d.population.paths.find((x) => x.from === 'A')!.value;
    let saved: McDesign | null = null;
    const off = mount(d, (next) => (saved = next));
    const box = [...off.host.querySelectorAll('label.check')]
      .find((l) => l.textContent?.includes('Compare two groups'))!
      .querySelector('input') as HTMLInputElement;
    act(() => box.click());
    expect(saved!.groups).toEqual({ paths: [] });
    off.unmount();

    const on = mount(saved!, (next) => (saved = next));
    expect(Number(secondField(on.host, 'A → C').value)).toBe(first);
    type(secondField(on.host, 'A → C'), '0.6');
    expect(saved!.groups).toEqual({ paths: [{ from: 'A', to: 'C', value: 0.6 }] });
    on.unmount();

    // Set back to the first group's value: listed no more.
    const again = mount(saved!, (next) => (saved = next));
    type(secondField(again.host, 'A → C'), String(first));
    expect(saved!.groups).toEqual({ paths: [] });
    again.unmount();
  });
});

// The planned-missing designs set the share of missing values themselves (montecarlo.ts waveShare,
// threeFormShare): picking one, or the waves each case misses, stores that share as the rate.
describe('missing values: the mechanism and the waves each case misses', () => {
  /** The design with constructs added to the population: each a wave of the wave-missing design. */
  const withWaves = (waves: number, missing: McDesign['missing']): McDesign => {
    const d = t.defaults(ctx);
    const extra = Array.from({ length: waves - d.population.constructs.length }, (_, k) => ({
      ...d.population.constructs[0],
      name: `W${k}`,
      indicators: [1, 2, 3].map((i) => `w${k}_${i}`),
    }));
    return {
      ...d,
      population: { ...d.population, constructs: [...d.population.constructs, ...extra] },
      missing,
    };
  };
  const pick = (host: HTMLElement, mechanism: string) => {
    const select = host.querySelector('option[value="wave-missing"]')!
      .parentElement as HTMLSelectElement;
    act(() => {
      select.value = mechanism;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };
  const skipField = (host: HTMLElement) =>
    [...host.querySelectorAll('.field')]
      .find((f) => f.querySelector('label')?.textContent === 'Waves each case misses')!
      .querySelector('input') as HTMLInputElement;
  const MCAR = { rate: 0.1, mechanism: 'MCAR' as const, pls: 'mean' as const, cb: 'fiml' as const };

  it('picking a planned design stores its share as the rate; MCAR and MAR keep the rate', () => {
    let saved: McDesign | null = null;
    // (four waves of three indicators: the nine later values each missed by a third of the cases, 9 / 36)
    const four = withWaves(4, MCAR);
    const off = mount(four, (next) => (saved = next));
    pick(off.host, 'wave-missing');
    expect(saved!.missing).toEqual({ ...MCAR, mechanism: 'wave-missing', skip: 1, rate: 0.25 });
    pick(off.host, 'three-form');
    const planned = threeFormShare(threeFormBlocks(four.population));
    expect(planned).toBeGreaterThan(0);
    expect(saved!.missing).toEqual({ ...MCAR, mechanism: 'three-form', rate: planned });
    pick(off.host, 'MAR');
    expect(saved!.missing).toEqual({ ...MCAR, mechanism: 'MAR' });
    off.unmount();
  });

  it('the waves each case misses: whole waves, at most W − 3, the share following', () => {
    let saved: McDesign | null = null;
    // (five waves: at most two missed; 12 later values, each missed by skip / 4 of the cases, of 15)
    const five = withWaves(5, { ...MCAR, mechanism: 'wave-missing', skip: 1, rate: 0.2 });
    const on = mount(five, (next) => (saved = next));
    expect(on.host.textContent).toContain('of the 4 later waves');
    type(skipField(on.host), '2');
    expect(saved!.missing).toMatchObject({ skip: 2, rate: 0.4 });
    type(skipField(on.host), '1');
    expect(saved!.missing).toMatchObject({ skip: 1, rate: 0.2 });
    type(skipField(on.host), '1.6');
    expect(saved!.missing).toMatchObject({ skip: 2, rate: 0.4 });
    type(skipField(on.host), '9');
    expect(saved!.missing).toMatchObject({ skip: 2, rate: 0.4 });
    on.unmount();
  });
});
