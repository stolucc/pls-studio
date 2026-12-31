// The DSEM card's guided form: the model it writes as Mplus syntax, read back from syntax (every Mplus DSEM example
// the form can show round-trips to the same model), and what it leaves to syntax.

import { existsSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MPLUS_EXAMPLES } from '../examples/mplus';
import { dsemAnalysis, type DsemOptions } from './dsem';
import {
  dsemToSyntax,
  emptyDsem,
  NotGuidedDsem,
  readGuidedDsem,
  syntaxToGuidedDsem,
  type GuidedDsem,
} from './dsemGuided';
import { dsemPicture } from './dsemPicture';
import { parseDsem } from './dsemSyntax';
import type { AnalysisCtx } from './types';

/** The same model whatever order its effects were listed in (the written syntax groups fixed and random effects). */
function sameModel(g: GuidedDsem) {
  const key = (e: GuidedDsem['effects'][number]) => [e.outcome, e.predictor, e.lag].join('|');
  return { ...g, effects: [...g.effects].sort((a, b) => (key(a) < key(b) ? -1 : 1)) };
}
const CACHE = new URL('../../.cache/mplus/', import.meta.url);
function readCsv(path: URL) {
  const lines = readFileSync(path, 'utf8').trim().split('\n');
  const names = lines[0].split(',').map((s) => s.trim());
  const cols = names.map(() => [] as number[]);
  for (const line of lines.slice(1))
    line.split(',').forEach((v, j) => cols[j].push(v.trim() === '' ? NaN : Number(v)));
  return { names, cols: cols.map((c) => Float64Array.from(c)) };
}
/** A model as its picture (variables, arrows, random slopes; covariances either way round) and its free parameters. */
function modelOf(syntax: string, data: ReturnType<typeof readCsv>) {
  const pic = dsemPicture(syntax).panels.map((p) => [
    p.title,
    p.nodes.map((n) => `${n.id}:${n.kind}`).sort(),
    p.edges
      .map((e) =>
        [
          ...(e.kind === 'with' ? [e.from, e.to].sort() : [e.from, e.to]),
          e.kind,
          e.random ?? '',
        ].join(','),
      )
      .sort(),
  ]);
  const spec = parseDsem(syntax, data).spec;
  return { pic, params: spec.params.length, random: spec.re.map((r) => r.comps.length) };
}

describe('guided DSEM: the Mplus examples', () => {
  const shown = ['9.28', '9.30', '9.30b', '9.31', '9.32', '9.37'];
  for (const ex of MPLUS_EXAMPLES.filter((e) => e.panel?.kind === 'dsem')) {
    const id = ex.id.replace('mplus-ex', '');
    const file = new URL(`ex${id}.csv`, CACHE);
    it.skipIf(!existsSync(file))(`${ex.id}`, () => {
      const data = readCsv(file);
      const syntax = (ex.panel as { syntax: string }).syntax;
      let g: GuidedDsem;
      try {
        g = syntaxToGuidedDsem(syntax, data.names);
      } catch (e) {
        expect(e, ex.id).toBeInstanceOf(NotGuidedDsem);
        expect(shown, `${ex.id} should open in the form`).not.toContain(id);
        return;
      }
      // the form writes the same model
      const back = dsemToSyntax(g);
      expect(modelOf(back, data)).toEqual(modelOf(syntax, data));
      expect(sameModel(syntaxToGuidedDsem(back, data.names))).toEqual(sameModel(g));
      expect(readGuidedDsem(JSON.parse(JSON.stringify(g)))).toEqual(g);
    });
  }
});

describe('guided DSEM: written syntax', () => {
  const g: GuidedDsem = {
    cluster: 'id',
    time: { column: 'day', step: 1 },
    outcomes: [
      { column: 'pa', logv: 'logvpa' },
      { column: 'na', binary: true },
    ],
    effects: [
      { outcome: 'pa', predictor: 'pa', lag: 1, random: 'apa' },
      { outcome: 'pa', predictor: 'na', lag: 1 },
      { outcome: 'pa', predictor: 'stress', lag: 0, random: 'sstress' },
      { outcome: 'na', predictor: 'na', lag: 2 },
    ],
    centred: ['stress'],
    predicts: [
      { target: 'pa', predictors: ['age'] },
      { target: 'apa', predictors: ['age'] },
      { target: 'logvpa', predictors: ['neuro'] },
    ],
    covary: true,
    distal: [{ column: 'dep', predictors: ['pa', 'apa'] }],
  };
  const names = ['id', 'day', 'pa', 'na', 'stress', 'age', 'neuro', 'dep'];

  it('a two-level DSEM: lags, a random slope and a random variance, between-person predictors and outcomes', () => {
    expect(dsemToSyntax(g).split('\n')).toEqual([
      'CLUSTER = id;',
      'WITHIN = stress;',
      'BETWEEN = age neuro dep;',
      'CATEGORICAL = na;',
      'LAGGED = pa(1) na(2);',
      'TINTERVAL = day (1);',
      'DEFINE:',
      'CENTER stress (GROUPMEAN);',
      'ANALYSIS:',
      'TYPE = TWOLEVEL RANDOM;',
      'MODEL:',
      '%WITHIN%',
      'pa ON na&1;',
      'apa | pa ON pa&1;',
      'sstress | pa ON stress;',
      'na ON na&2;',
      'logvpa | pa;',
      '%BETWEEN%',
      'pa apa ON age;',
      'logvpa ON neuro;',
      'pa na apa sstress logvpa WITH pa na apa sstress logvpa;',
      'dep ON pa apa;',
    ]);
    expect(sameModel(syntaxToGuidedDsem(dsemToSyntax(g), names))).toEqual(sameModel(g));
  });

  it('one time series (N = 1): no persons, no random effects', () => {
    const one: GuidedDsem = {
      ...emptyDsem(),
      outcomes: [{ column: 'pa' }],
      effects: [
        { outcome: 'pa', predictor: 'pa', lag: 1 },
        { outcome: 'pa', predictor: 'stress', lag: 0 },
      ],
    };
    expect(dsemToSyntax(one)).toBe('LAGGED = pa(1);\nMODEL:\npa ON pa&1 stress;');
    expect(syntaxToGuidedDsem(dsemToSyntax(one), names)).toEqual(one);
    // (random slopes chosen while there were persons are not written without them)
    expect(dsemToSyntax({ ...one, effects: [{ ...one.effects[0], random: 'a' }] })).toBe(
      'LAGGED = pa(1);\nMODEL:\npa ON pa&1;',
    );
  });

  it('says what the form cannot show', () => {
    const not = (s: string) => () => syntaxToGuidedDsem(s, ['y', 'x', 'w', 'id', 't', 'u']);
    expect(not('CLUSTER = id t; TYPE = CROSSCLASSIFIED; MODEL: %WITHIN% y ON x;')).toThrow(
      /two cluster/,
    );
    expect(not('CLUSTER = id; TYPE = TWOLEVEL; MODEL: %WITHIN% f BY y x;')).toThrow(NotGuidedDsem);
    expect(not('CLUSTER = id; DEFINE: z = x*2; TYPE = TWOLEVEL; MODEL: %WITHIN% y ON x;')).toThrow(
      /DEFINE/,
    );
    expect(not('CLUSTER = id; TYPE = TWOLEVEL; MODEL: %WITHIN% y ON x (b);')).toThrow(/labels/);
    expect(
      not(
        'CLUSTER = id; WITHIN = x; TYPE = TWOLEVEL RANDOM; MODEL: %WITHIN% s | y ON x; t2 | u ON x; %BETWEEN% y WITH s;',
      ),
    ).toThrow(/all or none/);
    // (a within covariate must be declared WITHIN: otherwise Mplus splits it into two levels)
    expect(not('CLUSTER = id; TYPE = TWOLEVEL; MODEL: %WITHIN% y ON x;')).toThrow(/WITHIN/);
  });
});

describe('the DSEM card with the guided form', () => {
  const ex = (id: string) => MPLUS_EXAMPLES.find((e) => e.id === id)!.panel as DsemOptions;
  const file = new URL('ex9.30.csv', CACHE);
  it.skipIf(!existsSync(file))(
    'opens a model the form can show in the form, and others as syntax with the reason',
    () => {
      const data = readCsv(file);
      const ctx = {
        data,
        info: null,
        settings: { seed: 1, confidence: 0.95 },
        pls: null,
        projectName: 'p',
      } as unknown as AnalysisCtx;
      const o = dsemAnalysis.parseOptions(ex('mplus-ex9.30'))!;
      const h = renderToStaticMarkup(
        <dsemAnalysis.Options options={o} set={() => {}} ctx={ctx} disabled={false} />,
      );
      expect(h).toMatch(/aria-selected="true"[^>]*>Guided/);
      expect(h).toContain('Between persons');
      expect(h).toContain('s: the person’s slope of y on y at t−1');
      const fac = dsemAnalysis.parseOptions(ex('mplus-ex9.34'))!;
      const h2 = renderToStaticMarkup(
        <dsemAnalysis.Options options={fac} set={() => {}} ctx={ctx} disabled={false} />,
      );
      expect(h2).toMatch(/aria-selected="true"[^>]*>Mplus syntax/);
      expect(h2).toContain('the guided form cannot show');
      // options from files
      const back = dsemAnalysis.parseOptions(
        JSON.parse(
          JSON.stringify({
            ...o,
            mode: 'guided',
            guided: syntaxToGuidedDsem(o.syntax, data.names),
          }),
        ),
      )!;
      expect(back.mode).toBe('guided');
      expect(back.guided?.outcomes).toEqual([{ column: 'y', logv: 'logv' }]);
      expect(
        dsemAnalysis.blocked({ ...o, mode: 'guided', guided: emptyDsem(), syntax: 'MODEL:' }, ctx),
      ).toBe('Choose the outcomes measured at each occasion.');
    },
  );
});
