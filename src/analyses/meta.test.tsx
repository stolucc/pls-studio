// The Meta-analysis card without R: options from files, why it cannot run, staleness, the request it sends (roles,
// labels from a text column, the back-transformation a measure implies), factor terms' labels, and what the view shows.

import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import { measureTransf, metaRequest, type MetaResult } from '../rengine/meta';
import { metaAnalysis as meta, metaInput, termLabel, type MetaOptions } from './meta';
import { niceTicks } from './metaCharts';
import type { AnalysisCtx } from './types';

const col = (...v: number[]) => Float64Array.from(v);
const names = ['study', 'tpos', 'tneg', 'cpos', 'cneg', 'ablat', 'alloc', 'yi', 'vi'];
const data = {
  names,
  cols: names.map((_, k) => col(1 + k, 2 + k, 3 + k)),
  categories: { study: ['Aronson', 'Ferguson', 'Rosenthal'], alloc: ['alternate', 'random'] },
};
const ctx: AnalysisCtx = {
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
};
const rr: MetaOptions = {
  ...meta.defaults(ctx),
  measure: 'RR',
  columns: { ai: 'tpos', bi: 'tneg', ci: 'cpos', di: 'cneg' },
};

describe('the Meta-analysis card', () => {
  it('validates saved options strictly', () => {
    expect(
      meta.parseOptions({
        measure: 'XX',
        columns: { yi: 'es', evil: 'x', vi: 7 },
        method: 'nope',
        moderators: ['a', 'b', 3],
        categorical: ['b', 'c'],
        knha: 'yes',
        bias: true,
      }),
    ).toEqual({
      ...meta.defaults(ctx),
      columns: { yi: 'es' },
      moderators: ['a', 'b'],
      categorical: ['b'],
      knha: false,
      bias: true,
    });
    expect(meta.parseOptions({ measure: 'SMD', method: 'PM', transf: 'ztor' })).toMatchObject({
      measure: 'SMD',
      method: 'PM',
      transf: 'ztor',
    });
    expect(meta.parseOptions({ seType: 'full' })).toMatchObject({ seType: 'full' });
    expect(meta.parseOptions({ seType: 'robust' })).toMatchObject({ seType: 'conditional' });
    expect(meta.parseOptions({ heterogeneityCi: 'PL' })).toMatchObject({ heterogeneityCi: 'PL' });
    expect(meta.parseOptions({ heterogeneityCi: 'GENQ' })).toMatchObject({ heterogeneityCi: 'QP' });
    expect(meta.parseOptions({ heterogeneityCi: 'SATT' })).toMatchObject({
      heterogeneityCi: 'SATT',
    });
    expect(meta.parseOptions({ heterogeneityCi: 'SJ' })).toMatchObject({ heterogeneityCi: 'SJ' });
    expect(meta.parseOptions({ sjStart: 'HE' })).toMatchObject({ sjStart: 'HE' });
    expect(meta.parseOptions({ sjStart: 'VC' })).toMatchObject({ sjStart: 'crude' });
    expect(meta.parseOptions({})).toMatchObject({ sjStart: 'crude' });
    expect(meta.parseOptions({ smdVariance: 'LS2' })).toMatchObject({ smdVariance: 'LS2' });
    expect(meta.parseOptions({ smdVariance: 'UB' })).toMatchObject({ smdVariance: 'LS' });
    expect(meta.parseOptions({})).toMatchObject({ smdVariance: 'LS' });
    expect(meta.parseOptions({ weighting: 'n', zeroCells: 'none' })).toMatchObject({
      weighting: 'n',
      zeroCells: 'none',
    });
    expect(meta.parseOptions({ weighting: 'sqrt', zeroCells: 'one' })).toMatchObject({
      weighting: 'inverse',
      zeroCells: 'half',
    });
    expect(meta.parseOptions({ predictionInterval: 'riley' })).toMatchObject({
      predictionInterval: 'riley',
    });
    expect(meta.parseOptions({ predictionInterval: 'simple' })).toMatchObject({
      predictionInterval: 'simple',
    });
    expect(meta.parseOptions({ predictionInterval: 'x' })).toMatchObject({
      predictionInterval: 'default',
    });
    // a three-level card saved with the Knapp–Hartung box ran plain t tests: it keeps them, under their name
    expect(meta.parseOptions({ cluster: 'study', knha: true })).toMatchObject({
      knha: false,
      tTest: true,
    });
    expect(meta.parseOptions({ knha: true })).toMatchObject({ knha: true, tTest: false });
    expect(meta.parseOptions({ knha: true, tTest: true })).toMatchObject({
      knha: true,
      tTest: false,
    });
    expect(meta.parseOptions({ tTest: true })).toMatchObject({ knha: false, tTest: true });
    expect(meta.parseOptions({ eggerModel: 'lm', trimfillEstimator: 'Q0' })).toMatchObject({
      eggerModel: 'lm',
      trimfillEstimator: 'Q0',
    });
    expect(meta.parseOptions({ eggerModel: 'glm', trimfillEstimator: 'X0' })).toMatchObject({
      eggerModel: 'rma',
      trimfillEstimator: 'L0',
    });
    expect(meta.parseOptions(null)).toBeNull();
  });

  it('says why it cannot run', () => {
    expect(meta.blocked(meta.defaults(ctx), ctx)).toBe(
      'Choose the columns: Effect size, Sampling variance.',
    );
    expect(meta.blocked(rr, ctx)).toBeNull();
    expect(meta.blocked({ ...rr, columns: { ...rr.columns, di: 'tpos' } }, ctx)).toBe(
      'Each summary-data column must be a different column.',
    );
    expect(meta.blocked({ ...rr, moderators: ['tpos'] }, ctx)).toContain('Moderators must be');
    expect(meta.blocked({ ...rr, cluster: 'study', method: 'DL' }, ctx)).toContain('REML or ML');
    expect(meta.blocked({ ...rr, cluster: 'study' }, ctx)).toBeNull();
    // metaSEM's three-level standard errors (Cheung 2015): ML and z tests only
    const full = { ...rr, cluster: 'study', seType: 'full' as const };
    expect(meta.blocked(full, ctx)).toContain('choose ML');
    expect(meta.blocked({ ...full, method: 'ML' }, ctx)).toBeNull();
    expect(meta.blocked({ ...full, method: 'ML', knha: true }, ctx)).toContain('Knapp–Hartung');
    // ... and of a two-level model, as metaSEM's meta() gives them
    expect(meta.blocked({ ...rr, seType: 'full', method: 'REML' }, ctx)).toContain('choose ML');
    expect(meta.blocked({ ...rr, seType: 'full', method: 'ML' }, ctx)).toBeNull();
    // profile-likelihood intervals of the heterogeneity need a likelihood
    expect(meta.blocked({ ...rr, heterogeneityCi: 'PL', method: 'DL' }, ctx)).toContain(
      'ML or REML',
    );
    expect(meta.blocked({ ...rr, heterogeneityCi: 'PL' }, ctx)).toBeNull();
    expect(meta.blocked({ ...rr, heterogeneityCi: 'PL', method: 'FE' }, ctx)).toBeNull();
    expect(meta.blocked({ ...rr, heterogeneityCi: 'SATT', method: 'DL' }, ctx)).toContain(
      'ML or REML',
    );
    expect(meta.blocked({ ...rr, heterogeneityCi: 'SATT' }, ctx)).toBeNull();
    expect(meta.blocked({ ...rr, heterogeneityCi: 'SJ', method: 'DL' }, ctx)).toContain(
      'Sidik–Jonkman (SJ) estimator',
    );
    expect(meta.blocked({ ...rr, heterogeneityCi: 'SJ', method: 'SJ' }, ctx)).toBeNull();
    // t tests: not with Knapp–Hartung, not with metaSEM's z tests; Knapp–Hartung not with three levels
    expect(meta.blocked({ ...rr, knha: true, tTest: true }, ctx)).toContain('Choose either');
    expect(meta.blocked({ ...rr, tTest: true }, ctx)).toBeNull();
    expect(meta.blocked({ ...rr, cluster: 'study', tTest: true }, ctx)).toBeNull();
    expect(meta.blocked({ ...rr, cluster: 'study', knha: true }, ctx)).toContain('three-level');
    expect(meta.blocked({ ...rr, method: 'ML', seType: 'full', tTest: true }, ctx)).toContain(
      'turn t tests off',
    );
    expect(meta.blocked({ ...rr, label: 'nope' }, ctx)).toBe('Not in the data: nope.');
    expect(meta.blocked(rr, { ...ctx, data: null })).toContain('needs raw data');
  });

  it('is stale when the columns, the model or the confidence level change', () => {
    const fp = meta.fingerprint(rr, ctx);
    expect(fp).toBeTruthy();
    expect(meta.fingerprint({ ...rr, method: 'DL' }, ctx)).not.toBe(fp);
    expect(meta.fingerprint({ ...rr, moderators: ['ablat'] }, ctx)).not.toBe(fp);
    const ctx99 = { ...ctx, settings: { ...DEFAULT_SETTINGS, confidence: 0.99 } };
    expect(meta.fingerprint(rr, ctx99)).not.toBe(fp);
    expect(meta.summary({ ...rr, moderators: ['ablat'], cluster: 'study' })).toBe(
      'Log risk ratio · random effects (REML) · moderators: ablat · three-level by study',
    );
  });

  it('sends sample-size weights and the zero-cell correction only where they apply', () => {
    const counts = metaRequest(data, metaInput({ ...rr, zeroCells: 'none', weighting: 'n' }, ctx));
    // risk ratios: counts, so the correction travels; no sample sizes, so no weights
    expect(counts).toMatchObject({ zeroCells: 'none', bias: true });
    expect(counts).not.toHaveProperty('weighting');
    expect(metaRequest(data, metaInput(rr, ctx))).not.toHaveProperty('zeroCells');
    const pr: MetaOptions = { ...rr, measure: 'PR', columns: { xi: 'tpos', ni: 'tneg' } };
    // proportions weighted by sample size: the bias tests (inverse-variance weights) are not sent
    const weighted = metaRequest(data, metaInput({ ...pr, weighting: 'n' }, ctx));
    expect(weighted).toMatchObject({ weighting: 'n', bias: false });
    expect(weighted).not.toHaveProperty('eggerModel');
    expect(metaRequest(data, metaInput(pr, ctx))).toMatchObject({ bias: true });
    expect(metaRequest(data, metaInput(pr, ctx))).not.toHaveProperty('weighting');
    // three levels: no sample-size weights
    expect(
      metaRequest(data, metaInput({ ...pr, weighting: 'n', cluster: 'study' }, ctx)),
    ).not.toHaveProperty('weighting');
  });

  it('sends the roles of the measure, the labels as text and the implied back-transformation', () => {
    const req = metaRequest(data, metaInput({ ...rr, label: 'study', moderators: ['ablat'] }, ctx));
    expect(req.columns).toEqual({ ai: 'tpos', bi: 'tneg', ci: 'cpos', di: 'cneg' });
    expect(req.transf).toBe('exp');
    expect(req.labels).toEqual(['Aronson', 'Ferguson', 'Rosenthal']);
    expect(req.data.names).toEqual(['tpos', 'tneg', 'cpos', 'cneg', 'ablat']);
    expect(req).not.toHaveProperty('cluster');
    expect(req).not.toHaveProperty('seType');
    // the bias options travel only with the bias tests
    expect(
      metaRequest(data, metaInput({ ...rr, eggerModel: 'lm', trimfillEstimator: 'R0' }, ctx)),
    ).toMatchObject({
      eggerModel: 'lm',
      trimfillEstimator: 'R0',
    });
    expect(metaRequest(data, metaInput({ ...rr, bias: false }, ctx))).not.toHaveProperty(
      'eggerModel',
    );
    // the standard errors' kind travels for a two-level model when it is metaSEM's; the intervals' kind with τ²
    expect(
      metaRequest(data, metaInput({ ...rr, method: 'ML', seType: 'full' }, ctx)),
    ).toMatchObject({
      seType: 'full',
      heterogeneityCi: 'QP',
    });
    expect(
      metaRequest(data, metaInput({ ...rr, heterogeneityCi: 'PL' }, ctx)).heterogeneityCi,
    ).toBe('PL');
    expect(metaRequest(data, metaInput({ ...rr, method: 'FE' }, ctx))).not.toHaveProperty(
      'heterogeneityCi',
    );
    expect(metaRequest(data, metaInput({ ...rr, cluster: 'study' }, ctx))).not.toHaveProperty(
      'heterogeneityCi',
    );
    const three = metaRequest(data, metaInput({ ...rr, cluster: 'study', seType: 'full' }, ctx));
    expect(three).toMatchObject({ cluster: 'study', seType: 'full' });
    // (given effect sizes: the second column is the variance or the SE, and the scale is the user's)
    const gen = metaRequest(
      data,
      metaInput(
        {
          ...meta.defaults(ctx),
          varType: 'sei',
          columns: { yi: 'yi', sei: 'vi', vi: 'ablat' },
          transf: 'ilogit',
        },
        ctx,
      ),
    );
    expect(gen.columns).toEqual({ yi: 'yi', sei: 'vi' });
    expect(gen.transf).toBe('ilogit');
    expect(measureTransf('ZCOR', 'none')).toBe('ztor');
    expect(measureTransf('SMD', 'exp')).toBe('none');
  });

  it('offers a separate τ² per subgroup for one categorical moderator, and sends it only then', () => {
    expect(meta.parseOptions({ subgroupTau2: 'separate' })).toMatchObject({
      subgroupTau2: 'separate',
    });
    expect(meta.parseOptions({ subgroupTau2: 'x' })).toMatchObject({ subgroupTau2: 'pooled' });
    expect(meta.parseOptions({})).toMatchObject({ subgroupTau2: 'pooled' });
    const sub: MetaOptions = {
      ...rr,
      method: 'DL',
      moderators: ['alloc'],
      categorical: ['alloc'],
      subgroupTau2: 'separate',
    };
    expect(meta.blocked(sub, ctx)).toBeNull();
    expect(metaRequest(data, metaInput(sub, ctx)).subgroupTau2).toBe('separate');
    // it applies only to one categorical moderator, two levels, random effects: otherwise τ² is pooled
    for (const o of [
      { ...sub, categorical: [] },
      { ...sub, moderators: ['alloc', 'ablat'] },
      { ...sub, cluster: 'study', method: 'REML' as const },
      { ...sub, method: 'FE' as const },
    ]) {
      expect(metaRequest(data, metaInput(o, ctx))).not.toHaveProperty('subgroupTau2');
    }
    // the subgroups are compared by z tests, and one model of all studies is not there to diagnose
    expect(meta.blocked({ ...sub, knha: true }, ctx)).toContain('z tests');
    expect(meta.blocked({ ...sub, tTest: true }, ctx)).toContain('z tests');
    expect(meta.blocked({ ...sub, influence: true }, ctx)).toContain('Influence diagnostics');
    expect(meta.blocked({ ...sub, subgroupTau2: 'pooled', influence: true }, ctx)).toBeNull();
  });

  it('labels factor terms by their categories', () => {
    expect(termLabel('factor(alloc)2', data.categories)).toBe('alloc: random');
    expect(termLabel('factor(year)1980')).toBe('year = 1980');
    expect(termLabel('ablat')).toBe('ablat');
  });

  it('shows the subgroups and the tests between and within them', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const row = (level: string, est: number, tau2: number) => ({
      level,
      k: 5,
      est,
      se: 0.08,
      z: 4,
      p: 0.0001,
      ciLow: est - 0.16,
      ciHigh: est + 0.16,
      Q: 8.4316,
      Qdf: 4,
      Qp: 0.077,
      tau2,
      I2: 52.56,
    });
    const r: MetaResult & { input: ReturnType<typeof metaInput> } = {
      measure: 'GEN',
      method: 'DL',
      knha: false,
      threeLevel: false,
      k: 10,
      studies: [],
      coefs: [
        {
          term: 'intrcpt',
          est: 0.3245,
          se: 0.0799,
          stat: 4.06,
          df: null,
          p: 0,
          ciLow: 0.17,
          ciHigh: 0.48,
        },
        {
          term: 'alloc: random',
          est: 0.2856,
          se: 0.1006,
          stat: 2.8381,
          df: null,
          p: 0.0045,
          ciLow: 0.09,
          ciHigh: 0.48,
        },
      ],
      pooled: null,
      pooledBack: null,
      Q: 12.9745,
      Qdf: 8,
      Qp: 0.1127,
      QM: 8.0547,
      QMdf: [1],
      QMp: 0.0045,
      heterogeneity: {},
      fit: null,
      subgroups: {
        tau2: 'separate',
        rows: [row('alloc: alternate', 0.3245, 0.0164), row('alloc: random', 0.61, 0.0022)],
        Qwithin: 12.9745,
        QwithinDf: 8,
        QwithinP: 0.1127,
        Qbetween: 8.0547,
        QbetweenDf: 1,
        QbetweenP: 0.0045,
        overall: { est: 0.5047, se: 0.0485, ciLow: 0.4096, ciHigh: 0.5999 },
      },
      warnings: [],
      engine: { package: 'metafor', version: '5.2.1' },
      input: metaInput(
        {
          ...rr,
          method: 'DL',
          moderators: ['alloc'],
          categorical: ['alloc'],
          subgroupTau2: 'separate',
        },
        ctx,
      ),
    };
    const html = renderToStaticMarkup(<meta.View result={r} options={rr} current />);
    expect(html).toContain('Subgroups');
    expect(html).toContain('alloc: alternate');
    expect(html).toContain('0.0164');
    expect(html).toContain('Combined');
    expect(html).toContain('0.505');
    expect(html).toContain('Comparing the subgroups');
    expect(html).toContain('Between subgroups');
    expect(html).toContain('8.055');
    expect(html).toContain('with its own τ²');
    // each subgroup has its own τ²: no single heterogeneity table
    expect(html).not.toContain('<h3>Heterogeneity</h3>');
    // with τ² pooled, both tables are there
    const pooled = renderToStaticMarkup(
      <meta.View
        result={{
          ...r,
          heterogeneity: { tau2: 0.0097, I2: 38.3, H2: 1.6 },
          subgroups: { ...r.subgroups!, tau2: 'pooled', overall: null },
        }}
        options={rr}
        current
      />,
    );
    expect(pooled).toContain('Comparing the subgroups');
    expect(pooled).toContain('<h3>Heterogeneity</h3>');
    expect(pooled).toContain('Q_M');
    expect(pooled).not.toContain('Combined');
  });

  it('chooses round axis ticks', () => {
    expect(niceTicks(-1.62, 0.45)).toEqual([-1.5, -1, -0.5, 0]);
    expect(niceTicks(0, 0.6, 4)).toEqual([0, 0.2, 0.4, 0.6]);
  });

  it('shows the pooled estimate, the forest and funnel plots, heterogeneity and bias', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const study = (label: string, yi: number) => ({
      label,
      yi,
      vi: 0.1,
      ciLow: yi - 0.6,
      ciHigh: yi + 0.6,
      weight: 50,
    });
    const test = {
      stat: -0.8,
      df: null,
      p: 0.42,
      est: -0.51,
      estSe: 0.31,
      estP: 0.1,
      ciLow: -1.1,
      ciHigh: 0.1,
    };
    const r: MetaResult & { input: ReturnType<typeof metaInput> } = {
      measure: 'RR',
      method: 'REML',
      knha: false,
      threeLevel: false,
      k: 2,
      studies: [study('Aronson', -0.89), study('Ferguson', -1.59)],
      coefs: [
        {
          term: 'intrcpt',
          est: -0.7145,
          se: 0.18,
          stat: -3.97,
          df: null,
          p: 0.0001,
          ciLow: -1.07,
          ciHigh: -0.36,
        },
      ],
      pooled: { est: -0.7145, se: 0.18, ciLow: -1.07, ciHigh: -0.36, piLow: -1.87, piHigh: 0.44 },
      pooledBack: { est: 0.489, se: null, ciLow: 0.344, ciHigh: 0.696, piLow: 0.155, piHigh: 1.55 },
      Q: 152.23,
      Qdf: 12,
      Qp: 0,
      QM: null,
      QMdf: [],
      QMp: null,
      heterogeneity: { tau2: 0.3132, tau2se: 0.166, I2: 92.22, H2: 12.86, ci: undefined },
      fit: { logLik: -12.6, deviance: 25.2, AIC: 29.2, BIC: 30.3, AICc: 30.5 },
      bias: {
        egger: test,
        rank: { tau: 0.026, p: 0.95 },
        trimfill: {
          k0: 1,
          side: 'right',
          est: -0.657,
          se: 0.179,
          p: 0.0002,
          ciLow: -1.01,
          ciHigh: -0.31,
          tau2: 0.33,
          filled: [{ yi: 0.31, vi: 0.2 }],
        },
        pet: { ...test, df: 11 },
        peese: { ...test, df: 11, estP: 0.03 },
      },
      warnings: [],
      engine: { package: 'metafor', version: '5.2.1' },
      input: metaInput(rr, ctx),
    };
    const html = renderToStaticMarkup(<meta.View result={r} options={rr} current />);
    expect(html).toContain('Forest plot');
    expect(html).toContain('Funnel plot');
    // (both plots draw a plot panel; the funnel plot names its marks in a legend inside its SVG)
    expect(html.match(/class="plot-panel"/g)).toHaveLength(2);
    const funnel = html.slice(html.indexOf('aria-label="Funnel plot"'));
    const funnelSvg = funnel.slice(0, funnel.indexOf('</svg>'));
    expect(funnelSvg).toContain('aria-label="Legend"');
    for (const l of ['Studies', 'Added by trim-and-fill (open circle)'])
      expect(funnelSvg).toContain(`>${l}</text>`);
    expect(html).not.toContain('Open circles:');
    expect(html).toContain('Aronson');
    expect(html).toContain('0.489');
    expect(html).toContain('a ratio (exp)');
    // (a result saved before the estimator was recorded is L0's, metafor's default)
    expect(html).toContain('Trim-and-fill (L0: 1 added on the right)');
    expect(html).toContain('the standard error as a moderator of the model');
    // Egger et al.'s weighted regression and another trim-and-fill estimator are named in the table
    const lm = renderToStaticMarkup(
      <meta.View
        result={{
          ...r,
          bias: {
            ...r.bias!,
            egger: { ...r.bias!.egger, df: 11, model: 'lm', slope: 0.9019, slopeSe: 0.38 },
            trimfill: { ...r.bias!.trimfill, estimator: 'R0', k0Se: 2.449 },
          },
        }}
        options={rr}
        current
      />,
    );
    expect(lm).toContain('Egger’s regression test (weighted regression)');
    expect(lm).toContain('t(11) = -0.800; bias 0.902');
    expect(html).not.toContain('; bias'); // (a saved result without the coefficient)
    expect(lm).toContain('Trim-and-fill (R0: 1 added on the right, SE 2.45)');
    expect(lm).toContain('Egger et al. 1997');
    expect(html).toContain('PET is the corrected estimate');
    expect(html).toContain('Random-effects model');
  });
});
