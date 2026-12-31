// The mixture card's guided form against the syntax it stands for. Every Mplus mixture example the form can show is
// read into the form and written back: the syntax written must be the same model (the same free parameters and the
// same reported rows, fixed or free, in the same classes) as the example's own syntax. The examples' data are read
// from .cache/mplus (fetched at use; skipped without it); a synthetic dataset covers the form's own cases.

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MPLUS_EXAMPLES } from '../examples/mplus';
import { buildMixture } from './mixtureSyntax';
import {
  emptyGuided,
  explainMixture,
  guidedToSyntax,
  mixtureDiagram,
  NotGuided,
  readGuided,
  syntaxToGuided,
  type GuidedMixture,
} from './mixtureGuided';

const CACHE = new URL('../../.cache/mplus/', import.meta.url);

function readCsv(path: URL) {
  const lines = readFileSync(path, 'utf8').trim().split('\n');
  const names = lines[0].split(',').map((s) => s.trim());
  const cols = names.map(() => [] as number[]);
  for (const line of lines.slice(1))
    line
      .split(',')
      .forEach((v, j) => cols[j].push(v.trim() === '' || v.trim() === '*' ? NaN : Number(v)));
  return { names, cols: cols.map((c) => Float64Array.from(c)) };
}

/** The model a syntax specifies, as the rows it reports and the number of free parameters. */
function modelOf(syntax: string, data: ReturnType<typeof readCsv>) {
  const p = buildMixture(syntax, data, { seed: 1 });
  const rows = p.spec.report
    .map((r) => `${r.lhs} ${r.op} ${r.rhs} @${r.at.join('.')} ${r.fixed ? 'fixed' : 'free'}`)
    .sort();
  return { free: p.spec.theta.length, rows, weight: p.spec.weight ?? null };
}

const mixtures = MPLUS_EXAMPLES.filter((e) => e.panel?.kind === 'mixture');

describe('guided mixture form: the Mplus examples read and written back', () => {
  const shown: string[] = [];
  for (const ex of mixtures) {
    const id = (ex.data as { remote?: { example?: string } }).remote?.example;
    const file = new URL(`ex${id}.csv`, CACHE);
    it.skipIf(!id || !existsSync(file))(`${ex.id}`, () => {
      const data = readCsv(file);
      const syntax = (ex.panel as { syntax: string }).syntax;
      let g: GuidedMixture;
      try {
        g = syntaxToGuided(syntax, data.names).guided;
      } catch (e) {
        // Outside the form (factors, growth, known classes, constraints, …): the reason is a sentence.
        expect(e).toBeInstanceOf(NotGuided);
        expect((e as Error).message.length).toBeGreaterThan(3);
        return;
      }
      shown.push(ex.id);
      const levels = (c: string) =>
        new Set(data.cols[data.names.indexOf(c)].filter(Number.isFinite)).size;
      const written = guidedToSyntax(g, levels);
      expect(modelOf(written, data), written).toEqual(modelOf(syntax, data));
    });
  }
  it.skipIf(!existsSync(new URL('ex7.15.csv', CACHE)))(
    'shows the common mixtures in the form',
    () => {
      // (the loglinear table, LCA with a covariate and a direct effect, mixture regression, two class variables, a known class)
      for (const id of [
        'mplus-ex7.15',
        'mplus-ex7.12',
        'mplus-ex7.1',
        'mplus-ex7.14',
        'mplus-ex7.21',
        'mplus-ex7.17',
        'mplus-ex8.7',
        'mplus-ex7.20',
        'mplus-ex7.26',
        'mplus-ex8.6',
        'mplus-ex8.13part1',
        'mplus-ex8.13part2',
        'mplus-ex8.14',
      ])
        expect(shown, id).toContain(id);
    },
  );
});

const n = 60;
const seq = (f: (i: number) => number) => Float64Array.from({ length: n }, (_, i) => f(i));
const data = {
  names: ['u1', 'u2', 'u3', 'y1', 'y2', 'x', 'w'],
  cols: [
    seq((i) => i % 2),
    seq((i) => (i >> 1) % 2),
    seq((i) => (i % 3 === 0 ? 1 : 0)),
    seq((i) => (i % 7) * 0.9 + (i % 3)),
    seq((i) => (i % 5) * 1.1 - (i % 2)),
    seq((i) => (i % 4) / 2),
    seq((i) => 1 + (i % 3)),
  ],
};

describe('guided mixture form: written syntax', () => {
  it('a latent class analysis with a covariate, a direct effect and class-specific variances', () => {
    const g: GuidedMixture = {
      ...emptyGuided(),
      classes: [{ name: 'c', k: 3 }],
      indicators: [
        { column: 'u1', scale: 'categorical', by: 'c' },
        { column: 'u2', scale: 'categorical', by: 'c' },
        { column: 'y1', scale: 'continuous', by: 'c', varianceBy: 'c' },
      ],
      covariates: [{ classVar: 'c', columns: ['x'] }],
      regressions: [{ outcome: 'u2', predictors: ['x'], by: 'c', varying: [] }],
    };
    const s = guidedToSyntax(g);
    expect(s).toContain('CLASSES = c (3);');
    expect(s).toContain('USEVARIABLES = u1 u2 y1 x;');
    expect(s).toContain('CATEGORICAL = u1 u2;');
    expect(s).toContain('c ON x;');
    expect(s).toContain('u2 ON x;');
    expect(s).toMatch(/%c#3%\ny1;/);
    // read back: the same form
    expect(syntaxToGuided(s, data.names).guided).toEqual(g);
    // and the card fits it: thresholds per class, the variance of y1 per class, x's slope shared
    const p = buildMixture(s, data, { seed: 1 });
    const free = p.spec.report.filter((r) => !r.fixed);
    expect(free.filter((r) => r.lhs === 'y1' && r.op === '~~')).toHaveLength(3);
    expect(free.filter((r) => r.lhs === 'u2' && r.op === '~' && r.rhs === 'x')).toHaveLength(1);
  });

  it('values fixed per class, two class variables and their loglinear association', () => {
    const g: GuidedMixture = {
      ...emptyGuided(),
      classes: [
        { name: 'c1', k: 2 },
        { name: 'c2', k: 2 },
      ],
      indicators: [
        { column: 'u1', scale: 'categorical', by: 'c1', fixed: [15, -15] },
        { column: 'u2', scale: 'categorical', by: 'c2', fixed: [15, -15] },
      ],
      associations: [{ from: 'c1', to: 'c2' }],
      parameterization: 'loglinear',
      weight: 'w',
    };
    const s = guidedToSyntax(g);
    expect(s).toContain('PARAMETERIZATION = LOGLINEAR;');
    expect(s).toContain('FREQWEIGHT = w;');
    expect(s).toContain('c1 WITH c2;');
    expect(s).toMatch(/MODEL c1:\n%c1#1%\n\[u1\$1@15\];\n%c1#2%\n\[u1\$1@-15\];/);
    expect(syntaxToGuided(s, data.names).guided).toEqual(g);
    const p = buildMixture(s, data, { seed: 1 });
    // the class means of c1 and c2 and their association: 3 free parameters
    expect(p.spec.theta).toHaveLength(3);
  });

  it('a mixture regression whose slopes differ between classes', () => {
    const g: GuidedMixture = {
      ...emptyGuided(),
      indicators: [{ column: 'y1', scale: 'continuous', by: 'c' }],
      regressions: [{ outcome: 'y1', predictors: ['x'], by: 'c', varying: ['x'] }],
    };
    const s = guidedToSyntax(g);
    expect(s).toMatch(/%c#1%\ny1 ON x;\n%c#2%\ny1 ON x;/);
    expect(syntaxToGuided(s, data.names).guided).toEqual(g);
  });

  it('a growth mixture and a factor mixture, with what differs between classes', () => {
    const growth: GuidedMixture = {
      ...emptyGuided(),
      // the form lists indicators in the data's column order
      indicators: ['u1', 'y1', 'y2'].map((column) => ({
        column,
        scale: 'continuous' as const,
        by: 'c',
      })),
      latents: [
        {
          kind: 'growth',
          names: ['i', 's'],
          indicators: ['y1', 'y2', 'u1'],
          times: [0, 1, 3],
          by: 'c',
          varianceVaries: true,
        },
      ],
    };
    const s1 = guidedToSyntax(growth);
    expect(s1).toContain('i s | y1@0 y2@1 u1@3;');
    expect(s1).toMatch(/%c#1%\ni s;/);
    expect(syntaxToGuided(s1, data.names).guided).toEqual(growth);
    const p1 = buildMixture(s1, data, { seed: 1 });
    expect(
      p1.spec.report.filter((r) => r.lhs === 'i' && r.op === '~~' && r.rhs === 'i' && !r.fixed),
    ).toHaveLength(2);
    const factor: GuidedMixture = {
      ...emptyGuided(),
      indicators: [
        { column: 'u1', scale: 'categorical', by: 'c' },
        { column: 'y1', scale: 'continuous', by: 'c' },
        { column: 'y2', scale: 'continuous', by: 'c', interceptVaries: true },
      ],
      latents: [
        {
          kind: 'factor',
          names: ['f'],
          indicators: ['y1', 'y2', 'u1'],
          by: 'c',
          loadingsVary: true,
        },
      ],
    };
    const s2 = guidedToSyntax(factor);
    expect(s2).toContain('f BY y1 y2 u1;');
    expect(s2).toMatch(/%c#1%\n\[y2\];\nf BY y1 y2 u1;/);
    expect(syntaxToGuided(s2, data.names).guided).toEqual(factor);
    // read from a project file, and back
    expect(readGuided(JSON.parse(JSON.stringify(factor)))).toEqual(factor);
  });

  it('growth factors on a covariate, a factor on a factor, and no variation within classes', () => {
    const growth: GuidedMixture = {
      ...emptyGuided(),
      indicators: ['u1', 'u2', 'u3'].map((column) => ({
        column,
        scale: 'continuous' as const,
        by: 'c',
      })),
      latents: [
        {
          kind: 'growth',
          names: ['i', 's'],
          indicators: ['u1', 'u2', 'u3'],
          times: [0, 1, 2],
          by: 'c',
          varianceZero: true,
        },
      ],
      covariates: [{ classVar: 'c', columns: ['x'] }],
      regressions: [
        { outcome: 'i', predictors: ['x'], by: 'c', varying: [] },
        { outcome: 's', predictors: ['x'], by: 'c', varying: ['x'] },
      ],
    };
    const s1 = guidedToSyntax(growth);
    expect(s1).toContain('i@0 s@0;\ni WITH s@0;');
    expect(s1).toContain('i ON x;\ns ON x;');
    expect(s1).toMatch(/%c#1%\ns ON x;/);
    // x is a covariate, not an indicator
    expect(s1).toContain('USEVARIABLES = u1 u2 u3 x;');
    expect(syntaxToGuided(s1, data.names).guided).toEqual(growth);
    const p1 = buildMixture(s1, data, { seed: 1 });
    const free = (lhs: string, op: string, rhs: string) =>
      p1.spec.report.filter((r) => r.lhs === lhs && r.op === op && r.rhs === rhs && !r.fixed);
    expect(free('i', '~~', 'i')).toHaveLength(0);
    expect(free('s', '~', 'x')).toHaveLength(2);
    expect(free('i', '~', 'x')).toHaveLength(1);
    // Mplus's own way of writing it reads the same
    const mplus = s1.replace('i ON x;\ns ON x;', 'i s ON x;');
    expect(syntaxToGuided(mplus, data.names).guided).toEqual(growth);
    expect(readGuided(JSON.parse(JSON.stringify(growth)))).toEqual(growth);

    const twoFactors: GuidedMixture = {
      ...emptyGuided(),
      indicators: ['u1', 'u2', 'y1', 'y2'].map((column) => ({
        column,
        scale: 'continuous' as const,
        by: 'c',
      })),
      latents: [
        { kind: 'factor', names: ['f1'], indicators: ['u1', 'u2'], by: 'c' },
        { kind: 'factor', names: ['f2'], indicators: ['y1', 'y2'], by: 'c' },
      ],
      regressions: [{ outcome: 'f2', predictors: ['f1'], by: 'c', varying: ['f1'] }],
    };
    const s2 = guidedToSyntax(twoFactors);
    expect(s2).toContain('f2 ON f1;');
    expect(s2).not.toMatch(/USEVARIABLES = [^;]*f1/);
    expect(syntaxToGuided(s2, data.names).guided).toEqual(twoFactors);
  });

  it('latent transitions: the same measurement at each occasion, transitions and covariate effects that differ', () => {
    const g: GuidedMixture = {
      ...emptyGuided(),
      classes: [
        { name: 'cg', k: 2, known: { column: 'u3', values: [0, 1] } },
        { name: 'c1', k: 2 },
        { name: 'c2', k: 2, sameAs: 'c1' },
      ],
      indicators: [
        { column: 'u1', scale: 'categorical', by: 'c1' },
        { column: 'u2', scale: 'categorical', by: 'c2' },
        { column: 'y1', scale: 'continuous', by: 'c1' },
        { column: 'y2', scale: 'continuous', by: 'c2' },
      ],
      covariates: [
        { classVar: 'c1', columns: ['x'] },
        { classVar: 'c2', columns: ['x'], by: 'c1' },
      ],
      associations: [
        { from: 'cg', to: 'c1' },
        { from: 'c1', to: 'c2', by: 'cg' },
      ],
    };
    const s = guidedToSyntax(g);
    expect(s).toContain('%OVERALL%\nc1 ON x;\nc1 ON cg;\nMODEL cg:');
    expect(s).toContain('MODEL cg:\n%cg#1%\nc2 ON c1;\n%cg#2%\nc2 ON c1;');
    expect(s).toContain(
      'MODEL c1:\n%c1#1%\n[u1$1] (1);\n[y1] (2);\nc2 ON x;\n%c1#2%\n[u1$1] (3);\n[y1] (4);',
    );
    expect(s).toContain(
      'MODEL c2:\n%c2#1%\n[u2$1] (1);\n[y2] (2);\n%c2#2%\n[u2$1] (3);\n[y2] (4);',
    );
    expect(syntaxToGuided(s, data.names).guided).toEqual(g);
    expect(readGuided(JSON.parse(JSON.stringify(g)))).toEqual(g);
    // the same measurement: c2's two thresholds and two means are c1's
    const free = (m: GuidedMixture) =>
      buildMixture(guidedToSyntax(m), data, { seed: 1 }).spec.theta.length;
    const freely = {
      ...g,
      classes: g.classes.map((c) => ({
        name: c.name,
        k: c.k,
        ...(c.known ? { known: c.known } : {}),
      })),
    };
    expect(free(freely) - free(g)).toBe(4);
    const text = explainMixture(buildMixture(s, data, { seed: 1 })).join(' ');
    expect(text).toContain(
      'c2 is measured like c1: u2 and y2 have the same means or thresholds as u1 and y1, class by class',
    );
    expect(text).toContain('c2 on c1 (differing by cg)');
    expect(text).toContain(
      'Class membership of c2 predicted by x (multinomial logit against the last class); the effects differ between the classes of c1.',
    );
    // labels that are not the same measurement at each occasion stay syntax
    const odd = s.replace('[y2] (4);', '[y2] (2);');
    expect(() => syntaxToGuided(odd, data.names)).toThrow(/equality labels/);
  });

  it('says what the form cannot show', () => {
    const not = (s: string) => () => syntaxToGuided(s, data.names);
    expect(not('CLASSES = c (2); MODEL: %OVERALL% f BY y1 y2; f@1;')).toThrow(NotGuided);
    expect(not('CLASSES = c (2); MODEL: %OVERALL% f BY y1 y2; f WITH x;')).toThrow(NotGuided);
    expect(not('CLASSES = c (2); ALGORITHM = INTEGRATION;')).toThrow(/ALGORITHM/);
    expect(not('CLASSES = c (2); KNOWNCLASS = c (x = 0 x = 1 x = 2);')).toThrow(/KNOWNCLASS/);
    expect(not('CLASSES = c (2); MODEL: MODEL CONSTRAINT: new(a);')).toThrow(/CONSTRAINT/);
    expect(not('CLASSES = c (2); MODEL: %OVERALL% y1 ON zz;')).toThrow(/zz/);
  });
});

describe('guided mixture form: the model in words and as a diagram', () => {
  it('names growth factors with their time scores, and a variance fixed at 0', () => {
    const lcga = [
      'CLASSES = c (2);',
      'USEVARIABLES = u1 u2 u3 x;',
      'MODEL:',
      '%OVERALL%',
      'i s | u1@0 u2@1 u3@3;',
      'i@0 s@0;',
      'i WITH s@0;',
      'i s ON x;',
    ].join('\n');
    const p = buildMixture(lcga, data, { seed: 1 });
    const text = explainMixture(p).join(' ');
    expect(text).toContain(
      'Growth factors i and s of the repeated measures u1, u2 and u3 at times 0, 1 and 3.',
    );
    expect(text).toContain(
      'The variances of i and s are fixed at 0: no variation within a class, the classes differ only in their means (latent class growth analysis).',
    );
    expect(text).not.toContain('Factor i');
    // (a covariance fixed at 0 is no two-headed arrow)
    const d = mixtureDiagram(p);
    expect(d.edges.some((e) => e.kind === 'with')).toBe(false);
    expect(d.edges).toContainEqual({ from: 'x', to: 's', kind: 'arrow' });
    const f0 = buildMixture(
      'CLASSES = c (2);\nUSEVARIABLES = y1 y2 u1;\nMODEL:\n%OVERALL%\nf BY y1 y2 u1;\nf@0;',
      data,
      { seed: 1 },
    );
    const t0 = explainMixture(f0).join(' ');
    expect(t0).toContain('The variance of f is fixed at 0: no variation within a class');
    expect(t0).toContain('The mean of f is fixed at 0 in c#2.');
  });

  const ex715 = [
    'FREQWEIGHT = w;',
    'USEVARIABLES = u1 u2 u3;',
    'CATEGORICAL = u1-u3;',
    'CLASSES = c1 (2) c2 (2) c3 (2);',
    'PARAMETERIZATION = LOGLINEAR;',
    'MODEL:',
    '%OVERALL%',
    'c1 WITH c3;',
    'c2 WITH c3;',
    'MODEL c1:',
    '%c1#1%',
    '[u1$1@15];',
    '%c1#2%',
    '[u1$1@-15];',
    'MODEL c2:',
    '%c2#1%',
    '[u2$1@15];',
    '%c2#2%',
    '[u2$1@-15];',
    'MODEL c3:',
    '%c3#1%',
    '[u3$1@15];',
    '%c3#2%',
    '[u3$1@-15];',
  ].join('\n');

  it('explains the loglinear three-way table in words', () => {
    const text = explainMixture(buildMixture(ex715, data, { seed: 1 })).join('\n');
    expect(text).toContain(
      'c1 with 2 classes, c2 with 2 classes and c3 with 2 classes; 8 joint classes',
    );
    expect(text).toContain('u1, u2 and u3 (binary / ordinal)');
    expect(text).toContain('c1 with c3 and c2 with c3 (loglinear)');
    expect(text).toContain('u1$1 fixed at 15 in c1#1 and -15 in c1#2');
    expect(text).toContain('the class is the observed category itself');
    expect(text).toContain('5 free parameters');
    expect(text).toContain('frequency weight w');
  });

  it('draws class variables pointing at their items and the associations between them', () => {
    const d = mixtureDiagram(buildMixture(ex715, data, { seed: 1 }));
    expect(d.nodes.filter((x) => x.kind === 'class').map((x) => x.id)).toEqual(['c1', 'c2', 'c3']);
    expect(d.edges).toContainEqual({ from: 'c1', to: 'u1', kind: 'arrow' });
    expect(d.edges).toContainEqual({ from: 'c3', to: 'u3', kind: 'arrow' });
    expect(d.edges.filter((e) => e.kind === 'with')).toHaveLength(2);
  });

  it('in a factor mixture, points the class at the factor, not at the items', () => {
    const s =
      'CLASSES = c (2); USEVARIABLES = y1 y2 u1;\nMODEL:\n%OVERALL%\nf BY y1 y2 u1;\n%c#1%\n[f];';
    const d = mixtureDiagram(buildMixture(s, data, { seed: 1 }));
    expect(d.edges).toContainEqual({ from: 'c', to: 'f', kind: 'arrow' });
    expect(d.edges).toContainEqual({ from: 'f', to: 'y1', kind: 'arrow' });
    expect(d.edges.filter((e) => e.from === 'c' && e.to !== 'f')).toEqual([]);
  });

  it('draws covariates, direct effects and class-specific slopes', () => {
    const s =
      'CLASSES = c (2); CATEGORICAL = u1-u3; USEVARIABLES = u1 u2 u3 x;\nMODEL:\n%OVERALL%\nc ON x;\nu3 ON x;';
    const d = mixtureDiagram(buildMixture(s, data, { seed: 1 }));
    expect(d.edges).toContainEqual({ from: 'x', to: 'c', kind: 'arrow' });
    expect(d.edges).toContainEqual({ from: 'x', to: 'u3', kind: 'arrow' });
    expect(d.nodes.find((x) => x.id === 'x')?.role).toBe('covariate');
  });
});
