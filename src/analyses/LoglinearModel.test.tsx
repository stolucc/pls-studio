// The loglinear card's term builder and its interaction graph on the Model tab.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { loglinearAnalysis } from './loglinear';
import {
  describeLoglinear,
  generatingClass,
  InteractionGraph,
  PRESETS,
  TermsEditor,
} from './LoglinearModel';
import type { AnalysisCtx } from './types';

const fs = ['A', 'B', 'C', 'D'];

describe('loglinear model terms', () => {
  it('keeps the generating class: a term inside another is dropped, duplicates too', () => {
    expect(generatingClass([['A', 'B'], ['A'], ['B', 'A'], ['A', 'B', 'C'], ['D']])).toEqual([
      ['A', 'B', 'C'],
      ['D'],
    ]);
  });
  it('presets: independence, all two-way, all three-way, saturated', () => {
    const t = Object.fromEntries(PRESETS.map((p) => [p.id, p.terms(['A', 'B', 'C'])]));
    expect(t.independence).toEqual([['A'], ['B'], ['C']]);
    expect(t['two-way']).toEqual([
      ['A', 'B'],
      ['A', 'C'],
      ['B', 'C'],
    ]);
    expect(t['three-way']).toEqual([['A', 'B', 'C']]);
    expect(t.saturated).toEqual([['A', 'B', 'C']]);
  });
});

describe('what the model says', () => {
  it('a chain A–B–C–D: independences given the separating neighbours', () => {
    const s = describeLoglinear(fs, [
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'D'],
    ]);
    expect(s[0]).toBe('Generating class: [AB] [BC] [CD] (A × B, B × C, C × D).');
    expect(s).toContain('A and C are independent given B (no line between them).');
    expect(s).toContain('A and D are independent given B (no line between them).');
    expect(s).toContain('B and D are independent given C (no line between them).');
  });
  it('a three-way term, a factor on its own, a factor in no term', () => {
    const s = describeLoglinear(fs, [['A', 'B', 'C']]);
    expect(s).toContain('D is in no term: uniform over its categories.');
    expect(s).toContain(
      'A × B × C: the association of any two of A, B and C differs with the level of the other.',
    );
    const t = describeLoglinear(fs, [['A', 'B'], ['C'], ['D']]);
    expect(t).toContain('Independent of the other factors: C and D.');
    expect(describeLoglinear(fs, [])[0]).toMatch(/screens/);
  });
});

describe('the interaction graph and the card', () => {
  it('draws a line per associated pair and a region per term of three or more', () => {
    const h = renderToStaticMarkup(
      <InteractionGraph
        factors={fs}
        terms={[
          ['A', 'B', 'C'],
          ['C', 'D'],
        ]}
      />,
    );
    expect(h.match(/<line /g)).toHaveLength(4);
    expect(h.match(/<polygon /g)).toHaveLength(1);
    expect(h.match(/<circle /g)).toHaveLength(4);
  });
  it('the term builder and the Model tab', () => {
    const h = renderToStaticMarkup(
      <TermsEditor value={[['A', 'B'], ['C']]} factors={['A', 'B', 'C']} onChange={() => {}} />,
    );
    expect(h).toContain('aria-label="Remove A × B"');
    expect(h).toContain('All two-way associations');
    const View = loglinearAnalysis.ModelView!;
    const m = renderToStaticMarkup(
      <View
        options={{
          ...loglinearAnalysis.defaults({} as AnalysisCtx),
          factors: ['A', 'B', 'C'],
          model: [
            ['A', 'B'],
            ['B', 'C'],
          ],
        }}
        ctx={{} as AnalysisCtx}
      />,
    );
    expect(m).toContain('aria-label="Interaction graph of the loglinear model"');
    expect(m).toContain('A and C are independent given B');
  });
});
