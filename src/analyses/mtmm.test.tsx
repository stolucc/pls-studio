// The multitrait-multimethod card: methods by position and their names, the inputs a run reads, what the card
// still needs, options surviving a project file, and the view. (Its results against Brown 2015 and Eid 2000:
// src/examples/cards/validity.webr.test.ts.)

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type ModelState } from '../model/project';
import type { MtmmModel, MtmmResult } from '../rengine/validity';
import { mtmmAnalysis as mt, mtmmBlocked, mtmmInput, positionMethods } from './mtmm';
import { ANALYSIS_TYPES } from './registry';
import type { AnalysisCtx } from './types';

const cols = ['PARI', 'PARC', 'PARO', 'SZTI', 'SZTC', 'SZTO', 'x1', 'x2'];
const data = {
  names: cols,
  cols: cols.map((_, k) => new Float64Array([1, 2, 3, 4].map((v) => ((v * (k + 1)) % 4) + 1))),
};
const factor = (name: string, indicators: string[]) => ({
  id: name,
  name,
  type: 'factor',
  mode: 'A',
  indicators,
  x: 0,
  y: 0,
  side: 'left',
});
const model = (...fs: ReturnType<typeof factor>[]) =>
  ({ constructs: fs, paths: [], moderations: [] }) as unknown as ModelState;
const ctxOf = (m: ModelState): AnalysisCtx =>
  ({
    data,
    info: null,
    settings: DEFAULT_SETTINGS,
    pls: null,
    projectName: 'p',
    model: m,
  }) as unknown as AnalysisCtx;
const two = ctxOf(
  model(factor('PAR', ['PARI', 'PARC', 'PARO']), factor('SZT', ['SZTI', 'SZTC', 'SZTO'])),
);
const o = mt.defaults(two);

describe('multitrait-multimethod card', () => {
  it('is in the Add menu under Measurement and parses its options', () => {
    expect(ANALYSIS_TYPES.find((t) => t.id === 'mtmm')?.group).toBe('Measurement');
    expect(mt.parseOptions(null)).toBeNull();
    expect(mt.parseOptions(o)).toEqual(o);
    expect(
      mt.parseOptions({
        traits: ['PAR', 4],
        methods: [{ name: 'I', indicators: ['PARI', 1] }, 'junk'],
        reference: 3,
        methodLoadings: 'equal',
        zeroResiduals: ['PARI', 7],
        fitAs: 'eqs',
      }),
    ).toEqual({
      traits: ['PAR'],
      methods: [{ name: 'I', indicators: ['PARI'] }],
      reference: '',
      methodLoadings: 'free',
      zeroResiduals: ['PARI'],
      fitAs: 'lisrel',
    });
    // (a project saved before the options: LISREL's fit, no residual held)
    expect(
      mt.parseOptions({ traits: [], methods: [], reference: '', methodLoadings: 'free' }),
    ).toEqual(o);
  });

  it('assigns methods by position, named by the indicators’ common suffix', () => {
    expect(
      positionMethods([
        { name: 'PAR', indicators: ['PARI', 'PARC', 'PARO'] },
        { name: 'SZT', indicators: ['SZTI', 'SZTC', 'SZTO'] },
      ]),
    ).toEqual([
      { name: 'I', indicators: ['PARI', 'SZTI'] },
      { name: 'C', indicators: ['PARC', 'SZTC'] },
      { name: 'O', indicators: ['PARO', 'SZTO'] },
    ]);
    // separators trimmed; no common suffix: numbered; a name taken by a trait: marked as the method
    expect(
      positionMethods([
        { name: 'B', indicators: ['beh_suntan', 'b1'] },
        { name: 'I', indicators: ['int_suntan', 'i2'] },
      ]).map((m) => m.name),
    ).toEqual(['suntan', 'Method 2']);
    expect(
      positionMethods([
        { name: 'A', indicators: ['xA', 'p'] },
        { name: 'C', indicators: ['yA', 'q'] },
      ]).map((m) => m.name),
    ).toEqual(['A (method)', 'Method 2']);
    // unequal numbers of indicators: the later positions hold fewer
    expect(
      positionMethods([
        { name: 'A', indicators: ['a1', 'a2', 'a3'] },
        { name: 'B', indicators: ['b1', 'b2'] },
      ])[2],
    ).toEqual({ name: 'Method 3', indicators: ['a3'] });
  });

  it('sends the chosen traits, the set methods restricted to them, and a reference that exists', () => {
    const byPos = mtmmInput(o, two);
    expect(byPos.traits.map((t) => t.name)).toEqual(['PAR', 'SZT']);
    expect(byPos.methods.map((m) => m.name)).toEqual(['I', 'C', 'O']);
    expect(byPos.reference).toBe('I');
    const set = mtmmInput(
      {
        ...o,
        methods: [
          { name: 'Self', indicators: ['PARI', 'SZTI', 'x1'] },
          { name: 'Other', indicators: ['PARC', 'SZTC', 'PARO', 'SZTO'] },
          { name: 'Gone', indicators: ['x2'] },
        ],
        reference: 'Other',
        methodLoadings: 'fixed',
      },
      two,
    );
    expect(set.methods).toEqual([
      { name: 'Self', indicators: ['PARI', 'SZTI'] },
      { name: 'Other', indicators: ['PARC', 'SZTC', 'PARO', 'SZTO'] },
    ]);
    expect(set.reference).toBe('Other');
    expect(set.methodLoadings).toBe('fixed');
    expect(mtmmInput({ ...o, reference: 'nope' }, two).reference).toBe('I');
    // residuals held at 0: only the chosen traits' indicators; the fit convention as set
    const held = mtmmInput({ ...o, zeroResiduals: ['PARC', 'x1'], fitAs: 'mplus' }, two);
    expect(held.zeroResiduals).toEqual(['PARC']);
    expect(held.fitAs).toBe('mplus');
  });

  it('says what it still needs: a model, two traits, a method for every indicator, two indicators a method', () => {
    expect(mtmmBlocked(o, ctxOf(model()))).toMatch(/Draw a measurement model/);
    expect(mtmmBlocked(o, two)).toBeNull();
    expect(mtmmBlocked({ ...o, traits: ['PAR'] }, two)).toMatch(/two traits/);
    expect(
      mtmmBlocked(
        { ...o, methods: [{ name: 'I', indicators: ['PARI', 'SZTI', 'PARC', 'SZTC'] }] },
        two,
      ),
    ).toMatch(/two methods/);
    expect(
      mtmmBlocked(
        {
          ...o,
          methods: [
            { name: 'I', indicators: ['PARI', 'SZTI'] },
            { name: 'C', indicators: ['PARC', 'SZTC'] },
          ],
        },
        two,
      ),
    ).toMatch(/Choose a method for PARO, SZTO/);
    expect(
      mtmmBlocked(
        {
          ...o,
          methods: [
            { name: 'I', indicators: ['PARI', 'SZTI', 'PARO'] },
            { name: 'C', indicators: ['PARC', 'SZTC'] },
            { name: 'O', indicators: ['SZTO'] },
          ],
        },
        two,
      ),
    ).toMatch(/“O” needs at least two/);
    expect(
      mtmmBlocked(
        {
          ...o,
          methods: [
            { name: 'PAR', indicators: ['PARI', 'SZTI', 'PARO'] },
            { name: 'C', indicators: ['PARC', 'SZTC', 'SZTO'] },
          ],
        },
        two,
      ),
    ).toMatch(/distinct names/);
  });

  it('lists every indicator with its method, the method names and the reference', () => {
    const html = renderToStaticMarkup(
      <mt.Options options={o} set={() => {}} ctx={two} disabled={false} />,
    );
    for (const item of ['PARI', 'PARC', 'PARO', 'SZTI', 'SZTC', 'SZTO'])
      expect(html).toContain(`aria-label="Method of ${item}"`);
    expect(html).toContain('aria-label="Name of method 1" value="I"');
    expect(html).toContain('By position');
    expect(html).toContain('aria-label="Residual variance of PARI held at 0"');
    expect(html).toContain('Fit as');
    const held = renderToStaticMarkup(
      <mt.Options
        options={{ ...o, zeroResiduals: ['SZTC'] }}
        set={() => {}}
        ctx={two}
        disabled={false}
      />,
    );
    expect(held).toMatch(/aria-label="Residual variance of SZTC held at 0" checked=""/);
    expect(html).not.toContain('Back to positions');
    const set = renderToStaticMarkup(
      <mt.Options
        options={{ ...o, methods: mtmmInput(o, two).methods }}
        set={() => {}}
        ctx={two}
        disabled={false}
      />,
    );
    expect(set).toContain('Back to positions');
  });

  it('shows the fits of all five models and the estimates of the proper ones only', () => {
    const base = { identified: true, converged: true, proper: true };
    const ind = (item: string, trait: string, method: string, lm: number | null) => ({
      item,
      trait,
      method,
      trait_loading: 0.8,
      method_loading: lm,
      trait_share: 0.64,
      method_share: lm === null ? 0 : lm * lm,
      error_share: 0.2,
    });
    const models: MtmmModel[] = [
      { ...base, id: 'CT', model: 'Correlated traits', chisq: 455.32, df: 24, p: 0, caic: 606.83 },
      {
        ...base,
        id: 'CTCU',
        model: 'Correlated uniqueness',
        chisq: 14.37,
        df: 15,
        rmsea: 0,
        rmsea_lo: 0,
        rmsea_hi: 0.04,
        traits: [{ a: 'PAR', b: 'SZT', r: 0.381 }],
        indicators: [ind('PARI', 'PAR', 'I', null)],
        uniqueness: [{ a: 'PARI', b: 'SZTI', r: 0.094 }],
      },
      {
        ...base,
        id: 'CTCM',
        model: 'Correlated traits, correlated methods',
        proper: false,
        chisq: 9,
      },
      {
        ...base,
        id: 'CTUM',
        model: 'Correlated traits, uncorrelated methods',
        identified: false,
        converged: false,
        proper: false,
      },
      {
        ...base,
        id: 'CTCM1',
        model: 'CT-C(M-1)',
        traits: [{ a: 'PAR', b: 'SZT', r: 0.9 }],
        methods: [{ a: 'C', b: 'O', r: 0.33 }],
        indicators: [ind('PARI', 'PAR', 'I', null), ind('PARC', 'PAR', 'C', 0.6)],
      },
    ];
    const r: MtmmResult = {
      n: 500,
      reference: 'I',
      fixed: true,
      models,
      comparisons: [
        { kind: 'convergent', chisq: 258.471, df: 22, cfi: 0.171, p: 1e-40 },
        { kind: 'traits', chisq: 139, df: 6, cfi: 0.096, p: 1e-27 },
        { kind: 'methods' },
      ],
      zeroResiduals: ['PARI'],
      fitAs: 'mplus',
      warnings: [],
      engine: { package: 'lavaan', version: '0.7-3' },
    };
    const html = renderToStaticMarkup(<mt.View result={r} options={o} current />);
    expect(html).toContain('Multitrait-multimethod models, n = 500');
    expect(html).toContain('improper');
    expect(html).toContain('not identified');
    expect(html).toContain('0.000–0.040');
    expect(html).toContain(
      'No estimates for Correlated traits, correlated methods; Correlated traits, uncorrelated methods',
    );
    expect(html).toContain('CT-C(M−1): variance components');
    expect(html).toContain('Method loadings fixed at 1');
    expect(html).toContain('Correlated uniqueness: residual covariances, completely standardised');
    expect(html).toContain('not the correlation of the two residuals');
    // CT-C(M−1): the reference item has no method specificity or Con(T); the other's Con(T) is .64 / (.64 + .36)
    expect(html).toContain('0.640');
    expect(html).not.toContain('Correlated traits, correlated methods: trait correlations');
    // Widaman's comparisons, the residual held at 0 and the fit convention
    expect(html).toContain('Widaman’s (1985) model comparisons');
    expect(html).toContain('Convergent validity: no traits');
    expect(html).toContain('258.471');
    expect(html).toContain('Residual variance held at 0 in every model: PARI.');
    expect(html).toContain('fit as Mplus reports it');
  });
});
