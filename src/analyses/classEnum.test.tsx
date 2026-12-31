// The class enumeration card: in the Add menu, options survive a project file, what it still needs, the form and
// the view. (The runs against Nylund, Asparouhov & Muthén 2007: src/examples/cards/model.nylund.webr.test.ts.)

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { summariseClassEnum, type ClassEnumRep } from '../engine/classEnum';
import { DEFAULT_SETTINGS } from '../model/project';
import { CLASS_ENUM_DEFAULTS, classEnumAnalysis as ce } from './classEnum';
import { addClass, normalised, removeClass, withGrowthClasses } from './ClassPopulation';
import { ANALYSIS_TYPES } from './registry';
import type { AnalysisCtx } from './types';

const bare = {
  data: null,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
} as unknown as AnalysisCtx;

describe('class enumeration Monte Carlo card', () => {
  it('is in the Add menu under Measurement, starts at Nylund et al.’s first population and parses its options', () => {
    expect(ANALYSIS_TYPES.find((t) => t.id === 'classenum')?.group).toBe('Measurement');
    const o = ce.defaults(bare);
    expect(o).toEqual(CLASS_ENUM_DEFAULTS);
    expect(o.shares).toHaveLength(4);
    expect(o.items).toHaveLength(8);
    expect(ce.parseOptions(JSON.parse(JSON.stringify(o)))).toEqual(o);
    expect(ce.parseOptions(null)).toBeNull();
    expect(ce.blocked(o, bare)).toBeNull();
    expect(ce.blocked({ ...o, shares: [0.5, 0.5] }, bare)).toMatch(/value for each class/);
    expect(ce.summary(o)).toBe(
      '4 classes, 8 binary items · 2–6 classes fitted · N 200, 500, 1000 · 100 replications · BLRT',
    );
  });

  it('shows the population, the variances only for continuous items, and a growth mixture’s fitted variances', () => {
    const form = (scale: 'binary' | 'continuous') =>
      renderToStaticMarkup(
        <ce.Options
          options={{ ...CLASS_ENUM_DEFAULTS, scale }}
          set={() => {}}
          ctx={bare}
          disabled={false}
        />,
      );
    expect(form('binary')).toContain('each item’s probability of a 1 in each class');
    expect(form('binary')).not.toContain('>Variance<');
    expect(form('continuous')).toContain('each item’s mean in each class');
    expect(form('continuous')).toContain('>Variance<');
    const growth = renderToStaticMarkup(
      <ce.Options
        options={{ ...CLASS_ENUM_DEFAULTS, model: 'growth', nonnegative: true }}
        set={() => {}}
        ctx={bare}
        disabled={false}
      />,
    );
    expect(growth).toContain('Fitted variances');
    expect(growth).toContain('Kept positive');
    expect(
      renderToStaticMarkup(
        <ce.Options
          options={{ ...CLASS_ENUM_DEFAULTS, shares: [0.6, 0.6, 0.1, 0.1] }}
          set={() => {}}
          ctx={bare}
          disabled={false}
        />,
      ),
    ).toContain('add up to 1');
  });

  it('edits the population as a grid of classes by items, and draws the classes’ profiles', () => {
    const o = CLASS_ENUM_DEFAULTS;
    const h = renderToStaticMarkup(
      <ce.Options options={o} set={() => {}} ctx={bare} disabled={false} />,
    );
    // (Nylund et al.'s first population: 4 classes, 8 items; the share row and one input per item and class)
    expect(h.match(/aria-label="Share of class \d"/g)).toHaveLength(4);
    expect(h.match(/aria-label="Item \d, class \d"/g)).toHaveLength(32);
    expect(h).toContain('aria-label="P(item = 1) of each class"');
    expect(h.match(/<polyline/g)).toHaveLength(4);
    const g = renderToStaticMarkup(
      <ce.Options
        options={withGrowthClasses({ ...o, model: 'growth' })}
        set={() => {}}
        ctx={bare}
        disabled={false}
      />,
    );
    expect(g).toContain('aria-label="mean trajectory of each class"');
    expect(g).toContain('residual var., t = ');
    expect(ce.blocked(withGrowthClasses({ ...o, model: 'growth' }), bare)).toBeNull();
  });

  it('adds and removes classes keeping the shares at 1', () => {
    const o = CLASS_ENUM_DEFAULTS;
    const more = addClass(o);
    expect(more.shares).toHaveLength(o.shares.length + 1);
    expect(more.shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(more.items.every((row) => row.length === o.shares.length + 1)).toBe(true);
    expect(ce.blocked(more, bare)).toBeNull();
    const less = removeClass(o, 0);
    expect(less.shares).toHaveLength(o.shares.length - 1);
    expect(less.shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 2);
    expect(less.items.every((row) => row.length === o.shares.length - 1)).toBe(true);
    expect(normalised([1, 1, 2])).toEqual([0.25, 0.25, 0.5]);
  });

  it('shows Nylund et al.’s four tables, the true number of classes highlighted', () => {
    const d = { ...CLASS_ENUM_DEFAULTS, sampleSizes: [200], blrt: false };
    const k = [1, 2, 3, 4, 5, 6];
    const rep: ClassEnumRep = {
      ll: [-1000, -900, -850, -800, -799, -798],
      npar: k.map((x) => 9 * x - 1),
      entropy: [NaN, 0.8, 0.8, 0.8, 0.8, 0.8],
      en: [0, 50, 80, 90, 95, 99],
      converged: k.map(() => 1),
      proper: k.map(() => 1),
      ncs: [NaN, 0, 0, 0, 0.3, 0.4],
      lmr: [NaN, 0, 0, 0, 0.3, 0.4],
      almr: [NaN, 0, 0, 0, 0.3, 0.4],
      vuong: [NaN, 0, 0, 0, 0.3, 0.4],
      blrt: k.map(() => NaN),
    };
    const html = renderToStaticMarkup(
      <ce.View
        result={{ design: d, summaries: [summariseClassEnum(d, 200, [rep])] }}
        options={d}
        current
      />,
    );
    expect(html).toContain('Lowest information criterion');
    expect(html).toContain('first non-significant test');
    expect(html).toContain('Type I error (4 vs 5 classes)');
    expect(html).toContain('Mean relative entropy');
    expect(html).toContain('VLMR (Mplus)');
    expect(html).not.toContain('>BLRT<');
    // BIC: lowest at 4 classes, highlighted
    expect(html).toContain(
      '<td class="">BIC</td><td class="num ">0</td><td class="num ">0</td><td class="num good">100</td>',
    );
  });
});
