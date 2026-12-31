// The DSEM card's picture of its model: read from the MODEL statements, a path diagram per level and sentences.

import { describe, expect, it } from 'vitest';
import { MPLUS_EXAMPLES } from '../examples/mplus';
import { dsemPicture } from './dsemPicture';
import { depths, layoutPanel } from './pathPicture';

const syntaxOf = (id: string) =>
  (MPLUS_EXAMPLES.find((e) => e.id === id)!.panel as { syntax: string }).syntax;
const edge = (from: string, to: string, extra = {}) => ({ from, to, kind: 'arrow', ...extra });

describe('the DSEM model as a picture', () => {
  it('draws every DSEM example without failing, each level a panel', () => {
    const all = MPLUS_EXAMPLES.filter((e) => e.panel?.kind === 'dsem');
    expect(all.length).toBeGreaterThan(20);
    for (const ex of all) {
      const p = dsemPicture((ex.panel as { syntax: string }).syntax);
      expect(p.panels.length, ex.id).toBeGreaterThan(0);
      expect(p.sentences.length, ex.id).toBeGreaterThan(1);
    }
  });

  it('a two-level DSEM: lag with a random slope, a random log variance, a between-level outcome (ex. 9.30)', () => {
    const p = dsemPicture(syntaxOf('mplus-ex9.30'));
    expect(p.panels.map((x) => x.title)).toEqual(['Within', 'Between']);
    const [w, b] = p.panels;
    expect(w.nodes).toContainEqual({ id: 'y&1', kind: 'lag', label: 'y (t−1)' });
    expect(w.nodes.find((n) => n.id === 'y')?.marks).toEqual(['logv: random log variance']);
    expect(w.edges).toEqual([edge('y&1', 'y', { random: 's' })]);
    // the random effects are circles, the between-level covariates boxes
    expect(b.nodes.filter((n) => n.kind === 'random').map((n) => n.id)).toEqual(['y', 's', 'logv']);
    expect(b.nodes.filter((n) => n.kind === 'observed').map((n) => n.id)).toEqual(['w', 'z']);
    expect(b.edges).toContainEqual(edge('logv', 'z'));
    expect(b.edges.filter((e) => e.kind === 'with')).toHaveLength(3);
    const text = p.sentences.join(' ');
    expect(text).toContain('Two levels: rows within clusters of subject.');
    expect(text).toContain('Occasions on time in steps of 1');
    expect(text).toContain(
      'Within level: y on y (t−1) (random slope s); y’s residual variance varies over subject',
    );
    expect(text).toContain(
      'circles: y at the subject level (random intercepts); the random effects s and logv',
    );
    expect(text).toContain('z on y, s and logv; covariances among y, s and logv.');
  });

  it('a range of random effects runs over them in the order declared (ex. 9.32: s1-s21 is s1 s2 s12 s21)', () => {
    const p = dsemPicture(syntaxOf('mplus-ex9.32'));
    const b = p.panels[1];
    expect(b.nodes.map((n) => n.id)).toEqual(['y1', 'y2', 's1', 's2', 's12', 's21']);
    // all 15 pairs once each
    expect(b.edges.filter((e) => e.kind === 'with')).toHaveLength(15);
    expect(p.panels[0].edges).toContainEqual(edge('y2&1', 'y1', { random: 's12' }));
  });

  it('random loadings, a factor’s cluster-level part, lagged factors and cross-classified levels', () => {
    const rl = dsemPicture(syntaxOf('mplus-ex9.19part1'));
    expect(rl.panels[0].edges).toContainEqual(edge('f', 'y3', { random: 's3' }));
    expect(rl.panels[1].nodes).toContainEqual({ id: 'f', kind: 'random' });
    const ts = dsemPicture(syntaxOf('mplus-ex6.28'));
    expect(ts.panels.map((x) => x.title)).toEqual(['Model']);
    expect(ts.sentences[0]).toBe(
      'A single time series (N = 1): the rows are occasions in time order.',
    );
    expect(ts.panels[0].edges).toContainEqual(edge('f2&1', 'f1'));
    const cc = dsemPicture(syntaxOf('mplus-ex9.24'));
    expect(cc.panels.map((x) => x.title)).toEqual(['Within', 'Between level2a', 'Between level2b']);
    expect(cc.sentences[0]).toContain('Cross-classified');
  });
});

describe('path diagram layout', () => {
  it('puts each variable one column right of the furthest variable pointing at it, cycles cut', () => {
    const nodes = ['a', 'b', 'c', 'd'].map((id) => ({ id, kind: 'observed' as const }));
    const d = depths(nodes, [
      { from: 'a', to: 'b', kind: 'arrow' },
      { from: 'b', to: 'c', kind: 'arrow' },
      { from: 'a', to: 'c', kind: 'arrow' },
      { from: 'c', to: 'b', kind: 'arrow' },
      { from: 'a', to: 'd', kind: 'with' },
    ]);
    expect(d.get('a')).toBe(0);
    expect(d.get('d')).toBe(0);
    expect(d.get('c')).toBeGreaterThan(d.get('a')!);
    const { placed } = layoutPanel({
      title: 'x',
      nodes,
      edges: [{ from: 'a', to: 'b', kind: 'arrow' }],
    });
    const at = new Map(placed.map((n) => [n.id, n]));
    expect(at.get('b')!.x).toBeGreaterThan(at.get('a')!.x);
  });
});
