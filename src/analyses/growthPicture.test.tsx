// The growth card's Model tab and the lavaan-syntax picture it uses: the form's model (the lines R/longitudinal.R
// fits) and a model written as lavaan syntax, drawn and described.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { growthLavaanText, growthPicture } from './growthPicture';
import { lavaanPicture } from './lavaanPicture';
import { growthAnalysis } from './longitudinal';
import type { AnalysisCtx } from './types';

const base = { measures: ['y1', 'y2', 'y3', 'y4'], times: [], covariates: [], timeVarying: [] };

describe('the growth card’s model', () => {
  it('writes the model R fits: time scores as loadings, covariates, time-varying covariates, distal outcomes', () => {
    expect(
      growthLavaanText({
        ...base,
        shape: 'quadratic',
        times: [0, 1, 2, 4],
        covariates: ['x'],
        timeVarying: ['a1', 'a2', 'a3', 'a4'],
        distal: ['z'],
      }).split('\n'),
    ).toEqual([
      'i =~ 1*y1 + 1*y2 + 1*y3 + 1*y4',
      's =~ 0*y1 + 1*y2 + 2*y3 + 4*y4',
      'q =~ 0*y1 + 1*y2 + 4*y3 + 16*y4',
      'i + s + q ~ x',
      'y1 ~ a1',
      'y2 ~ a2',
      'y3 ~ a3',
      'y4 ~ a4',
      'z ~ 1 + i + s + q',
    ]);
    expect(growthLavaanText({ ...base, shape: 'basis' }).split('\n')[1]).toBe(
      's =~ 0*y1 + 1*y2 + y3 + y4',
    );
  });

  it('draws the growth factors with the time scores, their covariances, and describes the model', () => {
    const pic = growthPicture({
      ...base,
      shape: 'linear',
      times: [0, 0.5, 1, 2],
      covariates: ['x'],
    })!;
    const [p] = pic.panels;
    expect(p.nodes.filter((n) => n.kind === 'factor').map((n) => n.id)).toEqual(['i', 's']);
    expect(p.edges.find((e) => e.from === 's' && e.to === 'y2')?.value).toBe('0.5');
    expect(p.edges.find((e) => e.from === 'i' && e.to === 'y4')?.value).toBe('1');
    expect(p.edges.filter((e) => e.from === 'x').map((e) => e.to)).toEqual(['i', 's']);
    expect(p.edges.some((e) => e.kind === 'with' && e.from === 'i' && e.to === 's')).toBe(true);
    expect(pic.sentences[0]).toBe(
      'i and s: growth factors of y1, y2, y3 and y4, at times 0, 0.5, 1, 2 (i the level at time 0, s the change per unit of time).',
    );
    expect(pic.sentences).toContain('i and s are regressed on x.');
    expect(growthPicture({ ...base, measures: ['y1'], shape: 'linear' })).toBeNull();
  });

  it('the card’s Model tab, from the form and from the lavaan syntax', () => {
    const ctx = {} as AnalysisCtx;
    const View = growthAnalysis.ModelView!;
    const h = renderToStaticMarkup(<View options={{ ...base, shape: 'linear' }} ctx={ctx} />);
    expect(h).toContain('aria-label="Model level diagram"');
    expect(h).toContain('The growth factors covary; their means are estimated');
    const piecewise =
      'i =~ 1*y1 + 1*y2 + 1*y3 + 1*y4\ns1 =~ 0*y1 + 1*y2 + 1*y3 + 1*y4\ns2 =~ 0*y1 + 0*y2 + 1*y3 + 2*y4';
    const h2 = renderToStaticMarkup(
      <View options={{ ...base, shape: 'linear', syntax: piecewise }} ctx={ctx} />,
    );
    expect(h2).toContain('s2: loadings fixed at 0 (y1), 0 (y2), 1 (y3), 2 (y4).');
  });
});

describe('lavaan syntax as a picture', () => {
  it('fixed values, labels, per-group values, intercepts, covariances fixed at 0 and constraints', () => {
    const pic = lavaanPicture(
      [
        'f =~ 1*x1 + a*x2 + a*x3 + c(0.5, NA)*x4  # equal loadings',
        'y ~ 1 + b*f + w',
        'y ~~ 0*w',
        'f ~~ 1*f; x1 ~~ x2',
        'ab := a*b',
      ].join('\n'),
    );
    const [p] = pic.panels;
    expect(p.nodes.map((n) => `${n.id}:${n.kind}`)).toEqual([
      'f:factor',
      'x1:observed',
      'x2:observed',
      'x3:observed',
      'x4:observed',
      'y:observed',
      'w:observed',
    ]);
    expect(p.edges.filter((e) => e.value).map((e) => `${e.from}>${e.to}=${e.value}`)).toEqual([
      'f>x1=1',
      'f>x4=0.5',
    ]);
    expect(p.edges.filter((e) => e.kind === 'with').map((e) => `${e.from}~${e.to}`)).toEqual([
      'x2~x1',
    ]);
    expect(pic.sentences).toEqual([
      'f: a factor measured by x1, x2, x3 and x4 (fixed: x1 at 1, x4 at 0.5).',
      'y is regressed on f and w.',
      'Covariances: x1 with x2.',
      'Fixed: the variance of f at 1; the covariance of y with w at 0.',
      'Equal (label a): f → x2, f → x3.',
      'Also: ab := a*b',
    ]);
  });
});
