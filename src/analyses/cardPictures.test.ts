// The Model tab's diagrams of the cards with their own model (cardPictures.ts): the right nodes, shapes and arrows
// for each model, and null until the options define one.
import { describe, expect, it } from 'vitest';
import {
  cancorrPicture,
  dpmPicture,
  gmmPicture,
  irtPicture,
  lcaPicture,
  lcsPicture,
  maihdaPicture,
  MAX_DRAWN_WAVES,
  mnlfaPicture,
  mtmmPicture,
  regressionPicture,
  riclpmPicture,
  twinPicture,
  type CardPicture,
} from './cardPictures';
import { layoutPanel } from './pathPicture';

const nodes = (p: CardPicture) => p.panels.flatMap((x) => x.nodes);
const kindOf = (p: CardPicture, id: string) => nodes(p).find((n) => n.id === id)?.kind;
const arrows = (p: CardPicture) =>
  p.panels.flatMap((x) =>
    x.edges.filter((e) => e.kind === 'arrow').map((e) => `${e.from}->${e.to}`),
  );
/** Two-headed arrows, each with its ends in alphabetical order. */
const withs = (p: CardPicture) =>
  p.panels.flatMap((x) =>
    x.edges
      .filter((e) => e.kind === 'with')
      .map((e) => (e.from <= e.to ? e : { ...e, from: e.to, to: e.from })),
  );

describe('card diagrams', () => {
  it('twin: A, C and E of each twin as circles, A and C correlated across twins', () => {
    expect(twinPicture({ traits: [], model: 'ACE', covariates: [] })).toBeNull();
    const p = twinPicture({
      traits: [{ name: 'bmi', twin1: 'bmi1', twin2: 'bmi2' }],
      model: 'ACE',
      covariates: [],
    })!;
    for (const id of ['A1', 'A2', 'C1', 'C2', 'E1', 'E2']) expect(kindOf(p, id)).toBe('random');
    expect(kindOf(p, 'bmi1')).toBe('observed');
    expect(arrows(p)).toEqual(
      expect.arrayContaining(['A1->bmi1', 'C2->bmi2', 'E1->bmi1', 'E2->bmi2']),
    );
    const w = withs(p);
    expect(w.map((e) => `${e.from}~${e.to}=${e.value}`).sort()).toEqual([
      'A1~A2=MZ 1, DZ .5',
      'C1~C2=1',
    ]);
    // (E is not correlated between twins)
    expect(w.some((e) => e.from.startsWith('E'))).toBe(false);
    const ade = twinPicture({
      traits: [{ name: 'bmi', twin1: 'bmi1', twin2: 'bmi2' }],
      model: 'ADE',
      covariates: ['age'],
    })!;
    expect(kindOf(ade, 'D1')).toBe('random');
    expect(withs(ade).find((e) => e.from === 'D1')?.value).toBe('MZ 1, DZ .25');
    expect(ade.sentences.join(' ')).toMatch(/regressed on age/);
  });

  it('RI-CLPM: random intercepts with loadings 1, within-person autoregressive and cross-lagged paths', () => {
    expect(riclpmPicture({ x: ['x1'], y: ['y1'], equal: false })).toBeNull();
    const p = riclpmPicture({ x: ['x1', 'x2', 'x3'], y: ['y1', 'y2', 'y3'], equal: true })!;
    expect(kindOf(p, 'RIx')).toBe('factor');
    expect(kindOf(p, 'wx2')).toBe('factor');
    expect(arrows(p)).toEqual(
      expect.arrayContaining([
        'RIx->x1',
        'RIy->y3',
        'wx1->wx2',
        'wy1->wx2',
        'wx2->wy3',
        'wy2->wy3',
      ]),
    );
    expect(p.panels[0].edges.filter((e) => e.from === 'RIx').every((e) => e.value === '1')).toBe(
      true,
    );
    expect(p.sentences.join(' ')).toMatch(/held equal over waves/);
    const g = riclpmPicture({ x: ['x1', 'x2'], y: ['y1', 'y2'], equal: false, between: 'growth' })!;
    expect(kindOf(g, 'sx')).toBe('factor');
    expect(kindOf(g, 'RIx')).toBeUndefined();
    // (many waves: the first MAX_DRAWN_WAVES are drawn and the sentence says so)
    const long = riclpmPicture({
      x: Array.from({ length: 9 }, (_, t) => `x${t + 1}`),
      y: Array.from({ length: 9 }, (_, t) => `y${t + 1}`),
      equal: true,
    })!;
    expect(kindOf(long, `x${MAX_DRAWN_WAVES}`)).toBe('observed');
    expect(kindOf(long, `x${MAX_DRAWN_WAVES + 1}`)).toBeUndefined();
    expect(long.sentences.join(' ')).toMatch(/9 waves; the diagram shows the first 6/);
  });

  it('growth mixture: growth factors and a class variable pointing at them', () => {
    const p = gmmPicture({
      format: 'wide',
      measures: ['y0', 'y1', 'y2'],
      times: [],
      outcome: '',
      shape: 'linear',
      covariates: [],
      membership: ['sex'],
      to: 3,
    })!;
    expect(kindOf(p, 'c')).toBe('random');
    expect(arrows(p)).toEqual(expect.arrayContaining(['c->i', 'c->s', 'sex->c', 'i->y0', 's->y2']));
    expect(p.panels[0].edges.find((e) => e.from === 's' && e.to === 'y2')?.value).toBe('2');
    const long = gmmPicture({
      format: 'long',
      measures: [],
      times: [],
      outcome: 'score',
      shape: 'quadratic',
      covariates: [],
      to: 2,
    })!;
    expect(nodes(long).find((n) => n.id === 'occasion_1')?.label).toBe('score, occasion 1');
    expect(kindOf(long, 'q')).toBe('factor');
    expect(
      gmmPicture({
        format: 'wide',
        measures: ['y0'],
        times: [],
        outcome: '',
        shape: 'linear',
        covariates: [],
        to: 2,
      }),
    ).toBeNull();
  });

  it('latent change score: true scores, changes, the chosen change components and couplings', () => {
    const none = { constant: false, proportional: false, autoregressive: false };
    const p = lcsPicture({
      x: ['a1', 'a2', 'a3'],
      y: ['b1', 'b2', 'b3'],
      modelX: { constant: true, proportional: true, autoregressive: false },
      modelY: none,
      coupling: { deltaXY: false, deltaYX: true, xiXY: false, xiYX: false },
    })!;
    expect(arrows(p)).toEqual(
      expect.arrayContaining([
        'lx1->a1',
        'lx1->lx2',
        'dx2->lx2',
        'g2->dx2',
        'lx1->dx2',
        'lx2->dy3',
      ]),
    );
    // (no proportional change in y, no coupling from y to x)
    expect(arrows(p)).not.toContain('ly1->dy2');
    expect(arrows(p)).not.toContain('ly1->dx2');
    expect(p.sentences.join(' ')).toMatch(
      /Coupling: the change in y on the previous true score of x/,
    );
    expect(
      lcsPicture({
        x: ['a1'],
        y: [],
        modelX: none,
        modelY: none,
        coupling: { deltaXY: false, deltaYX: false, xiXY: false, xiYX: false },
      }),
    ).toBeNull();
  });

  it('dynamic panel model: the fixed effect on waves 2..T, lagged outcome and predictor', () => {
    expect(dpmPicture({ y: ['y1', 'y2'], x: [], constant: [] })).toBeNull();
    const p = dpmPicture({
      y: ['y1', 'y2', 'y3'],
      x: [{ waves: ['x1', 'x2', 'x3'], predetermined: true }],
      constant: ['female'],
    })!;
    expect(arrows(p)).toEqual(
      expect.arrayContaining([
        'alpha->y2',
        'alpha->y3',
        'y1->y2',
        'x1->y2',
        'x2->y3',
        'female->y3',
      ]),
    );
    expect(arrows(p)).not.toContain('alpha->y1');
    expect(withs(p).map((e) => `${e.from}~${e.to}`)).toEqual(
      expect.arrayContaining(['alpha~y1', 'alpha~x1', 'alpha~x2']),
    );
    expect(p.sentences.join(' ')).toMatch(/predetermined/);
  });

  it('MTMM: a trait factor per trait and a method factor per method but the reference', () => {
    const o = {
      traits: ['T1', 'T2'],
      methods: [
        { name: 'self', indicators: ['s1', 's2'] },
        { name: 'peer', indicators: ['p1', 'p2'] },
      ],
      reference: 'self',
    };
    const p = mtmmPicture(o)!;
    expect(arrows(p)).toEqual(
      expect.arrayContaining(['T_T1->s1', 'T_T1->p1', 'T_T2->s2', 'M_peer->p1', 'M_peer->p2']),
    );
    expect(kindOf(p, 'M_self')).toBeUndefined();
    expect(mtmmPicture({ ...o, methods: o.methods.slice(0, 1) })).toBeNull();
  });

  it('latent classes and traits', () => {
    const l = lcaPicture({ items: ['u1', 'u2', 'u3'], from: 1, to: 4 })!;
    expect(kindOf(l, 'c')).toBe('random');
    expect(arrows(l)).toEqual(['c->u1', 'c->u2', 'c->u3']);
    expect(l.sentences[0]).toMatch(/1 to 4 classes/);
    expect(lcaPicture({ items: ['u1'], from: 1, to: 2 })).toBeNull();
    const r = irtPicture({ items: ['i1', 'i2'], model: 'rasch' })!;
    expect(kindOf(r, 'theta')).toBe('factor');
    expect(r.sentences.join(' ')).toMatch(/one discrimination for every item/);
  });

  it('MNLFA: covariates into the factor (mean) and into the items (intercepts)', () => {
    const p = mnlfaPicture({
      items: ['u1', 'u2'],
      covariates: ['age', 'sex'],
      intercept: ['sex'],
      slope: [],
      mean: ['age'],
      sd: [],
    })!;
    expect(arrows(p)).toEqual(
      expect.arrayContaining(['eta->u1', 'age->eta', 'sex->u1', 'sex->u2']),
    );
    expect(p.sentences.join(' ')).toMatch(/uniform DIF/);
  });

  it('canonical correlation, regression, multilevel regression and MAIHDA', () => {
    const c = cancorrPicture({ set1: ['a', 'b'], set2: ['c'] })!;
    expect(arrows(c)).toEqual(['a->U1', 'b->U1', 'c->V1']);
    expect(withs(c).map((e) => `${e.from}~${e.to}`)).toEqual(['U1~V1']);
    expect(c.sentences.join(' ')).toMatch(/1 pair of variates/);

    const r = regressionPicture({
      outcome: 'y',
      predictors: ['x', 'z'],
      interactions: [['x', 'z']],
    })!;
    expect(arrows(r)).toEqual(['x->y', 'z->y', 'x_x_z->y']);
    expect(nodes(r).find((n) => n.id === 'x_x_z')?.label).toBe('x × z');
    expect(regressionPicture({ outcome: 'y', predictors: [] })).toBeNull();

    const m = regressionPicture({
      outcome: 'y',
      predictors: ['x'],
      cluster: 'school',
      slopes: ['x'],
    })!;
    expect(kindOf(m, 'u0')).toBe('random');
    expect(m.panels[0].edges.find((e) => e.from === 'x')?.random).toBe('slope of x');

    const mv = regressionPicture({ outcome: '', outcomes: ['y1', 'y2'], predictors: ['x'] })!;
    expect(withs(mv).map((e) => `${e.from}~${e.to}`)).toEqual(['y1~y2']);

    const h = maihdaPicture({ outcome: 'bmi', strata: ['sex', 'race'] })!;
    expect(kindOf(h, 'u_stratum')).toBe('random');
    expect(arrows(h)).toEqual(['sex->bmi', 'race->bmi', 'u_stratum->bmi']);
    expect(maihdaPicture({ outcome: 'bmi', strata: ['sex'] })).toBeNull();
  });

  it('places the panel models on their standard grid', () => {
    const at = (p: CardPicture, id: string) => nodes(p).find((n) => n.id === id)?.at;
    // RI-CLPM: waves as columns, the random intercepts left of the first wave
    const r = riclpmPicture({ x: ['x1', 'x2', 'x3'], y: ['y1', 'y2', 'y3'], equal: true })!;
    expect(nodes(r).every((n) => n.at)).toBe(true);
    expect(at(r, 'x3')).toEqual({ col: 2, row: 1 });
    expect(at(r, 'wy2')).toEqual({ col: 1, row: 3 });
    expect(at(r, 'RIx')!.col).toBeLessThan(0);
    // twin: twin 1's components above twin 2's, in mirror order
    const t = twinPicture({
      traits: [{ name: 'bmi', twin1: 'bmi1', twin2: 'bmi2' }],
      model: 'ACE',
      covariates: [],
    })!;
    expect(at(t, 'A1')!.row).toBeLessThan(at(t, 'E1')!.row);
    expect(at(t, 'A2')!.row).toBeGreaterThan(at(t, 'E2')!.row);
    // MTMM: each trait factor level with the middle of its own measures
    const m = mtmmPicture({
      traits: ['T1', 'T2'],
      methods: [
        { name: 'self', indicators: ['s1', 's2'] },
        { name: 'peer', indicators: ['p1', 'p2'] },
      ],
      reference: 'self',
    })!;
    expect(at(m, 'T_T2')!.row).toBe((at(m, 's2')!.row + at(m, 'p2')!.row) / 2);
  });

  it('lays a grid out from its smallest place, so negative columns stay inside the picture', () => {
    const { placed, width } = layoutPanel({
      title: 'grid',
      nodes: [
        { id: 'a', kind: 'factor', at: { col: -1, row: 0 } },
        { id: 'b', kind: 'observed', at: { col: 1, row: 2 } },
      ],
      edges: [{ from: 'a', to: 'b', kind: 'arrow' }],
    });
    const a = placed.find((n) => n.id === 'a')!;
    const b = placed.find((n) => n.id === 'b')!;
    expect(a.x - a.w / 2).toBeGreaterThan(0);
    expect(b.x + b.w / 2).toBeLessThan(width);
    expect(b.x).toBeGreaterThan(a.x);
    expect(b.y).toBeGreaterThan(a.y);
  });
});
