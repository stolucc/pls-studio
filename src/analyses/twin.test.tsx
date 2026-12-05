// The twin-model card (twin.tsx): its options, what blocks it, the column pairing, the request, the reply parser and
// the tables. The numbers themselves: examples/cards/twin.webr.test.ts against the classic Mx answers of OpenMx's
// demos and against OpenMx.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import { twinRequest, twinResult, type TwinResult } from '../rengine/twin';
import {
  codesOf,
  findEstimate,
  partnerOf,
  traitName,
  twinAnalysis as card,
  withInterval,
} from './twin';
import type { AnalysisCtx } from './types';

const names = ['zyg', 'age', 'bmi1', 'bmi2', 'ht1', 'ht2'];
const ctx: AnalysisCtx = {
  data: {
    names,
    cols: names.map((n) =>
      Float64Array.from({ length: 8 }, (_, i) => (n === 'zyg' ? 1 + (i % 3) : i + n.length)),
    ),
  },
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
};

const o = {
  traits: [{ name: 'bmi', twin1: 'bmi1', twin2: 'bmi2' }],
  zygosity: 'zyg',
  mz: [1],
  dz: [3],
  model: 'ACE' as const,
  covariates: [],
  level: 0.95,
  intervals: true,
};

const fit = (model: string, logLik: number, npar: number, test?: [number, number, number]) => ({
  model,
  logLik,
  npar,
  aic: -2 * logLik + 2 * npar,
  bic: -2 * logLik + 6 * npar,
  converged: true,
  gradient: 1e-5,
  ...(test ? { chisq: test[0], df: test[1], p: test[2] } : {}),
});
const est = (
  kind: string,
  component: string,
  traits: string[],
  e: number | null,
  lo: number | null,
  hi: number | null,
) => ({ kind, component, traits, est: e, lower: lo, upper: hi });
const raw = {
  n: { mz: 566, dz: 348 },
  traits: ['ht', 'bmi'],
  covariates: [],
  model: 'ACE',
  level: 0.95,
  intervals: true,
  fits: [fit('ACE', 750.23, 9), fit('AE', 750.23, 6, [0, 3, 1]), fit('E', 23.4, 3, [1453, 6, 0])],
  twinCorrelations: [
    { trait: 'ht', mz: 0.88, dz: 0.45 },
    { trait: 'bmi', mz: 0.78, dz: 0.33 },
  ],
  components: {
    A: [
      [0.004, -0.0017],
      [-0.0017, 0.6176],
    ],
    C: [
      [0, 0],
      [0, 0],
    ],
    E: [
      [0.0005, -0.003],
      [-0.003, 0.1729],
    ],
  },
  means: [1.633, 21.393],
  beta: [],
  estimates: [
    est('proportion', 'A', ['ht', 'ht'], 0.8807, 0.7506, 0.8961),
    est('proportion', 'C', ['ht', 'ht'], 0, 0, 0.13),
    est('proportion', 'E', ['ht', 'ht'], 0.1193, 0.1039, 0.1374),
    est('proportion', 'A', ['bmi', 'bmi'], 0.7813, 0.71, 0.8098),
    est('proportion', 'C', ['bmi', 'bmi'], 0, 0, 0.066),
    est('proportion', 'E', ['bmi', 'bmi'], 0.2187, 0.1902, 0.2517),
    est('correlation', 'A', ['ht', 'bmi'], -0.034, -0.1106, 0.0527),
    est('correlation', 'C', ['ht', 'bmi'], null, null, null),
    est('correlation', 'E', ['ht', 'bmi'], -0.3103, -0.3847, -0.2317),
  ],
  warnings: [],
  engine: { package: 'stats', version: '4.6.2' },
};

describe('twin-model card', () => {
  it('pairs the twins’ columns and names the trait', () => {
    expect(traitName('bmi1', 'bmi2')).toBe('bmi');
    expect(traitName('wt_t1', 'wt_t2')).toBe('wt');
    expect(traitName('x', 'y')).toBe('x');
    expect(partnerOf('bmi1', names)).toBe('bmi2');
    expect(partnerOf('age', names)).toBe('');
    expect(codesOf(ctx.data!, 'zyg')).toEqual([1, 2, 3]);
    expect(codesOf(ctx.data!, 'age')).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
    const many = { names: ['z'], cols: [Float64Array.from({ length: 30 }, (_, i) => i)] };
    expect(codesOf(many, 'z')).toBeNull();
  });

  it('keeps its options and says what is missing', () => {
    expect(card.parseOptions(o)).toEqual(o);
    expect(card.parseOptions({})).toMatchObject({ model: 'ACE', level: 0.95, intervals: true });
    expect(card.parseOptions({ ...o, level: 0.5, model: 'XYZ' })).toMatchObject({
      level: 0.95,
      model: 'ACE',
    });
    // (a stored trait without a name gets its columns' stem)
    expect(card.parseOptions({ ...o, traits: [{ twin1: 'ht1', twin2: 'ht2' }] })!.traits).toEqual([
      { name: 'ht', twin1: 'ht1', twin2: 'ht2' },
    ]);
    expect(card.blocked!(o, ctx)).toBeNull();
    expect(card.blocked!({ ...o, zygosity: '' }, ctx)).toMatch(/zygosity column/);
    expect(card.blocked!({ ...o, dz: [] }, ctx)).toMatch(/codes of the MZ and the DZ/);
    expect(card.blocked!({ ...o, dz: [1] }, ctx)).toMatch(/both MZ and DZ/);
    expect(card.blocked!({ ...o, traits: [] }, ctx)).toMatch(/Add a trait/);
    expect(card.blocked!({ ...o, traits: [{ name: 'b', twin1: 'bmi1', twin2: '' }] }, ctx)).toMatch(
      /both columns/,
    );
    expect(
      card.blocked!(
        {
          ...o,
          traits: [
            { name: 'b', twin1: 'bmi1', twin2: 'bmi2' },
            { name: 'c', twin1: 'bmi2', twin2: 'ht2' },
          ],
        },
        ctx,
      ),
    ).toMatch(/one trait of one twin/);
    expect(card.blocked!({ ...o, covariates: ['bmi1'] }, ctx)).toMatch(/cannot also be traits/);
    expect(card.blocked!({ ...o, covariates: ['gone'] }, ctx)).not.toBeNull();
    expect(card.blocked!({ ...o, zygosity: 'age' }, ctx)).toBeNull();
    expect(card.summary!({ ...o, covariates: ['age'] })).toBe('ACE of bmi · means on age');
  });

  it('sends the columns once each and reads the reply', () => {
    const req = twinRequest(ctx.data!, { ...o, covariates: ['age'] });
    expect(req.data.names).toEqual(['zyg', 'age', 'bmi1', 'bmi2']);
    expect(() => twinRequest(ctx.data!, { ...o, zygosity: 'nope' })).toThrow(/not a column/);
    const r = twinResult(raw);
    expect(r.fits[0].chisq).toBeNull();
    expect(r.fits[1]).toMatchObject({ model: 'AE', chisq: 0, df: 3 });
    expect(r.components.A![1][1]).toBe(0.6176);
    expect(r.components.D).toBeUndefined();
    expect(findEstimate(r, 'correlation', 'E', 'bmi', 'ht')!.est).toBe(-0.3103);
    expect(findEstimate(r, 'correlation', 'C', 'ht', 'bmi')!.est).toBeNull();
    expect(withInterval(findEstimate(r, 'proportion', 'A', 'bmi'), true)).toBe(
      '78.1% [71.0, 81.0]',
    );
    expect(withInterval(findEstimate(r, 'correlation', 'E', 'ht', 'bmi'), true)).toBe(
      '-0.31 [-0.38, -0.23]',
    );
    expect(withInterval(findEstimate(r, 'proportion', 'A', 'bmi'), false)).toBe('78.1%');
    expect(withInterval(findEstimate(r, 'correlation', 'C', 'ht', 'bmi'), true)).toBe('—');
  });

  it('shows the twin correlations, the models, the components and the correlations', () => {
    const r: TwinResult = twinResult(raw);
    const html = renderToStaticMarkup(<card.View result={r} options={o} current />);
    expect(html).toContain('566 MZ and 348 DZ pairs');
    expect(html).toContain('88.1% of the differences in ht');
    expect(html).toContain('By AIC the simpler AE model fits best.');
    expect(html).toContain('rDZ ≥ rMZ / 2: common environment possible (ACE)');
    expect(html).toContain('a² (additive genetic)');
    expect(html).toContain('Genetic and environmental correlations');
    expect(html).toContain('ht ↔ bmi');
    expect(html).not.toContain('>Intercept<');
  });

  it('shows one trait without the correlations, and the covariates’ weights', () => {
    const one = twinResult({
      ...raw,
      model: 'ADE',
      traits: ['bmi'],
      covariates: ['age'],
      fits: [fit('ADE', -2011.39, 5), fit('AE', -2012.7, 4, [2.62, 1, 0.105])],
      twinCorrelations: [{ trait: 'bmi', mz: 0.78, dz: 0.33 }],
      components: { A: [[0.367]], D: [[0.225]], E: [[0.169]] },
      means: [20.73],
      beta: [{ covariate: 'age', weights: [0.0277] }],
      estimates: [
        est('proportion', 'A', ['bmi', 'bmi'], 0.4825, 0.0913, 0.8217),
        est('proportion', 'D', ['bmi', 'bmi'], 0.2956, 0, 0.688),
        est('proportion', 'E', ['bmi', 'bmi'], 0.222, 0.1938, 0.2546),
      ],
    });
    const html = renderToStaticMarkup(
      <card.View result={one} options={{ ...o, model: 'ADE' }} current />,
    );
    expect(html).toContain('rMZ &gt; 2 rDZ: dominance (ADE)');
    expect(html).toContain('d² (dominance)');
    expect(html).not.toContain('Genetic and environmental correlations');
    expect(html).toContain('>Intercept<');
    expect(html).toContain('>age<');
  });
});
