// The integration card's guided form and its Model-tab picture: the Mplus examples the form can show read into it
// and write back the same model; the written syntax; what stays syntax, with the reason; the diagram and words.

import { existsSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MPLUS_EXAMPLES } from '../examples/mplus';
import { DEFAULT_SETTINGS } from '../model/project';
import { quadAnalysis, quadGuidedView } from './quadml';
import { buildQuad } from './quadmlSyntax';
import {
  emptyQuad,
  NotGuidedQuad,
  quadToSyntax,
  readGuidedQuad,
  syntaxToGuidedQuad,
  type GuidedQuad,
} from './quadGuided';
import { quadPicture, xwithProducts } from './quadPicture';
import type { AnalysisCtx } from './types';

const CACHE = new URL('../../.cache/mplus/', import.meta.url);
function readCsv(path: URL) {
  const lines = readFileSync(path, 'utf8').trim().split('\n');
  const names = lines[0].split(',').map((s) => s.trim());
  const cols = names.map(() => [] as number[]);
  for (const line of lines.slice(1))
    line.split(',').forEach((v, j) => cols[j].push(v.trim() === '' ? NaN : Number(v)));
  return { names, cols: cols.map((c) => Float64Array.from(c)) };
}
/** What a model specifies: its reported parameters, free parameters, outcome types, integration, SEs. */
function modelOf(syntax: string, data: ReturnType<typeof readCsv>) {
  const p = buildQuad(syntax, data);
  return {
    rows: p.spec.report.map((r) => `${r.lhs} ${r.op} ${r.rhs}${r.fixed ? ' @' : ''}`).sort(),
    free: p.spec.theta.length,
    outcomes: p.spec.outcomes.map((o) => `${o.name}:${o.type}:${o.side ?? ''}`).sort(),
    integration: p.spec.integration,
    se: p.spec.se,
  };
}
const ctxOf = (data: ReturnType<typeof readCsv>) =>
  ({
    data,
    info: null,
    settings: DEFAULT_SETTINGS,
    pls: null,
    projectName: 'p',
  }) as unknown as AnalysisCtx;
const example = (id: string) => MPLUS_EXAMPLES.find((e) => e.id === id)!;
const fileOf = (id: string) => new URL(`ex${id.replace('mplus-ex', '')}.csv`, CACHE);

describe('guided integration model: the Mplus examples', () => {
  const shown = ['mplus-ex3.17', 'mplus-ex5.4', 'mplus-ex5.7', 'mplus-ex6.2', 'mplus-ex6.3'];
  for (const id of shown)
    it.skipIf(!existsSync(fileOf(id)))(
      `${id} opens in the form and writes the same model back`,
      () => {
        const data = readCsv(fileOf(id));
        const syntax = (example(id).panel as { syntax: string }).syntax;
        const g = syntaxToGuidedQuad(syntax, data.names);
        const back = quadToSyntax(g, data.names);
        expect(modelOf(back, data)).toEqual(modelOf(syntax, data));
        expect(syntaxToGuidedQuad(back, data.names)).toEqual(g);
        expect(readGuidedQuad(JSON.parse(JSON.stringify(g)))).toEqual(g);
        expect(quadGuidedView({ syntax }, data).g).toEqual(g);
      },
    );
  it('6.3: the censored-inflated growth model as the form holds it', () => {
    const names = ['y11', 'y12', 'y13', 'y14'];
    const g = syntaxToGuidedQuad(
      (example('mplus-ex6.3').panel as { syntax: string }).syntax,
      names,
    );
    expect(g.scales).toEqual(Object.fromEntries(names.map((n) => [n, 'censored-below-inflated'])));
    expect(g.growth).toEqual([
      { names: ['i', 's'], indicators: names, times: [0, 1, 2, 3], zeroVariance: [] },
      {
        names: ['ii', 'si'],
        indicators: names,
        times: [0, 1, 2, 3],
        zeroVariance: ['si'],
        inflation: true,
      },
    ]);
    expect(g.integration).toEqual({ type: 'rect', points: 7, adaptive: true });
  });
  it('what stays syntax, with the reason', () => {
    const names = ['t', 'u1', 'u2', 'u3', 'u4', 'x', 'd1', 'y0', 'y1'];
    const why = (s: string) => {
      try {
        syntaxToGuidedQuad(s, names);
        return 'shown';
      } catch (e) {
        expect(e).toBeInstanceOf(NotGuidedQuad);
        return (e as Error).message;
      }
    };
    expect(why((example('mplus-ex6.22').panel as { syntax: string }).syntax)).toMatch(/SURVIVAL/);
    expect(why('MODEL: f BY u1-u4; d1 ON y0 (1);')).toMatch(/labels/);
    expect(why('MODEL: f BY u1 u2*0.5 u3;')).toMatch(/fixed or starting/);
    expect(why('MODEL: s | d1 ON x;')).toMatch(/random slope/);
    expect(why('MODEL: f BY u1-u4; [u1$1];')).toMatch(/thresholds/);
    expect(why('MODEL: f BY u1-u4*;')).toMatch(/without fixing its variance/);
    expect(why('CATEGORICAL = u1-u4 (3pl); MODEL: f BY u1-u4;')).toMatch(/3PL/);
  });
});

describe('guided integration model: written syntax', () => {
  const names = ['u1', 'u2', 'u3', 'u4', 'c1', 'c2', 'y1', 'y2', 'y3', 'x'];
  const g: GuidedQuad = {
    ...emptyQuad(),
    scales: {
      u1: 'categorical',
      u2: 'categorical',
      u3: 'categorical',
      u4: 'categorical',
      c1: 'count-nb',
      c2: 'count',
      y1: 'censored-below',
      y2: 'censored-below',
      y3: 'censored-above-inflated',
    },
    factors: [
      { name: 'f', indicators: ['u1', 'u2', 'u3', 'u4'], unitVariance: true },
      { name: 'g', indicators: ['c1', 'c2', 'y1', 'y2', 'y3'] },
    ],
    products: [{ name: 'fxg', a: 'f', b: 'g' }],
    regressions: [
      { outcome: 'g', predictors: ['f', 'x'] },
      { outcome: 'y3', predictors: ['fxg'] },
    ],
    zeroCovariances: [],
    link: 'probit',
    estimator: 'ML',
    integration: { type: 'gh', points: 10, adaptive: false },
  };
  it('every option of the form, in the card’s syntax', () => {
    expect(quadToSyntax(g, names).split('\n')).toEqual([
      'CATEGORICAL = u1-u4;',
      'COUNT = c1 (nb) c2;',
      'CENSORED = y1 y2 (b) y3 (ai);',
      'ANALYSIS: TYPE = RANDOM;',
      'ALGORITHM = INTEGRATION;',
      'ESTIMATOR = ML;',
      'LINK = PROBIT;',
      'INTEGRATION = GAUSSHERMITE (10);',
      'ADAPTIVE = OFF;',
      'MODEL:',
      'f BY u1-u4*;',
      'f@1;',
      'g BY c1-y3;',
      'fxg | f XWITH g;',
      'g ON f x;',
      'y3 ON fxg;',
    ]);
    expect(syntaxToGuidedQuad(quadToSyntax(g, names), names)).toEqual(g);
  });
  it('a growth model with a variance and a covariance fixed at 0; Monte Carlo integration', () => {
    const gr: GuidedQuad = {
      ...emptyQuad(),
      scales: { u1: 'count-zi', u2: 'count-zi', u3: 'count-zi' },
      growth: [
        { names: ['i', 's'], indicators: ['u1', 'u2', 'u3'], times: [0, 1, 2.5], zeroVariance: [] },
        {
          names: ['ii', 'si'],
          indicators: ['u1', 'u2', 'u3'],
          times: [0, 1, 2.5],
          zeroVariance: ['si'],
          inflation: true,
        },
      ],
      zeroCovariances: [['i', 'ii']],
      integration: { type: 'mc', points: 2000, adaptive: true },
    };
    expect(quadToSyntax(gr, names).split('\n')).toEqual([
      'COUNT = u1-u3 (i);',
      'ANALYSIS: INTEGRATION = MONTECARLO (2000);',
      'MODEL:',
      'i s | u1@0 u2@1 u3@2.5;',
      'ii si | u1#1@0 u2#1@1 u3#1@2.5;',
      'si@0;',
      'i WITH ii@0;',
    ]);
    expect(syntaxToGuidedQuad(quadToSyntax(gr, names), names)).toEqual(gr);
  });
});

describe('the integration card: modes and the Model tab', () => {
  const id = 'mplus-ex5.7';
  it.skipIf(!existsSync(fileOf(id)))(
    'opens in the form; the Model tab draws the model and describes it',
    () => {
      const data = readCsv(fileOf(id));
      const ctx = ctxOf(data);
      const o = quadAnalysis.parseOptions(example(id).panel)!;
      const h = renderToStaticMarkup(
        <quadAnalysis.Options options={o} set={() => {}} ctx={ctx} disabled={false} />,
      );
      expect(h).toMatch(/aria-selected="true"[^>]*>Guided/);
      expect(h).toContain('Latent interactions (XWITH)');
      const View = quadAnalysis.ModelView!;
      const m = renderToStaticMarkup(<View options={o} ctx={ctx} />);
      expect(m).toContain('aria-label="Model level diagram"');
      expect(m).toContain('fxf = f × f: the square of f (XWITH)');
      expect(m).toContain('y1, y2, y3, y4 and y5 are regressed on fxf.');
      // saved options keep the form
      const g = syntaxToGuidedQuad(o.syntax, data.names);
      const back = quadAnalysis.parseOptions(
        JSON.parse(JSON.stringify({ ...o, mode: 'guided', guided: g })),
      )!;
      expect(back.guided).toEqual(g);
    },
  );
  it('a model the form cannot show opens as syntax with the reason', () => {
    const names = ['t', 'u1', 'u2', 'u3', 'u4', 'x'];
    const data = {
      names,
      cols: names.map(() => Float64Array.from({ length: 30 }, (_, i) => i % 2)),
    };
    const o = { syntax: 'CATEGORICAL = u1-u4;\nMODEL:\nf BY u1-u4;\n[u1$1*0.5];' };
    const h = renderToStaticMarkup(
      <quadAnalysis.Options options={o} set={() => {}} ctx={ctxOf(data)} disabled={false} />,
    );
    expect(h).toMatch(/aria-selected="true"[^>]*>Mplus syntax/);
    expect(h).toContain('the guided form cannot show');
  });
});

describe('the integration picture', () => {
  it('reads XWITH products', () => {
    expect([...xwithProducts('MODEL: f BY y1-y5;\nfxf | f XWITH f; ! c\nfg | f XWITH g;')]).toEqual(
      [
        ['fxf', ['f', 'f']],
        ['fg', ['f', 'g']],
      ],
    );
  });
  const id = 'mplus-ex6.3';
  it.skipIf(!existsSync(fileOf(id)))(
    '6.3: growth factors with time scores on the arrows, the outcomes’ type, the rule',
    () => {
      const data = readCsv(fileOf(id));
      const syntax = (example(id).panel as { syntax: string }).syntax;
      const pic = quadPicture(buildQuad(syntax, data), syntax);
      const [panel] = pic.panels;
      expect(panel.nodes.find((n) => n.id === 'i')?.kind).toBe('factor');
      expect(panel.nodes.find((n) => n.id === 'y12')?.marks).toEqual(['censored below, inflated']);
      expect(panel.nodes.find((n) => n.id === 'y12#1')?.marks).toEqual(['inflation']);
      expect(panel.edges.find((e) => e.from === 's' && e.to === 'y13')?.value).toBe('2');
      // (si's variance is 0: no covariances of si)
      expect(panel.edges.some((e) => e.kind === 'with' && (e.from === 'si' || e.to === 'si'))).toBe(
        false,
      );
      expect(pic.sentences).toContain(
        'i and s: growth factors of y11, y12, y13 and y14, at times 0, 1, 2, 3 (i the intercept, s the slope).',
      );
      expect(pic.sentences).toContain('Fixed at 0: the variance of si.');
      expect(pic.sentences.at(-1)).toMatch(
        /^The likelihood integrates over \d latent dimensions? \(i, s, ii and si\): rectangular \(Mplus STANDARD\) integration with 7 points per dimension, adaptive/,
      );
    },
  );
});
