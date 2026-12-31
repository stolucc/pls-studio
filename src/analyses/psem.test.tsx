// The Piecewise SEM card without R: the canvas as equations (rengine/psem.ts psemStructure), options from files,
// why it cannot run, staleness, and what the view shows.

import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type ModelState } from '../model/project';
import { renderToStaticMarkup } from 'react-dom/server';
import { psemClaimPairs, psemStructure, type PsemResult } from '../rengine/psem';
import { psemAnalysis as psem } from './psem';
import type { AnalysisCtx } from './types';

const variable = (id: string, indicators = [id]) => ({
  id,
  name: id,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const path = (from: string, to: string) => ({ id: `${from}-${to}`, from, to });
const model = (over: Partial<ModelState> = {}): ModelState => ({
  constructs: ['age', 'firesev', 'cover', 'rich', 'hetero'].map((v) => variable(v)),
  paths: [
    path('age', 'firesev'),
    path('firesev', 'cover'),
    path('cover', 'rich'),
    path('firesev', 'rich'),
  ],
  moderations: [],
  ...over,
});
const col = (...v: number[]) => Float64Array.from(v);
const names = ['age', 'firesev', 'cover', 'rich', 'hetero', 'site', 'sp'];
const data = { names, cols: names.map((_, k) => col(k, k + 1, k + 3)) };
const ctx = (m: ModelState = model()): AnalysisCtx => ({
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
  model: m,
});

describe('the canvas as a piecewise SEM', () => {
  it('turns paths into one equation per endogenous variable, keeps unconnected variables and correlated errors', () => {
    const m = model({
      correlations: [
        { id: 'c1', kind: 'construct', a: 'cover', b: 'rich' },
        { id: 'c2', kind: 'construct', a: 'rich', b: 'cover' },
        { id: 'c3', kind: 'construct', a: 'age', b: 'hetero' },
        { id: 'c4', kind: 'construct', a: 'firesev', b: 'cover', zero: true },
      ],
    });
    expect(psemStructure(m)).toEqual({
      equations: [
        { y: 'firesev', x: ['age'] },
        { y: 'cover', x: ['firesev'] },
        { y: 'rich', x: ['cover', 'firesev'] },
      ],
      isolated: ['hetero'],
      correlations: [['cover', 'rich']],
    });
  });

  it('refuses what is not an observed-variable DAG', () => {
    expect(psemStructure(undefined)).toContain('Draw a path model');
    expect(
      psemStructure(model({ constructs: [variable('age'), variable('f', ['a', 'b'])] })),
    ).toContain('“f” is not a single observed variable');
    expect(psemStructure(model({ paths: [] }))).toContain('Draw paths');
    expect(
      psemStructure(
        model({ paths: [path('age', 'firesev'), path('firesev', 'cover'), path('cover', 'age')] }),
      ),
    ).toContain('acyclic');
    expect(
      psemStructure(
        model({ moderations: [{ id: 'm', from: 'age', moderator: 'cover', to: 'rich' } as never] }),
      ),
    ).toContain('interactions');
  });
});

describe('the Piecewise SEM card', () => {
  it('validates saved options strictly', () => {
    expect(
      psem.parseOptions({
        families: { rich: 'poisson', cover: 'gamma', age: 'gaussian' },
        standardize: 'x',
        group: 7,
      }),
    ).toEqual({ families: { rich: 'poisson' }, mixed: 'lme4', standardize: 'latent.linear' });
    expect(psem.parseOptions({ families: [], standardize: 'Menard.OE', group: 'site' })).toEqual({
      families: {},
      mixed: 'lme4',
      standardize: 'Menard.OE',
      group: 'site',
    });
    expect(psem.parseOptions({ families: {}, mixed: 'nlme', group: 'site' })!.mixed).toBe('nlme');
    expect(psem.parseOptions({ families: {}, mixed: 'nls', group: 'site' })!.mixed).toBe('lme4');
    expect(psem.parseOptions(null)).toBeNull();
  });

  it('says why it cannot run', () => {
    const o = psem.defaults(ctx());
    expect(psem.blocked(o, ctx())).toBeNull();
    expect(psem.blocked({ ...o, group: 'age' }, ctx())).toBe(
      'The grouping column cannot be a variable of the model.',
    );
    expect(psem.blocked({ ...o, group: 'nope' }, ctx())).toBe('Not in the data: nope.');
    expect(psem.blocked({ ...o, group: 'site', mixed: 'nlme' }, ctx())).toBeNull();
    // (nlme with a count outcome: lme for the normal ones, glmer for the count, as Shipley 2009)
    expect(
      psem.blocked({ ...o, group: 'site', mixed: 'nlme', families: { rich: 'poisson' } }, ctx()),
    ).toBeNull();
    expect(psem.blocked({ ...o, group: 'site', group2: 'site' }, ctx())).toBe(
      'The nested grouping column must be another column that is not a variable of the model.',
    );
    expect(psem.blocked({ ...o, group: 'site', group2: 'age' }, ctx())).toBe(
      'The nested grouping column must be another column that is not a variable of the model.',
    );
    // (without a grouping column the package is not used)
    expect(psem.blocked({ ...o, mixed: 'nlme', families: { rich: 'poisson' } }, ctx())).toBeNull();
    expect(psem.blocked(o, ctx(model({ paths: [] })))).toContain('Draw paths');
  });

  it('is stale when the diagram, a family, the group or the standardisation changes, not for an unused family', () => {
    const o = psem.defaults(ctx());
    const fp = psem.fingerprint(o, ctx());
    expect(psem.fingerprint({ ...o, families: { rich: 'poisson' } }, ctx())).not.toBe(fp);
    expect(psem.fingerprint({ ...o, families: { age: 'poisson' } }, ctx())).toBe(fp);
    expect(psem.fingerprint({ ...o, group: 'site' }, ctx())).not.toBe(fp);
    expect(psem.fingerprint({ ...o, group: 'site', mixed: 'nlme' }, ctx())).not.toBe(
      psem.fingerprint({ ...o, group: 'site' }, ctx()),
    );
    expect(psem.fingerprint({ ...o, mixed: 'nlme' }, ctx())).toBe(fp);
    expect(psem.fingerprint({ ...o, standardize: 'Menard.OE' }, ctx())).not.toBe(fp);
    expect(psem.fingerprint(o, ctx(model({ paths: model().paths.slice(0, 3) })))).not.toBe(fp);
    expect(psem.summary({ ...o, families: { rich: 'poisson' }, group: 'site' })).toBe(
      'normal and poisson · random intercept for site',
    );
    expect(psem.summary({ ...o, group: 'site', mixed: 'nlme' })).toBe(
      'normal outcomes · random intercept for site (nlme)',
    );
  });

  it('takes a species column and a Newick tree for a phylogenetic correlation', () => {
    const tree = '((age:1,firesev:1):1,cover:2);';
    expect(psem.parseOptions({ families: {}, species: 'site', tree })).toMatchObject({
      species: 'site',
      tree,
    });
    // (a blank or non-text tree is dropped; a tree longer than 1 MB is cut)
    expect(psem.parseOptions({ families: {}, species: 'site', tree: '  ' })!.tree).toBeUndefined();
    expect(psem.parseOptions({ families: {}, tree: 5 })!.tree).toBeUndefined();
    expect(psem.parseOptions({ families: {}, tree: 'x'.repeat(1_000_010) })!.tree).toHaveLength(
      1_000_000,
    );
    const o = { ...psem.defaults(ctx()), species: 'site', tree };
    expect(psem.blocked(o, ctx())).toBeNull();
    expect(psem.blocked({ ...o, tree: '' }, ctx())).toBe(
      'Paste the phylogenetic tree (Newick) or load its file.',
    );
    expect(psem.blocked({ ...o, species: 'age' }, ctx())).toBe(
      'The species column cannot be a variable of the model.',
    );
    expect(psem.blocked({ ...o, group: 'sp' }, ctx())).toMatch(/cannot be combined/);
    expect(psem.blocked({ ...o, families: { rich: 'poisson' } }, ctx())).toMatch(/normal outcomes/);
    expect(psem.blocked({ ...o, species: 'nope' }, ctx())).toBe('Not in the data: nope.');
    const fp = psem.fingerprint(o, ctx());
    expect(psem.fingerprint({ ...o, tree: '((age:1,firesev:2):1,cover:2);' }, ctx())).not.toBe(fp);
    expect(psem.fingerprint(psem.defaults(ctx()), ctx())).not.toBe(fp);
    // (a tree left in the options without a species column does not count)
    expect(psem.fingerprint({ ...psem.defaults(ctx()), tree }, ctx())).toBe(
      psem.fingerprint(psem.defaults(ctx()), ctx()),
    );
    expect(psem.summary(o)).toBe('normal outcomes · phylogenetic correlation (site)');
  });

  it('Pagel’s λ and the response of chosen independence claims', async () => {
    const m = model({
      paths: [path('age', 'firesev'), path('age', 'cover'), path('cover', 'rich')],
    });
    const s = psemStructure(m);
    if (typeof s === 'string') throw new Error(s);
    // (two outcomes the diagram leaves unconnected; age is exogenous, so its claims have no choice)
    expect(psemClaimPairs(s)).toEqual([
      ['firesev', 'cover'],
      ['firesev', 'rich'],
    ]);
    expect(
      psemClaimPairs({ ...s, correlations: [['firesev', 'rich']] }),
      'correlated errors are no claim',
    ).toEqual([['firesev', 'cover']]);
    const tree = '((age:1,firesev:1):1,cover:2);';
    const raw = {
      families: {},
      species: 'site',
      tree,
      phyloModel: 'lambda',
      responses: { 'firesev|rich': 'firesev', 'a|b': 'c', 'firesev|cover': 5 },
    };
    const o = psem.parseOptions(raw)!;
    expect(o.phyloModel).toBe('lambda');
    expect(o.responses).toEqual({ 'firesev|rich': 'firesev' });
    expect(psem.parseOptions({ families: {}, phyloModel: 'ou' })!.phyloModel).toBeUndefined();
    const base = { ...psem.defaults(ctx(m)), species: 'site', tree };
    const fp = psem.fingerprint(base, ctx(m));
    expect(psem.fingerprint({ ...base, phyloModel: 'lambda' }, ctx(m))).not.toBe(fp);
    expect(psem.fingerprint({ ...base, responses: { 'firesev|rich': 'rich' } }, ctx(m))).not.toBe(
      fp,
    );
    // (a response for a pair that is no longer a claim does not count)
    expect(psem.fingerprint({ ...base, responses: { 'age|cover': 'age' } }, ctx(m))).toBe(fp);
    expect(psem.summary({ ...base, phyloModel: 'lambda' })).toBe(
      'normal outcomes · phylogenetic correlation (site, Pagel’s λ)',
    );
    const Form = psem.Options;
    const html = renderToStaticMarkup(
      <Form
        options={{ ...base, phyloModel: 'lambda', responses: { 'firesev|rich': 'rich' } }}
        set={() => {}}
        ctx={ctx(m)}
        disabled={false}
      />,
    );
    expect(html).toContain('Evolutionary model');
    expect(html).toContain('Pagel’s λ (estimated)');
    expect(html).toContain('Response of the independence claims (1 chosen)');
    expect(html).toContain('aria-label="Response of the claim between firesev and rich"');
  });

  it('shows the d-separation tests, Fisher’s C, coefficients, correlated errors and R²', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const coef = { df: 88, stat: 4.7, p: 0.0001, se: 0.01 };
    const r: PsemResult = {
      n: 90,
      fisherC: 17.1355,
      df: 6,
      p: 0.0088,
      chisq: { stat: 9.8765, df: 3, p: 0.0196, reml: false },
      aic: 1103.49,
      aicc: 1104.33,
      k: 9,
      standardizeType: 'latent.linear',
      warnings: [],
      engine: { package: 'piecewiseSEM', version: '2.3.1' },
      claims: [{ y: 'rich', x: 'age', given: ['cover'], df: 87, stat: -2.01, p: 0.047 }],
      coefs: [
        {
          response: 'firesev',
          predictor: 'age',
          correlation: false,
          est: 0.0597,
          std: 0.4539,
          ...coef,
        },
        {
          response: 'cover',
          predictor: 'rich',
          correlation: true,
          est: -0.21,
          std: -0.21,
          ...coef,
        },
      ],
      r2: [
        {
          response: 'firesev',
          family: 'gaussian',
          link: 'identity',
          method: 'none',
          r2: 0.206,
          marginal: null,
          conditional: null,
        },
      ],
    };
    const html = renderToStaticMarkup(
      <psem.View result={r} options={psem.defaults(ctx())} current />,
    );
    expect(html).toContain('rich ⫫ age | cover');
    expect(html).toContain('17.136');
    expect(html).toContain('Log-likelihood χ²');
    expect(html).toContain('9.877');
    const none = renderToStaticMarkup(
      <psem.View
        result={{ ...r, chisq: { stat: null, df: null, p: null, reml: true } }}
        options={psem.defaults(ctx())}
        current
      />,
    );
    expect(none).toContain('Log-likelihood χ²');
    expect(none).toContain('needs ML fits');
    expect(none).not.toContain('9.877');
    expect(html).toContain('Correlated errors');
    expect(html).toContain('R²');
    expect(html).not.toContain('Marginal R²');
  });
});
