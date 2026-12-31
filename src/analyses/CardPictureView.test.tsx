// @vitest-environment happy-dom
// The Model tab of the cards with their own model: every such card has a ModelView, and it draws the diagram (an SVG
// per panel) with its key and description, or says what to choose first.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { twinPicture } from './cardPictures';
import { CardPictureView } from './CardPictureView';
import { DEFAULT_SETTINGS } from '../model/project';
import { ANALYSIS_TYPES } from './registry';
import type { AnalysisCtx } from './types';

/** The cards that define their own model (not the canvas's). */
const OWN = [
  'twin',
  'riclpm',
  'gmm',
  'lcs',
  'dpm',
  'mtmm',
  'irt',
  'lca',
  'mnlfa',
  'cancorr',
  'regression',
  'glmm',
  'maihda',
  'bmvreg',
];

let host: HTMLDivElement;
afterEach(() => host?.remove());

function render(el: React.ReactNode) {
  host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(el));
  return () => act(() => root.unmount());
}

describe('card model views', () => {
  it('every card that defines its own model draws it on the Model tab', () => {
    const byId = new Map(ANALYSIS_TYPES.map((t) => [t.id, t]));
    for (const id of OWN) expect(byId.get(id)?.ModelView, id).toBeTypeOf('function');
  });

  it('draws the diagram, the key and the sentences', () => {
    const done = render(
      <CardPictureView
        pic={twinPicture({
          traits: [{ name: 'bmi', twin1: 'bmi1', twin2: 'bmi2' }],
          model: 'ACE',
          covariates: [],
        })}
        idPrefix="twin"
        empty="Choose a trait."
        shapes="Circles: A, C and E."
      />,
    );
    expect(host.querySelectorAll('svg.path-diagram').length).toBe(1);
    expect(host.textContent).toContain('Circles: A, C and E.');
    expect(host.querySelectorAll('.mix-explain li').length).toBeGreaterThan(2);
    // (the A and C correlations between twins are written on their arrows)
    expect(host.textContent).toContain('MZ 1, DZ .5');
    done();
  });

  it('says what to choose before there is a model', () => {
    const done = render(
      <CardPictureView pic={null} idPrefix="twin" empty="Choose a trait." shapes="" />,
    );
    expect(host.querySelector('svg')).toBeNull();
    expect(host.textContent).toBe('Choose a trait.');
    done();
  });

  it('the cards’ own ModelViews render with their default options', () => {
    for (const t of ANALYSIS_TYPES) {
      if (!t.ModelView || !OWN.includes(t.id)) continue;
      const MV = t.ModelView;
      const ctx: AnalysisCtx = {
        data: { names: ['a', 'b'], cols: [Float64Array.from([1, 2]), Float64Array.from([2, 1])] },
        info: null,
        settings: DEFAULT_SETTINGS,
        pls: null,
        projectName: 'p',
      };
      const done = render(<MV options={t.defaults(ctx) as never} ctx={ctx} />);
      expect(host.textContent!.length, t.id).toBeGreaterThan(0);
      done();
    }
  });
});
