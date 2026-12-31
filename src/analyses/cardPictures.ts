// The Model tab's diagrams of the cards that define their own model (not the canvas's): each card's model written as
// the lavaan lines it fits (drawn by lavaanPicture: factors as ellipses, observed variables as boxes, fixed values
// on the arrows), with the variables that are neither, such as a twin model's A, C and E or a latent class
// variable, as circles; and a description in words. null when the options do not define a model yet.

import { lavaanPicture, type LavaanPicture } from './lavaanPicture';
import type { PictureEdge, PicturePanel } from './pathPicture';

export type CardPicture = LavaanPicture;

const list = (xs: string[]) =>
  xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** At most this many waves are drawn (a model over more is described, drawn over its first waves). */
export const MAX_DRAWN_WAVES = 6;

/** The panels of the lavaan lines, with the given nodes drawn as circles (not factors or boxes). */
function drawn(lines: string[], circles: string[] = [], title = 'Model'): PicturePanel[] {
  const pic = lavaanPicture(lines.join('\n'), { title });
  const round = new Set(circles);
  return pic.panels.map((p) => ({
    ...p,
    nodes: p.nodes.map((n) => (round.has(n.id) ? { ...n, kind: 'random' as const } : n)),
  }));
}

/** Adds nodes (circles) and edges that lavaan's syntax cannot say (a latent class variable's arrows). */
function addTo(
  panel: PicturePanel,
  circles: { id: string; label?: string }[],
  edges: PictureEdge[],
) {
  return {
    ...panel,
    nodes: [...panel.nodes, ...circles.map((c) => ({ ...c, kind: 'random' as const }))],
    edges: [...panel.edges, ...edges],
  };
}

/** Puts every node on its grid place; a panel with a node `where` has no place for is left to the automatic layout. */
function place(
  panel: PicturePanel,
  where: (id: string) => { col: number; row: number } | undefined,
): PicturePanel {
  const at = panel.nodes.map((n) => where(n.id));
  if (at.some((a) => !a)) return panel;
  return { ...panel, nodes: panel.nodes.map((n, i) => ({ ...n, at: at[i] })) };
}

// ---------------------------------------------------------------- twin models

export interface TwinPictureInput {
  traits: { name: string; twin1: string; twin2: string }[];
  model: 'ACE' | 'ADE';
  covariates: string[];
}

/** The classical twin model of the first trait: A, C (or D) and E of each twin, A and C correlated across twins. */
export function twinPicture(o: TwinPictureInput): CardPicture | null {
  const t = o.traits.find((x) => x.twin1 && x.twin2);
  if (!t) return null;
  const second = o.model === 'ADE' ? 'D' : 'C';
  const parts = ['A', second, 'E'];
  const lines = [
    ...parts.flatMap((p) => [`${p}1 =~ ${t.twin1}`, `${p}2 =~ ${t.twin2}`]),
    `A1 ~~ ${'rA'}*A2`,
    `${second}1 ~~ r${second}*${second}2`,
  ];
  const ids = parts.flatMap((p) => [`${p}1`, `${p}2`]);
  // (twin 1's components above, twin 2's below in mirror order: the correlations nest on the left)
  const rowOf: Record<string, number> = {
    [`A1`]: 0,
    [`${second}1`]: 1,
    E1: 2,
    E2: 4,
    [`${second}2`]: 5,
    A2: 6,
  };
  const grid = (id: string) => {
    if (id in rowOf) return { col: 0, row: rowOf[id] };
    if (id === t.twin1) return { col: 1.4, row: 1 };
    if (id === t.twin2) return { col: 1.4, row: 5 };
    return undefined;
  };
  const panels = drawn(lines, ids, 'Twin pair')
    .map((p) => ({
      ...p,
      edges: p.edges.map((e) => {
        if (e.kind !== 'with') return e;
        if (e.from.startsWith('A')) return { ...e, value: 'MZ 1, DZ .5' };
        return { ...e, value: second === 'D' ? 'MZ 1, DZ .25' : '1' };
      }),
    }))
    .map((p) => place(p, grid));
  const sentences = [
    `${t.twin1} and ${t.twin2}: the trait ${t.name} in twin 1 and twin 2 of each pair.`,
    `A: additive genetic effects, correlated 1 in identical (MZ) and .5 in fraternal (DZ) twins. ${
      second === 'C'
        ? 'C: the shared environment, correlated 1 in both kinds of pair.'
        : 'D: dominance genetic effects, correlated 1 in MZ and .25 in DZ twins.'
    } E: the unique environment (and measurement error), uncorrelated between twins.`,
    `The paths from A, ${second} and E are the same in both twins and both kinds of pair; their squares are the shares of the variance.`,
    ...(o.traits.length > 1
      ? [
          `With ${plural(o.traits.length, 'trait')} (${list(o.traits.map((x) => x.name))}) the components are Cholesky decompositions across traits; the diagram shows the first trait.`,
        ]
      : []),
    ...(o.covariates.length ? [`The means are regressed on ${list(o.covariates)}.`] : []),
  ];
  return { panels, sentences };
}

// ---------------------------------------------------------------- RI-CLPM

export interface RiclpmPictureInput {
  x: string[];
  y: string[];
  equal: boolean;
  between?: 'intercepts' | 'growth';
  indicators?: number;
}

/** The random-intercept cross-lagged panel model (Hamaker et al. 2015), or its version with growth factors. */
export function riclpmPicture(o: RiclpmPictureInput): CardPicture | null {
  const k = Math.max(1, o.indicators ?? 1);
  const T = Math.min(o.x.length, o.y.length) / k;
  if (T < 2 || !Number.isInteger(T)) return null;
  const waves = Math.min(T, MAX_DRAWN_WAVES);
  // (one score per wave: with several indicators per wave, their first)
  const xw = Array.from({ length: waves }, (_, t) => o.x[t * k]);
  const yw = Array.from({ length: waves }, (_, t) => o.y[t * k]);
  const growth = o.between === 'growth';
  const within = (v: 'x' | 'y', t: number) => `w${v}${t + 1}`;
  const lines = [
    ...(growth
      ? [
          `ix =~ ${xw.map((v) => `1*${v}`).join(' + ')}`,
          `sx =~ ${xw.map((v, t) => `${t}*${v}`).join(' + ')}`,
          `iy =~ ${yw.map((v) => `1*${v}`).join(' + ')}`,
          `sy =~ ${yw.map((v, t) => `${t}*${v}`).join(' + ')}`,
        ]
      : [
          `RIx =~ ${xw.map((v) => `1*${v}`).join(' + ')}`,
          `RIy =~ ${yw.map((v) => `1*${v}`).join(' + ')}`,
        ]),
    ...xw.map((v, t) => `${within('x', t)} =~ 1*${v}`),
    ...yw.map((v, t) => `${within('y', t)} =~ 1*${v}`),
    ...xw.slice(1).flatMap((_, s) => {
      const t = s + 1;
      const lab = o.equal ? ['a*', 'b*', 'c*', 'd*'] : ['', '', '', ''];
      return [
        `${within('x', t)} ~ ${lab[0]}${within('x', t - 1)} + ${lab[1]}${within('y', t - 1)}`,
        `${within('y', t)} ~ ${lab[2]}${within('y', t - 1)} + ${lab[3]}${within('x', t - 1)}`,
      ];
    }),
    `${within('x', 0)} ~~ ${within('y', 0)}`,
    ...(growth ? [] : ['RIx ~~ RIy']),
  ];
  // (waves as columns; rows: between part of x, x, its within part, y's within part, y, between part of y)
  const mid = (waves - 1) / 2;
  const between: Record<string, { col: number; row: number }> = growth
    ? {
        ix: { col: mid - 0.6, row: 0 },
        sx: { col: mid + 0.6, row: 0 },
        iy: { col: mid - 0.6, row: 5 },
        sy: { col: mid + 0.6, row: 5 },
      }
    : { RIx: { col: -0.8, row: 0 }, RIy: { col: -0.8, row: 5 } };
  const grid = (id: string) => {
    if (between[id]) return between[id];
    const t = xw.indexOf(id);
    if (t >= 0) return { col: t, row: 1 };
    const u = yw.indexOf(id);
    if (u >= 0) return { col: u, row: 4 };
    const w = /^w([xy])(\d+)$/.exec(id);
    if (w) return { col: Number(w[2]) - 1, row: w[1] === 'x' ? 2 : 3 };
    return undefined;
  };
  const panels = drawn(lines, [], 'Between and within').map((p) => place(p, grid));
  const sentences = [
    growth
      ? `Between persons: growth factors ix, sx (for ${list(xw)}) and iy, sy (for ${list(yw)}): each person’s own trajectory (the latent curve model with structured residuals).`
      : `Between persons: the random intercepts RIx and RIy (loadings 1 on every wave): each person’s stable level, allowed to correlate.`,
    `Within persons: wx and wy are the deviations from those levels at each wave; each wave’s deviation is regressed on the previous wave’s deviations of both variables: autoregressive (wx → wx, wy → wy) and cross-lagged (wy → wx, wx → wy) paths.`,
    o.equal
      ? 'The autoregressive and cross-lagged paths are held equal over waves (labels a–d).'
      : 'The autoregressive and cross-lagged paths are free at each wave.',
    'The first wave’s deviations covary, and later waves’ residuals covary within each wave.',
    ...(T > waves ? [`${T} waves; the diagram shows the first ${waves}.`] : []),
    ...(k > 1
      ? [`${k} indicators per wave: a factor per wave (drawn here by its first indicator).`]
      : []),
  ];
  return { panels, sentences };
}

// ---------------------------------------------------------------- growth mixture

export interface GmmPictureInput {
  format: 'wide' | 'long';
  measures: string[];
  times: number[];
  outcome: string;
  shape: 'linear' | 'quadratic' | string;
  covariates: string[];
  membership?: string[];
  to: number;
}

/** Growth factors of the repeated measures with a latent class variable c pointing at them (their means by class). */
export function gmmPicture(o: GmmPictureInput): CardPicture | null {
  const quadratic = o.shape === 'quadratic';
  const factors = ['i', 's', ...(quadratic ? ['q'] : [])];
  let y: string[];
  let times: number[];
  if (o.format === 'wide') {
    if (o.measures.length < 2) return null;
    y = o.measures.slice(0, MAX_DRAWN_WAVES);
    times = (o.times.length ? o.times : o.measures.map((_, t) => t)).slice(0, y.length);
  } else {
    if (!o.outcome) return null;
    y = ['occasion_1', 'occasion_2', 'occasion_3'];
    times = [0, 1, 2];
  }
  const fmtT = (v: number) => String(Math.round(v * 1000) / 1000);
  const lines = [
    `i =~ ${y.map((v) => `1*${v}`).join(' + ')}`,
    `s =~ ${y.map((v, t) => `${fmtT(times[t])}*${v}`).join(' + ')}`,
    ...(quadratic ? [`q =~ ${y.map((v, t) => `${fmtT(times[t] ** 2)}*${v}`).join(' + ')}`] : []),
    ...(o.covariates.length ? [`${factors.join(' + ')} ~ ${o.covariates.join(' + ')}`] : []),
  ];
  const [drawnPanel] = drawn(lines, [], 'Growth mixture');
  // (long data: the outcome at three occasions stands for all of them)
  const panel =
    o.format === 'wide'
      ? drawnPanel
      : {
          ...drawnPanel,
          nodes: drawnPanel.nodes.map((n) =>
            n.id.startsWith('occasion_')
              ? { ...n, label: `${o.outcome}, occasion ${n.id.slice(9)}` }
              : n,
          ),
        };
  const membership = o.membership ?? [];
  const center = (y.length - 1) / 2;
  const fx = (k: number) => center + (k - (factors.length - 1) / 2) * 1.2;
  const grid = (id: string) => {
    const t = y.indexOf(id);
    if (t >= 0) return { col: t, row: 0 };
    const k = factors.indexOf(id);
    if (k >= 0) return { col: fx(k), row: 1 };
    if (id === 'c') return { col: center, row: 2.2 };
    const m = membership.indexOf(id);
    if (m >= 0) return { col: center + (m - (membership.length - 1) / 2) * 1.2, row: 3.4 };
    const v = o.covariates.indexOf(id);
    if (v >= 0) return { col: center + 1.6 + v * 1.2, row: 2.2 };
    return undefined;
  };
  const withClass = addTo(
    panel,
    [{ id: 'c', label: 'c (class)' }],
    [
      ...factors.map((f) => ({ from: 'c', to: f, kind: 'arrow' as const })),
      ...membership.map((m) => ({ from: m, to: 'c', kind: 'arrow' as const })),
    ],
  );
  if (membership.length)
    withClass.nodes.push(
      ...membership
        .filter((m) => !withClass.nodes.some((n) => n.id === m))
        .map((m) => ({ id: m, kind: 'observed' as const })),
    );
  const sentences = [
    `${list(factors)}: growth factors of ${o.format === 'wide' ? list(o.measures) : `${o.outcome} over its occasions`}${
      o.format === 'wide' ? `, at times ${times.map(fmtT).join(', ')}` : ''
    }.`,
    `c: a latent class variable (1 to ${o.to} classes are fitted): each class has its own mean trajectory (the arrows from c), and people belong to the classes with posterior probabilities.`,
    ...(o.covariates.length ? [`The growth factors are regressed on ${list(o.covariates)}.`] : []),
    ...(membership.length
      ? [`Class membership is predicted by ${list(membership)} (multinomial logit).`]
      : []),
    ...(o.format === 'wide' && o.measures.length > y.length
      ? [`${o.measures.length} occasions; the diagram shows the first ${y.length}.`]
      : []),
  ];
  return { panels: [place(withClass, grid)], sentences };
}

// ---------------------------------------------------------------- latent change score

export interface LcsPictureInput {
  x: string[];
  y: string[];
  modelX: { constant: boolean; proportional: boolean; autoregressive: boolean };
  modelY: { constant: boolean; proportional: boolean; autoregressive: boolean };
  coupling: { deltaXY: boolean; deltaYX: boolean; xiXY: boolean; xiYX: boolean };
}

/** The lines of R/longitudinal.R's ps_lcs_uni_lines for one variable, with its own column names. */
function lcsLines(cols: string[], v: string, m: LcsPictureInput['modelX'], g: string) {
  const T = cols.length;
  const lv = (i: number) => `l${v}${i}`;
  const d = (i: number) => `d${v}${i}`;
  const t2 = Array.from({ length: T - 1 }, (_, i) => i + 2);
  const t3 = t2.slice(1);
  return [
    ...cols.map((c, i) => `${lv(i + 1)} =~ 1*${c}`),
    ...t2.map((i) => `${lv(i)} ~ 1*${lv(i - 1)}`),
    ...t2.map((i) => `${d(i)} =~ 1*${lv(i)}`),
    ...(m.constant
      ? [`${g}2 =~ ${t2.map((i) => `1*${d(i)}`).join(' + ')}`, `${g}2 ~~ ${lv(1)}`]
      : []),
    ...(m.proportional ? t2.map((i) => `${d(i)} ~ beta_${v}*${lv(i - 1)}`) : []),
    ...(m.autoregressive ? t3.map((i) => `${d(i)} ~ phi_${v}*${d(i - 1)}`) : []),
  ];
}

/** The univariate or bivariate dual change score model (McArdle 2009), as the card fits it. */
export function lcsPicture(o: LcsPictureInput): CardPicture | null {
  if (o.x.length < 2) return null;
  const T = Math.min(o.x.length, MAX_DRAWN_WAVES);
  const bi = o.y.length >= 2;
  const xs = o.x.slice(0, T);
  const ys = bi ? o.y.slice(0, Math.min(o.y.length, T)) : [];
  const t2 = Array.from(
    { length: Math.min(xs.length, ys.length || xs.length) - 1 },
    (_, i) => i + 2,
  );
  const t3 = t2.slice(1);
  const c = o.coupling;
  const lines = [
    ...lcsLines(xs, 'x', o.modelX, 'g'),
    ...(bi
      ? [
          ...lcsLines(ys, 'y', o.modelY, 'j'),
          'lx1 ~~ ly1',
          ...(c.deltaXY ? t2.map((i) => `dx${i} ~ delta_xy*ly${i - 1}`) : []),
          ...(c.deltaYX ? t2.map((i) => `dy${i} ~ delta_yx*lx${i - 1}`) : []),
          ...(c.xiXY ? t3.map((i) => `dx${i} ~ xi_xy*dy${i - 1}`) : []),
          ...(c.xiYX ? t3.map((i) => `dy${i} ~ xi_yx*dx${i - 1}`) : []),
        ]
      : []),
  ];
  // (waves as columns; x: its scores on top, true scores, changes, the constant change below; y mirrored under it)
  const T2 = Math.max(xs.length, ys.length);
  const gridOf =
    (cols: string[], v: string, g: string, rows: [number, number, number, number]) =>
    (id: string) => {
      const t = cols.indexOf(id);
      if (t >= 0) return { col: t, row: rows[0] };
      const m = new RegExp(`^([ld])${v}(\\d+)$`).exec(id);
      if (m) return { col: Number(m[2]) - 1, row: m[1] === 'l' ? rows[1] : rows[2] };
      if (id === `${g}2`) return { col: (T2 - 1) / 2 + 0.5, row: rows[3] };
      return undefined;
    };
  const gx = gridOf(xs, 'x', 'g', [0, 1, 2, 3]);
  const gy = gridOf(ys, 'y', 'j', [7, 6, 5, 4]);
  const panels = drawn(lines, [], bi ? 'Bivariate change' : 'Change').map((p) =>
    place(p, (id) => gx(id) ?? gy(id)),
  );
  const comp = (m: LcsPictureInput['modelX'], v: string, g: string) =>
    [
      m.constant && `constant change (${g}2: one factor loading 1 on every change of ${v})`,
      m.proportional &&
        `proportional change (beta: each change of ${v} on the previous true score)`,
      m.autoregressive &&
        `autoregression of the changes (phi: each change of ${v} on the previous change)`,
    ].filter((s): s is string => !!s);
  const cx = comp(o.modelX, 'x', 'g');
  const cy = bi ? comp(o.modelY, 'y', 'j') : [];
  const couplings = bi
    ? [
        c.deltaXY && 'the change in x on the previous true score of y (delta)',
        c.deltaYX && 'the change in y on the previous true score of x (delta)',
        c.xiXY && 'the change in x on the previous change in y (xi)',
        c.xiYX && 'the change in y on the previous change in x (xi)',
      ].filter((s): s is string => !!s)
    : [];
  const sentences = [
    `lx1 … lx${xs.length}: the true scores of ${list(o.x)} (x)${bi ? `, ly1 … ly${ys.length}: of ${list(o.y)} (y)` : ''}; each true score is the previous one (path 1) plus a latent change d.`,
    cx.length ? `Change in x: ${list(cx)}.` : 'Change in x: no change components chosen.',
    ...(bi
      ? [cy.length ? `Change in y: ${list(cy)}.` : 'Change in y: no change components chosen.']
      : []),
    ...(couplings.length ? [`Coupling: ${list(couplings)}.`] : []),
    'The observed scores’ residual variances are equal over time; the parameters with one label (beta, phi, delta, xi) are equal over waves.',
    ...(o.x.length > xs.length
      ? [`${o.x.length} waves; the diagram shows the first ${xs.length}.`]
      : []),
  ];
  return { panels, sentences };
}

// ---------------------------------------------------------------- dynamic panel model

export interface DpmPictureInput {
  y: string[];
  x: { waves: string[]; predetermined: boolean }[];
  constant: string[];
}

/** The ML-SEM dynamic panel model with fixed effects (Allison, Williams & Moral-Benito 2017). */
export function dpmPicture(o: DpmPictureInput): CardPicture | null {
  if (o.y.length < 3) return null;
  const T = Math.min(o.y.length, MAX_DRAWN_WAVES);
  const y = o.y.slice(0, T);
  const xs = o.x.filter((p) => p.waves.length >= T - 1);
  const lines = [
    `alpha =~ ${y
      .slice(1)
      .map((v) => `1*${v}`)
      .join(' + ')}`,
    ...y.slice(1).map((v, s) => {
      const t = s + 1;
      const rhs = [
        `rho*${y[t - 1]}`,
        ...xs.map((p, k) => `b${k + 1}*${p.waves[t - 1]}`),
        ...o.constant,
      ];
      return `${v} ~ ${rhs.join(' + ')}`;
    }),
    `alpha ~~ ${y[0]}`,
    ...xs.flatMap((p) => p.waves.slice(0, T - 1).map((w) => `alpha ~~ ${w}`)),
  ];
  // (waves as columns: the predictors' waves above the outcome's, the fixed effect under them)
  const grid = (id: string) => {
    const t = y.indexOf(id);
    if (t >= 0) return { col: t, row: 1 + xs.length };
    for (let k = 0; k < xs.length; k++) {
      const w = xs[k].waves.indexOf(id);
      if (w >= 0) return { col: w, row: k };
    }
    if (id === 'alpha') return { col: (T - 1) / 2 + 0.5, row: 2.2 + xs.length };
    const c = o.constant.indexOf(id);
    if (c >= 0) return { col: c, row: 3.4 + xs.length };
    return undefined;
  };
  const panels = drawn(lines, [], 'Dynamic panel').map((p) => place(p, grid));
  const sentences = [
    `${list(o.y)}: the outcome at each wave, regressed on its own previous wave (rho)${
      xs.length ? ` and on the previous wave of ${list(o.x.map((p) => p.waves[0]))} …` : ''
    }; the coefficients are equal over waves.`,
    'alpha: the fixed effect (loadings 1 on waves 2 to T), free to covary with the first wave of the outcome and with every lagged predictor: it absorbs everything stable about a person.',
    ...(o.constant.length ? [`Time-invariant predictors: ${list(o.constant)}.`] : []),
    ...(o.x.some((p) => p.predetermined)
      ? [
          'A predetermined predictor may respond to earlier outcomes: its later waves covary with the outcome’s earlier errors.',
        ]
      : []),
    ...(o.y.length > T ? [`${o.y.length} waves; the diagram shows the first ${T}.`] : []),
  ];
  return { panels, sentences };
}

// ---------------------------------------------------------------- MTMM

export interface MtmmPictureInput {
  traits: string[];
  methods: { name: string; indicators: string[] }[];
  reference: string;
}

/** Trait factors and method factors over the trait-by-method measures (CT-CM, and CT-C(M−1) without the reference). */
export function mtmmPicture(o: MtmmPictureInput): CardPicture | null {
  const methods = o.methods.filter(
    (m) => m.indicators.length === o.traits.length && m.indicators.every(Boolean),
  );
  if (o.traits.length < 2 || methods.length < 2) return null;
  const safe = (s: string) => s.replace(/\W+/g, '_') || 'F';
  const traitLines = o.traits.map(
    (t, i) => `T_${safe(t)} =~ ${methods.map((m) => m.indicators[i]).join(' + ')}`,
  );
  const methodLines = methods
    .filter((m) => m.name !== o.reference)
    .map((m) => `M_${safe(m.name)} =~ ${m.indicators.join(' + ')}`);
  // (measures in the middle grouped by trait, each trait factor beside its group on the right,
  //  method factors spread down the left)
  const M = methods.length;
  const K = o.traits.length;
  const factorMethods = methods.filter((m) => m.name !== o.reference);
  const span = M * K - 1;
  const grid = (id: string) => {
    for (let m = 0; m < M; m++) {
      const i = methods[m].indicators.indexOf(id);
      if (i >= 0) return { col: 1.3, row: i * M + m };
    }
    const f = factorMethods.findIndex((m) => id === `M_${safe(m.name)}`);
    if (f >= 0) {
      const row = factorMethods.length > 1 ? (f * span) / (factorMethods.length - 1) : span / 2;
      return { col: 0, row };
    }
    const t = o.traits.findIndex((x) => id === `T_${safe(x)}`);
    if (t >= 0) return { col: 2.6, row: t * M + (M - 1) / 2 };
    return undefined;
  };
  const panels = drawn([...methodLines, ...traitLines], [], 'Traits and methods').map((p) =>
    place(p, grid),
  );
  const sentences = [
    `Trait factors (${list(o.traits)}): each loads on its trait’s measure by every method.`,
    `Method factors (${list(methods.map((m) => m.name))}): each loads on all measures by that method. The card fits the trait-only, correlated-trait correlated-method (CT-CM), correlated uniqueness and CT-C(M−1) models and compares them; the diagram shows the method factors of CT-C(M−1)${
      o.reference ? `, with ${o.reference} the reference method (no method factor)` : ''
    }.`,
    'The trait factors correlate with each other; the method factors with each other, not with the traits.',
  ];
  return { panels, sentences };
}

// ---------------------------------------------------------------- latent classes and traits

/** A latent class variable c pointing at each item (latent class or profile analysis). */
export function lcaPicture(o: {
  items: string[];
  from: number;
  to: number;
  model?: string;
}): CardPicture | null {
  if (o.items.length < 2) return null;
  const panel: PicturePanel = {
    title: 'Latent classes',
    nodes: [
      { id: 'c', label: 'c (class)', kind: 'random' },
      ...o.items.map((v) => ({ id: v, kind: 'observed' as const })),
    ],
    edges: o.items.map((v) => ({ from: 'c', to: v, kind: 'arrow' as const })),
  };
  const profile = o.model === 'lpa' || o.model === 'profile';
  const range = o.from === o.to ? `${o.from}` : `${o.from} to ${o.to}`;
  return {
    panels: [panel],
    sentences: [
      `c: a latent class variable with ${range} classes; each class has its own ${
        profile ? 'item means (and variances)' : 'probabilities of each item’s categories'
      }.`,
      'Within a class the items are independent (local independence): the classes explain all their association.',
    ],
  };
}

/** One latent trait θ with a loading (discrimination) on each item. */
export function irtPicture(o: { items: string[]; model: string }): CardPicture | null {
  if (o.items.length < 2) return null;
  const fixed = o.model === 'rasch';
  const lines = [`theta =~ ${o.items.map((v) => (fixed ? `a*${v}` : v)).join(' + ')}`];
  const panels = drawn(lines, [], 'Latent trait');
  return {
    panels,
    sentences: [
      `θ: one latent trait (standard normal); each item’s probability of answering higher depends on θ through the item’s discrimination (the arrow) and its difficulty or thresholds (${o.model}).`,
      fixed
        ? 'Rasch: one discrimination for every item (equal arrows).'
        : 'Each item has its own discrimination.',
    ],
  };
}

// ---------------------------------------------------------------- MNLFA

export interface MnlfaPictureInput {
  items: string[];
  covariates: string[];
  intercept: string[];
  slope: string[];
  mean: string[];
  sd: string[];
}

/** A factor of binary items, with covariates moderating its mean, its SD and the items' intercepts and slopes. */
export function mnlfaPicture(o: MnlfaPictureInput): CardPicture | null {
  if (o.items.length < 2) return null;
  const lines = [
    `eta =~ ${o.items.join(' + ')}`,
    ...(o.mean.length ? [`eta ~ ${o.mean.join(' + ')}`] : []),
  ];
  const [panel] = drawn(lines, [], 'Moderated factor');
  const extra: PictureEdge[] = [];
  const moderators = [...new Set([...o.intercept, ...o.slope, ...o.sd])].filter(
    (c) => !o.mean.includes(c),
  );
  for (const c of o.intercept)
    for (const item of o.items) extra.push({ from: c, to: item, kind: 'arrow' });
  const nodes = moderators
    .filter((c) => !panel.nodes.some((n) => n.id === c))
    .map((c) => ({ id: c, kind: 'observed' as const }));
  const out = { ...panel, nodes: [...panel.nodes, ...nodes], edges: [...panel.edges, ...extra] };
  const sentences = [
    `eta: one factor of ${list(o.items)}.`,
    o.mean.length
      ? `The factor mean depends on ${list(o.mean)} (arrows into eta).`
      : 'The factor mean does not depend on the covariates.',
    o.sd.length
      ? `The factor’s log SD depends on ${list(o.sd)}.`
      : 'The factor SD does not depend on the covariates.',
    o.intercept.length
      ? `Item intercepts depend on ${list(o.intercept)} (uniform DIF: arrows into the items).`
      : 'No intercept moderation.',
    o.slope.length
      ? `Item slopes depend on ${list(o.slope)} (non-uniform DIF: the loadings change with them; not drawn).`
      : 'No slope moderation.',
  ];
  return { panels: [out], sentences };
}

// ---------------------------------------------------------------- canonical correlation

/** The first pair of canonical variates: set 1 forms U, set 2 forms V, U and V correlated. */
export function cancorrPicture(o: { set1: string[]; set2: string[] }): CardPicture | null {
  if (!o.set1.length || !o.set2.length) return null;
  const panel: PicturePanel = {
    title: 'Canonical variates',
    nodes: [
      ...o.set1.map((v) => ({ id: v, kind: 'observed' as const })),
      { id: 'U1', kind: 'random' },
      { id: 'V1', kind: 'random' },
      ...o.set2.map((v) => ({ id: v, kind: 'observed' as const })),
    ],
    edges: [
      ...o.set1.map((v) => ({ from: v, to: 'U1', kind: 'arrow' as const })),
      ...o.set2.map((v) => ({ from: v, to: 'V1', kind: 'arrow' as const })),
      { from: 'U1', to: 'V1', kind: 'with' },
    ],
  };
  const k = Math.min(o.set1.length, o.set2.length);
  return {
    panels: [panel],
    sentences: [
      `U1: a weighted sum of ${list(o.set1)}; V1: a weighted sum of ${list(o.set2)}. The weights make the correlation of U1 and V1 (the first canonical correlation) as large as it can be.`,
      `${plural(k, 'pair')} of variates in all, each uncorrelated with the earlier pairs; the diagram shows the first.`,
    ],
  };
}

// ---------------------------------------------------------------- regressions

export interface RegressionPictureInput {
  outcome: string;
  predictors: string[];
  interactions?: string[][];
  /** The clustering variable of a multilevel model: a random intercept (and the slopes that vary). */
  cluster?: string;
  slopes?: string[];
  /** Outcomes of a multivariate regression (several outcomes, the same predictors). */
  outcomes?: string[];
  family?: string;
}

/** Predictors pointing at the outcome(s); a multilevel model's random intercept as a circle, random slopes as dots. */
export function regressionPicture(o: RegressionPictureInput): CardPicture | null {
  const outcomes = o.outcomes?.length ? o.outcomes : o.outcome ? [o.outcome] : [];
  if (!outcomes.length || !o.predictors.length) return null;
  const terms = [
    ...o.predictors,
    ...(o.interactions ?? []).filter((t) => t.length > 1).map((t) => t.join(' × ')),
  ];
  const id = (t: string) => t.replace(/ × /g, '_x_');
  const nodes: PicturePanel['nodes'] = [
    ...terms.map((t) => ({ id: id(t), label: t, kind: 'observed' as const })),
    ...outcomes.map((v) => ({ id: v, kind: 'observed' as const })),
  ];
  const slopes = new Set(o.slopes ?? []);
  const edges: PictureEdge[] = outcomes.flatMap((y) =>
    terms.map((t) => ({
      from: id(t),
      to: y,
      kind: 'arrow' as const,
      ...(o.cluster && slopes.has(t) ? { random: `slope of ${t}` } : {}),
    })),
  );
  if (o.cluster) {
    nodes.push({ id: 'u0', label: `u (${o.cluster})`, kind: 'random' });
    for (const y of outcomes) edges.push({ from: 'u0', to: y, kind: 'arrow' });
  }
  const sentences = [
    `${list(outcomes)} ${outcomes.length > 1 ? 'are' : 'is'} regressed on ${list(terms)}${
      o.family && o.family !== 'gaussian' ? ` (${o.family})` : ''
    }.`,
    ...(o.interactions?.some((t) => t.length > 1)
      ? ['A product term (×) is an interaction: the effect of one predictor depends on the other.']
      : []),
    ...(o.cluster
      ? [
          `u: a random intercept per ${o.cluster}: the clusters differ in their level of the outcome.${
            slopes.size
              ? ` The dots on the arrows of ${list([...slopes])}: random slopes, differing by cluster.`
              : ''
          }`,
        ]
      : []),
    ...(outcomes.length > 1 ? ['The outcomes’ residuals covary.'] : []),
  ];
  if (outcomes.length > 1)
    for (let a = 0; a < outcomes.length; a++)
      for (let b = a + 1; b < outcomes.length; b++)
        edges.push({ from: outcomes[a], to: outcomes[b], kind: 'with' });
  return { panels: [{ title: 'Regression', nodes, edges }], sentences };
}

/** MAIHDA: people nested in strata (every combination of the variables), a random intercept per stratum. */
export function maihdaPicture(o: { outcome: string; strata: string[] }): CardPicture | null {
  if (!o.outcome || o.strata.length < 2) return null;
  const panel: PicturePanel = {
    title: 'Strata',
    nodes: [
      ...o.strata.map((v) => ({ id: v, kind: 'observed' as const })),
      { id: 'u_stratum', label: 'u (stratum)', kind: 'random' },
      { id: o.outcome, kind: 'observed' },
    ],
    edges: [
      ...o.strata.map((v) => ({ from: v, to: o.outcome, kind: 'arrow' as const })),
      { from: 'u_stratum', to: o.outcome, kind: 'arrow' },
    ],
  };
  return {
    panels: [panel],
    sentences: [
      `Strata: every combination of ${list(o.strata)}; ${o.outcome} has a random intercept per stratum (u).`,
      `The null model has u only: its variance is how much the strata differ. The main-effects model adds ${list(o.strata)} (the arrows); what u still varies is the intersectional part, beyond the additive effects.`,
    ],
  };
}
