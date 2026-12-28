// @vitest-environment happy-dom
// A loading label that a constraint sets is drawn with its formula on the arrow,
// as path diagrams write a constrained loading (Grimm, Ram & Estabrook, 2017,
// Fig. 18.1); the whole formula is on hover, and the pill grows to fit it.

import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { ReactFlowProvider } from '@xyflow/react';
import { beforeAll, expect, it } from 'vitest';
import { indicatorLabels, withFormulas } from '../diagramLabels';
import { constructGeometry } from '../geometry';
import { labelFormulas, type Construct, type ModelState } from '../model/project';
import { placeModel } from '../placement';
import { useStore } from '../store';
import { ConstructNode } from './ConstructNode';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeAll(() => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const b3: Construct = {
  id: 'b3',
  name: 'b3',
  type: 'factor',
  mode: 'A',
  indicators: ['h1', 'h2', 'h3'],
  loadingLabels: { h1: 'L1', h2: 'L2' },
  scaling: 'variance',
  x: 0,
  y: 0,
  side: 'left',
};
const model: ModelState = {
  constructs: [b3],
  paths: [],
  moderations: [],
  inequalities: 'L1 == 2*gamma\nL2 == gamma^2',
};

function render(m: ModelState) {
  useStore.setState({
    model: m,
    settings: { ...useStore.getState().settings, method: 'cbsem' },
  } as never);
  const placed = placeModel(m, false).constructs[0];
  const labels = withFormulas(
    indicatorLabels(placed, 'cbsem', null),
    placed,
    'cbsem',
    labelFormulas(m),
  );
  const host = document.createElement('div');
  const root = createRoot(host);
  const props = {
    id: 'b3',
    selected: false,
    data: {
      construct: placed,
      geom: constructGeometry(placed),
      r2: null,
      labels,
      hasError: false,
      tool: 'select',
      method: 'cbsem',
    },
  };
  act(() =>
    root.render(
      <ReactFlowProvider>
        <ConstructNode {...(props as unknown as ComponentProps<typeof ConstructNode>)} />
      </ReactFlowProvider>,
    ),
  );
  const texts = [...host.querySelectorAll('text.ilabel')].map((t) => t.textContent);
  const titles = [...host.querySelectorAll('[data-ind] title')].map((t) => t.textContent);
  const widths = [...host.querySelectorAll('rect.ilabel-bg')].map((r) =>
    Number(r.getAttribute('width')),
  );
  act(() => root.unmount());
  return { texts, titles, widths };
}

it('draws the formula on a loading that a constraint sets, with the whole formula on hover', () => {
  const { texts, titles, widths } = render(model);
  expect(texts).toEqual(['2·gamma', 'gamma^2']);
  expect(titles).toContain('L1 = 2*gamma (constraint)');
  expect(titles).toContain('L2 = gamma^2 (constraint)');
  // The pill fits its text (about 5.8 px a character plus 6 px of padding).
  expect(widths[0]).toBe(47);
  expect(widths[1]).toBe(47);
  // A longer formula: the arrows beside the factor grow until it fits.
  const long = render({ ...model, inequalities: 'L1 == 2*gamma\nL2 == -gamma*exp(gamma*2)' });
  expect(long.texts).toEqual(['2·gamma', '-gamma·exp(gamma·2)']);
  // One too long to draw at all: its name, the formula on hover.
  const longer = `-gamma*exp(gamma*0.25)*0.0833 + (exp(gamma*0.0833) - 1)`;
  const cut = render({ ...model, inequalities: `L1 == 2*gamma\nL2 == ${longer}` });
  expect(cut.texts).toEqual(['2·gamma', 'L2']);
  expect(cut.titles).toContain(`L2 = ${longer} (constraint)`);
});

it('draws the label name where the formula would run into the next arrow', () => {
  // Indicators hanging below: the label centres are about 40 px apart.
  const { texts, titles } = render({
    ...model,
    constructs: [{ ...b3, side: 'bottom' }],
  });
  expect(texts).toEqual(['L1', 'L2']);
  expect(titles).toContain('L2 = gamma^2 (constraint)');
});
