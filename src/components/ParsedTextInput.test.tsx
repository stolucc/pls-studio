// @vitest-environment happy-dom
// Text fields of parsed values keep the text as typed: the multinomial test's expected proportions (decimal points,
// separators) and a within-subject factor's level names (spaces inside a name), typed one key at a time into the
// card forms as a user types them.
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import type { FreqTestOptions } from '../analyses/tests';
import { freqTestAnalysis, parseProportions } from '../analyses/tests';
import type { AnalysisCtx } from '../analyses/types';
import { WithinDesignForm, type WithinDesign } from '../analyses/withinDesign';
import { ParsedTextInput } from './ParsedTextInput';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

function mount(node: React.ReactNode): HTMLElement {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
}

/** Type `text` into the field one key at a time, as a user does: each key adds to what the field shows. */
function typeKeys(el: HTMLInputElement, text: string) {
  for (const key of text) {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
        el,
        el.value + key,
      );
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
}

describe('a text field of a parsed value', () => {
  it('shows what was typed while it means the value, and the value printed after a change elsewhere', () => {
    let latest: number[] = [];
    let reset: () => void = () => {};
    function Host() {
      const [value, setValue] = useState<number[]>([]);
      latest = value;
      reset = () => setValue([3, 4]);
      return (
        <ParsedTextInput
          aria-label="list"
          value={value}
          parse={parseProportions}
          print={(p) => p.join(', ')}
          onChange={setValue}
        />
      );
    }
    const el = mount(<Host />).querySelector('input')!;
    typeKeys(el, '1, 0.5');
    expect(el.value).toBe('1, 0.5');
    expect(latest).toEqual([1, 0.5]);
    act(() => reset());
    expect(el.value).toBe('3, 4');
  });
});

describe('the multinomial test’s expected proportions', () => {
  it('take several numbers with decimals, typed key by key', () => {
    const ctx = {
      data: { names: ['x'], cols: [new Float64Array([1, 2, 3])] },
      info: null,
      settings: DEFAULT_SETTINGS,
      pls: null,
    } as unknown as AnalysisCtx;
    let options: FreqTestOptions = {
      ...freqTestAnalysis.defaults(ctx),
      type: 'multinomial',
      variable: 'x',
    };
    function Host() {
      const [o, setO] = useState(options);
      options = o;
      return <freqTestAnalysis.Options options={o} set={setO} ctx={ctx} disabled={false} />;
    }
    const el = mount(<Host />).querySelector<HTMLInputElement>('#fq-props')!;
    typeKeys(el, '1, 2.5, 0.25');
    expect(el.value).toBe('1, 2.5, 0.25');
    expect(options.proportions).toEqual([1, 2.5, 0.25]);
  });
});

describe('a within-subject factor’s level names', () => {
  it('keep their spaces while typed', () => {
    let design: WithinDesign = {
      levels: [],
      factorName: 'condition',
      between: '',
      factors: [
        { name: 'dose', levels: [''] },
        { name: 'time', levels: ['1', '2'] },
      ],
      cells: ['', '', '', ''],
    };
    function Host() {
      const [o, setO] = useState(design);
      design = o;
      return <WithinDesignForm o={o} set={setO} numeric={['a', 'b']} id="wd" />;
    }
    const el = mount(<Host />).querySelector<HTMLInputElement>('#wd-l0')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, '');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    typeKeys(el, 'high dose, low dose');
    expect(el.value).toBe('high dose, low dose');
    expect(design.factors![0].levels).toEqual(['high dose', 'low dose']);
  });
});
