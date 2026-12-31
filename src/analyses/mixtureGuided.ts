// The mixture model card's guided form: the model as a mixture modeller describes it (latent class variables and
// their number of classes, indicators by measurement scale, which parameters differ between classes, covariates of
// class membership, regressions within classes, associations between latent class variables, values fixed per
// class), written out as the Mplus syntax the card fits (analyses/mixtureSyntax.ts), and read back from syntax
// when the syntax uses only what the form can show.

import type { MixtureParse, MixtureReportRow } from './mixtureSyntax';

/** An indicator's measurement scale: the distribution its class-specific parameters belong to. */
export type IndicatorScale =
  | 'continuous'
  | 'categorical'
  | 'nominal'
  | 'count'
  | 'count-zi'
  | 'count-nb'
  | 'censored-below'
  | 'censored-above';

export const SCALES: { id: IndicatorScale; label: string; hint: string }[] = [
  { id: 'continuous', label: 'Continuous', hint: 'normal within each class (latent profile)' },
  { id: 'categorical', label: 'Binary / ordinal', hint: 'thresholds, logit link' },
  { id: 'nominal', label: 'Nominal', hint: 'multinomial logit' },
  { id: 'count', label: 'Count (Poisson)', hint: 'log link' },
  { id: 'count-zi', label: 'Count, zero-inflated', hint: 'Poisson with an inflation part' },
  { id: 'count-nb', label: 'Count, negative binomial', hint: 'overdispersed counts' },
  { id: 'censored-below', label: 'Censored from below', hint: 'floor effect (tobit)' },
  { id: 'censored-above', label: 'Censored from above', hint: 'ceiling effect (tobit)' },
];

/**
 * by: the latent class variable whose classes the indicator's means or thresholds differ between.
 * varianceBy: the latent class variable whose classes a continuous indicator's residual variance differs between
 * (absent: equal in all classes, Mplus's default).
 * fixed: per class of `by`, the mean (continuous) or the threshold (binary) fixed at a value; null: estimated.
 * interceptVaries: an indicator of a factor or growth factors, whose intercept is equal in all classes unless chosen
 * (the factor's mean carries the class difference, Mplus's default).
 */
export interface GuidedIndicator {
  column: string;
  scale: IndicatorScale;
  by: string;
  varianceBy?: string;
  fixed?: (number | null)[];
  interceptVaries?: boolean;
}
/**
 * An outcome regressed on predictors within the classes; varying: the predictors whose slopes differ between the
 * classes of `by`. Outcome and predictors are columns, or factors and growth factors of the model.
 */
export interface GuidedRegression {
  outcome: string;
  predictors: string[];
  by: string;
  varying: string[];
}
/**
 * A continuous latent variable within the classes: a factor measured by indicators, or growth factors (intercept,
 * slope, quadratic) of repeated measures with their time scores. by: the latent class variable whose classes its
 * means differ between (Mplus's default; fixed at 0 in the last class for a factor). varianceVaries: its variance
 * (growth: the growth factors' variances) differs between classes; loadingsVary: a factor's loadings differ.
 */
export interface GuidedLatent {
  kind: 'factor' | 'growth';
  /** factor: one name; growth: the growth factors' names (i s, or i s q). */
  names: string[];
  indicators: string[];
  times?: number[];
  by: string;
  varianceVaries?: boolean;
  loadingsVary?: boolean;
  /**
   * The variance (growth: the growth factors' variances and covariances) fixed at 0 within the classes: the classes
   * differ only in the factor's or the growth curve's mean (latent class growth analysis; a located class model).
   */
  varianceZero?: boolean;
}

export interface GuidedMixture {
  /**
   * known: the class is an observed grouping, a column whose values (one per class) say each case's class.
   * sameAs: measured like that latent class variable (measurement invariance across occasions): its indicators, in
   * order, have the same means or thresholds class by class as the other's indicators (Mplus: equality labels).
   */
  classes: {
    name: string;
    k: number;
    known?: { column: string; values: number[] };
    sameAs?: string;
  }[];
  /** Missing-value codes as Mplus writes them, e.g. ALL (999) or y1 y2 (-9); absent: none. */
  missing?: string;
  indicators: GuidedIndicator[];
  /** Factors and growth factors within the classes (factor and growth mixtures). */
  latents?: GuidedLatent[];
  /**
   * Covariates predicting membership of each latent class variable (multinomial logit against the last class). by:
   * their effects differ between the classes of another latent class variable (e.g. of the earlier occasion).
   */
  covariates: { classVar: string; columns: string[]; by?: string }[];
  /** Regressions within classes: of a distal outcome, or of an indicator on a covariate (a direct effect). */
  regressions: GuidedRegression[];
  /**
   * Associations between latent class variables: `to` regressed on `from` (logit), or their loglinear association.
   * by: the association (e.g. the transition from one occasion to the next) differs between the classes of a third
   * latent class variable (e.g. a known group, or movers and stayers).
   */
  associations: { from: string; to: string; by?: string }[];
  /** Residual covariances of continuous indicators within classes (local dependence), equal across classes. */
  within: [string, string][];
  parameterization: 'logit' | 'loglinear' | 'probability';
  weight?: string;
}

export const emptyGuided = (): GuidedMixture => ({
  classes: [{ name: 'c', k: 2 }],
  indicators: [],
  covariates: [],
  regressions: [],
  associations: [],
  within: [],
  parameterization: 'logit',
});

const scaleOption = (
  inds: GuidedIndicator[],
  keep: (s: IndicatorScale) => boolean,
  mark = (_s: IndicatorScale) => '',
) =>
  inds
    .filter((i) => keep(i.scale))
    .map((i) => i.column + mark(i.scale))
    .join(' ');

/** The names of the model's factors and growth factors. */
export const latentNames = (g: GuidedMixture): string[] =>
  (g.latents ?? []).filter((l) => l.indicators.length).flatMap((l) => l.names);

/** The columns the model uses, in order: indicators, then the regressions' and covariates' columns. */
export function guidedColumns(g: GuidedMixture): string[] {
  const out: string[] = [];
  const add = (c: string) => {
    if (!out.includes(c)) out.push(c);
  };
  const lat = new Set(latentNames(g));
  g.indicators.forEach((i) => add(i.column));
  g.regressions.forEach((r) => {
    if (!lat.has(r.outcome)) add(r.outcome);
    r.predictors.filter((x) => !lat.has(x)).forEach(add);
  });
  g.covariates.forEach((c) => c.columns.forEach(add));
  return out;
}

/**
 * The equality labels of measurement invariance across occasions: per latent class variable measured like another
 * (sameAs), the label of each of its indicators' means or thresholds in each class, shared with the other's indicator
 * in the same position. tokens: an indicator's means or thresholds as Mplus names them (u1$1 u1$2, or y1).
 * Keys: `${class variable}|${class index}|${token}`.
 */
export function invarianceLabels(
  g: GuidedMixture,
  tokens: (i: GuidedIndicator) => string[],
): Map<string, number> {
  const out = new Map<string, number>();
  let n = 0;
  for (const root of g.classes) {
    const members = g.classes.filter((c) => c.sameAs === root.name && c.k === root.k);
    if (root.sameAs || !members.length) continue;
    const of = (cv: string) => g.indicators.filter((i) => i.by === cv);
    const rootInds = of(root.name);
    for (let j = 0; j < root.k; j++)
      rootInds.forEach((ri, p) => {
        tokens(ri).forEach((tok, t) => {
          n++;
          out.set(`${root.name}|${j}|${tok}`, n);
          for (const m of members) {
            const mi = of(m.name)[p];
            const mt = mi && tokens(mi)[t];
            if (mt) out.set(`${m.name}|${j}|${mt}`, n);
          }
        });
      });
  }
  return out;
}

/** The first threshold or the mean, as Mplus names it inside brackets. */
const meanName = (i: GuidedIndicator) => (i.scale === 'categorical' ? `${i.column}$1` : i.column);
const fmtNum = (v: number) => String(Math.round(v * 1e6) / 1e6);

/**
 * The Mplus syntax of a guided model. levels: the number of categories of a column (an ordinal indicator measured by
 * one of several latent class variables needs each of its thresholds named).
 */
export function guidedToSyntax(
  g: GuidedMixture,
  levels: (column: string) => number = () => 2,
): string {
  const L: string[] = [];
  const single = g.classes.length === 1;
  L.push(`CLASSES = ${g.classes.map((c) => `${c.name} (${c.k})`).join(' ')};`);
  const use = guidedColumns(g);
  if (use.length) L.push(`USEVARIABLES = ${use.join(' ')};`);
  const cat = scaleOption(g.indicators, (s) => s === 'categorical');
  if (cat) L.push(`CATEGORICAL = ${cat};`);
  const nom = scaleOption(g.indicators, (s) => s === 'nominal');
  if (nom) L.push(`NOMINAL = ${nom};`);
  const cnt = scaleOption(
    g.indicators,
    (s) => s.startsWith('count'),
    (s) => (s === 'count-zi' ? ' (i)' : s === 'count-nb' ? ' (nb)' : ''),
  );
  if (cnt) L.push(`COUNT = ${cnt};`);
  const cens = scaleOption(
    g.indicators,
    (s) => s.startsWith('censored'),
    (s) => (s === 'censored-below' ? ' (b)' : ' (a)'),
  );
  if (cens) L.push(`CENSORED = ${cens};`);
  for (const c of g.classes)
    if (c.known)
      L.push(
        `KNOWNCLASS = ${c.name} (${c.known.values.map((v) => `${c.known!.column} = ${fmtNum(v)}`).join(' ')});`,
      );
  if (g.weight) L.push(`FREQWEIGHT = ${g.weight};`);
  if (g.missing) L.push(`MISSING = ${g.missing};`);
  if (g.parameterization !== 'logit')
    L.push(`PARAMETERIZATION = ${g.parameterization.toUpperCase()};`);
  L.push('MODEL:', '%OVERALL%');
  const latents = g.latents ?? [];
  const ofLatent = new Set(latents.flatMap((l) => l.indicators));
  for (const l of latents) {
    if (!l.indicators.length) continue;
    if (l.kind === 'factor') L.push(`${l.names[0]} BY ${l.indicators.join(' ')};`);
    else
      L.push(
        `${l.names.join(' ')} | ${l.indicators.map((y, t) => `${y}@${fmtNum(l.times?.[t] ?? t)}`).join(' ')};`,
      );
    if (l.varianceZero) {
      L.push(`${l.names.map((n) => `${n}@0`).join(' ')};`);
      // (growth factors: their covariances too)
      for (let a = 0; a < l.names.length; a++)
        for (let b = a + 1; b < l.names.length; b++) L.push(`${l.names[a]} WITH ${l.names[b]}@0;`);
    }
  }
  for (const cv of g.covariates)
    if (cv.columns.length && !cv.by) L.push(`${cv.classVar} ON ${cv.columns.join(' ')};`);
  for (const a of g.associations.filter((x) => !x.by))
    L.push(
      g.parameterization === 'loglinear' ? `${a.from} WITH ${a.to};` : `${a.to} ON ${a.from};`,
    );
  const tokensOf = (i: GuidedIndicator) =>
    i.scale === 'categorical'
      ? Array.from({ length: Math.max(2, levels(i.column)) - 1 }, (_, t) => `${i.column}$${t + 1}`)
      : [i.column];
  const labels = invarianceLabels(g, tokensOf);
  for (const r of g.regressions)
    if (r.predictors.length) L.push(`${r.outcome} ON ${r.predictors.join(' ')};`);
  for (const [a, b] of g.within) L.push(`${a} WITH ${b};`);
  // The class-specific parts: per latent class variable, per class, what differs from the other classes.
  for (const cl of g.classes) {
    const parts: string[][] = Array.from({ length: cl.k }, () => []);
    for (const i of g.indicators.filter((x) => x.by === cl.name)) {
      const fixed = i.fixed?.some((v) => v !== null && v !== undefined);
      // (measured like another occasion: each mean or threshold with its equality label)
      if (labels.has(`${cl.name}|0|${tokensOf(i)[0]}`)) {
        for (let j = 0; j < cl.k; j++)
          for (const tok of tokensOf(i)) {
            const n = labels.get(`${cl.name}|${j}|${tok}`);
            parts[j].push(n === undefined ? `[${tok}];` : `[${tok}] (${n});`);
          }
        continue;
      }
      for (let j = 0; j < cl.k; j++) {
        const v = i.fixed?.[j];
        if (v !== null && v !== undefined && Number.isFinite(v))
          parts[j].push(`[${meanName(i)}@${fmtNum(v)}];`);
        else if (ofLatent.has(i.column)) {
          // (an indicator of a factor: its intercept differs only when chosen)
          if (i.interceptVaries) parts[j].push(`[${i.column}];`);
        } else if (!single || fixed) {
          // (several latent class variables: name the means or thresholds so they differ by this one)
          if (i.scale === 'categorical') {
            const k = Math.max(2, levels(i.column));
            parts[j].push(
              `[${Array.from({ length: k - 1 }, (_, t) => `${i.column}$${t + 1}`).join(' ')}];`,
            );
          } else if (
            i.scale === 'continuous' ||
            i.scale.startsWith('censored') ||
            i.scale.startsWith('count')
          )
            parts[j].push(`[${i.column}];`);
        }
      }
    }
    for (const l of latents.filter((x) => x.by === cl.name && x.indicators.length))
      for (let j = 0; j < cl.k; j++) {
        // (several latent class variables: name the means so they differ by this one)
        if (!single) parts[j].push(`[${l.names.join(' ')}];`);
        if (l.varianceVaries && !l.varianceZero) parts[j].push(`${l.names.join(' ')};`);
        if (l.loadingsVary && l.kind === 'factor')
          parts[j].push(`${l.names[0]} BY ${l.indicators.join(' ')};`);
      }
    const hasVariance = (i: GuidedIndicator) =>
      i.varianceBy === cl.name && (i.scale === 'continuous' || i.scale.startsWith('censored'));
    for (const i of g.indicators.filter(hasVariance))
      for (let j = 0; j < cl.k; j++) parts[j].push(`${i.column};`);
    for (const r of g.regressions.filter((x) => x.by === cl.name)) {
      const xs = r.varying.filter((x) => r.predictors.includes(x));
      if (!xs.length) continue;
      for (let j = 0; j < cl.k; j++) parts[j].push(`${r.outcome} ON ${xs.join(' ')};`);
    }
    // (transitions and covariate effects that differ between this variable's classes)
    for (const a of g.associations.filter((x) => x.by === cl.name))
      for (let j = 0; j < cl.k; j++) parts[j].push(`${a.to} ON ${a.from};`);
    for (const cv of g.covariates.filter((x) => x.by === cl.name && x.columns.length))
      for (let j = 0; j < cl.k; j++) parts[j].push(`${cv.classVar} ON ${cv.columns.join(' ')};`);
    if (!parts.some((p) => p.length)) continue;
    if (!single) L.push(`MODEL ${cl.name}:`);
    parts.forEach((p, j) => {
      if (p.length) L.push(`%${cl.name}#${j + 1}%`, ...p);
    });
  }
  return L.join('\n');
}

/** Why a syntax cannot be shown in the guided form: the first construct it uses that the form has no control for. */
export class NotGuided extends Error {}
const nope = (m: string): never => {
  throw new NotGuided(m);
};

/** A variable list as Mplus writes it: names and ranges (y1-y4 in column order). */
function expandList(text: string, names: string[]): string[] {
  const out: string[] = [];
  const lower = names.map((n) => n.toLowerCase());
  for (const tok of text.trim().split(/\s+/).filter(Boolean)) {
    const m = /^([A-Za-z_][\w.]*)-([A-Za-z_][\w.]*)$/.exec(tok);
    if (m) {
      const a = lower.indexOf(m[1].toLowerCase());
      const b = lower.indexOf(m[2].toLowerCase());
      if (a < 0 || b < a) nope(`the range ${tok}`);
      out.push(...names.slice(a, b + 1));
    } else {
      const k = lower.indexOf(tok.toLowerCase());
      if (k < 0) nope(`${tok}, which is not a column`);
      out.push(names[k]);
    }
  }
  return out;
}

/**
 * The guided form of a syntax, or NotGuided with the construct the form cannot show (factors, growth, constraints,
 * known classes, two-level models, …). names: the data's columns.
 */
export function syntaxToGuided(
  syntax: string,
  names: string[],
): { guided: GuidedMixture; starts?: number } {
  const g = emptyGuided();
  g.classes = [];
  const text = syntax.replace(/!.*$/gm, '');
  const mi = /\bMODEL\s*:/i.exec(text);
  const head = mi ? text.slice(0, mi.index) : text;
  const body = mi ? text.slice(mi.index + mi[0].length) : '';
  let starts: number | undefined;
  const scale = new Map<string, IndicatorScale>();
  let use: string[] | null = null;
  const known = new Map<string, { column: string; values: number[] }>();
  for (const raw of head.split(';')) {
    const st = raw.trim();
    if (!st) continue;
    const m = /^([A-Za-z]+)\s*(?:=|ARE|IS)\s*([\s\S]*)$/i.exec(st);
    if (!m) nope(`“${st.slice(0, 40)}”`);
    const key = m![1].toUpperCase();
    const val = m![2].trim();
    if (key === 'CLASSES') {
      for (const c of val.matchAll(/([A-Za-z_]\w*)\s*\(\s*(\d+)\s*\)/g))
        g.classes.push({ name: c[1].toLowerCase(), k: Number(c[2]) });
    } else if (key === 'CATEGORICAL')
      expandList(val, names).forEach((c) => scale.set(c, 'categorical'));
    else if (key === 'NOMINAL') expandList(val, names).forEach((c) => scale.set(c, 'nominal'));
    else if (key === 'COUNT') {
      for (const p of val.matchAll(/([^()]+?)(?:\(\s*(i|p|nb)\s*\)|$)/gi)) {
        if (!p[1].trim()) continue;
        const kind = (p[2] ?? '').toLowerCase();
        expandList(p[1], names).forEach((c) =>
          scale.set(c, kind === 'i' ? 'count-zi' : kind === 'nb' ? 'count-nb' : 'count'),
        );
      }
    } else if (key === 'CENSORED') {
      for (const p of val.matchAll(/([^()]+?)\(\s*([ab])\s*\)/gi))
        expandList(p[1], names).forEach((c) =>
          scale.set(c, p[2].toLowerCase() === 'a' ? 'censored-above' : 'censored-below'),
        );
    } else if (key === 'FREQWEIGHT') g.weight = expandList(val, names)[0];
    else if (key.startsWith('USEV')) use = expandList(val, names);
    else if (key === 'PARAMETERIZATION') {
      const v = val.toLowerCase();
      if (v !== 'logit' && v !== 'loglinear' && v !== 'probability')
        nope(`PARAMETERIZATION = ${val}`);
      g.parameterization = v as GuidedMixture['parameterization'];
    } else if (key === 'STARTS') {
      const n = Number(val.split(/\s+/)[0]);
      if (!Number.isFinite(n)) nope(`STARTS = ${val}`);
      starts = n;
    } else if (key === 'TYPE' && /^mixture$/i.test(val)) continue;
    else if (key === 'KNOWNCLASS') {
      const q = /^([A-Za-z_]\w*)\s*\(([^)]*)\)$/.exec(val);
      if (!q) nope(`KNOWNCLASS = ${val}`);
      const pairs = [...q![2].matchAll(/([A-Za-z_]\w*)\s*=\s*(-?[\d.]+)/g)];
      if (!pairs.length || new Set(pairs.map((x) => x[1].toLowerCase())).size !== 1)
        nope(`KNOWNCLASS = ${val}`);
      known.set(q![1].toLowerCase(), {
        column: expandList(pairs[0][1], names)[0],
        values: pairs.map((x) => Number(x[2])),
      });
    } else if (key === 'MISSING') g.missing = val;
    else nope(`the option ${key}`);
  }
  if (!g.classes.length) nope('a model without CLASSES');
  for (const [name, kn] of known) {
    const cl = g.classes.find((c) => c.name === name);
    if (!cl || cl.k !== kn.values.length) nope(`KNOWNCLASS = ${name} (…)`);
    cl!.known = kn;
  }
  const classNames = g.classes.map((c) => c.name);
  const isClass = (w: string) => classNames.includes(w.toLowerCase());
  // MODEL: %OVERALL% and class-specific parts.
  const overall: string[] = [];
  const specific: { cv: string; j: number; st: string }[] = [];
  let part: { cv: string; j: number } | null = null;
  let modelOf: string | null = null;
  let sawOverall = false;
  for (const tok of body.split(/(%[^%]+%|MODEL\s+[A-Za-z_]\w*\s*:|;)/i)) {
    const t = tok.trim();
    if (!t || t === ';') continue;
    const h = /^MODEL\s+([A-Za-z_]\w*)\s*:$/i.exec(t);
    if (h) {
      if (/^constraint$/i.test(h[1])) nope('MODEL CONSTRAINT');
      if (!isClass(h[1])) nope(`MODEL ${h[1]}:`);
      modelOf = h[1].toLowerCase();
      part = null;
      continue;
    }
    const p = /^%\s*([^%]+?)\s*%$/.exec(t);
    if (p) {
      if (/^overall$/i.test(p[1])) {
        sawOverall = true;
        part = null;
        modelOf = null;
        continue;
      }
      const q = /^([A-Za-z_]\w*)#(\d+)$/.exec(p[1]);
      if (!q || !isClass(q[1])) nope(`the class-specific part %${p[1]}%`);
      const cv = q![1].toLowerCase();
      if (!modelOf && g.classes.length > 1) nope(`%${p[1]}% outside a MODEL ${cv}: section`);
      part = { cv, j: Number(q![2]) - 1 };
      continue;
    }
    if (part) specific.push({ ...part, st: t });
    else if (sawOverall || !modelOf) overall.push(t);
    else nope(`“${t.slice(0, 40)}” before a class-specific part`);
  }
  const indicators = new Map<string, GuidedIndicator>();
  const regs: GuidedRegression[] = [];
  const varBy = new Map<string, string>();
  const outcomes = new Set<string>();
  const ensureIndicator = (col: string, by: string) => {
    let i = indicators.get(col);
    if (!i) {
      i = { column: col, scale: scale.get(col) ?? 'continuous', by };
      indicators.set(col, i);
    } else if (i.by !== by) nope(`${col}, measured by two latent class variables`);
    return i;
  };
  const latents: GuidedLatent[] = [];
  const latentOf = (w: string) => latents.find((l) => l.names.includes(w.toLowerCase()));
  // (a list of columns, or of the model's factors and growth factors)
  const vars = (text: string) =>
    text
      .trim()
      .split(/\s+/)
      .flatMap((t) => (latentOf(t) ? [t.toLowerCase()] : expandList(t, names)));
  const zeroed = new Set<string>();
  for (const st of overall) {
    const fb = /^([A-Za-z_]\w*)\s+BY\s+([\s\S]+)$/i.exec(st);
    if (fb && !names.some((n) => n.toLowerCase() === fb[1].toLowerCase()) && !isClass(fb[1])) {
      if (/[@*(]/.test(fb[2])) nope(`“${st.slice(0, 50)}” (fixed or labelled loadings)`);
      latents.push({
        kind: 'factor',
        names: [fb[1].toLowerCase()],
        indicators: expandList(fb[2], names),
        by: classNames[0],
      });
      continue;
    }
    const gr = /^([A-Za-z_]\w*(?:\s+[A-Za-z_]\w*){1,2})\s*\|\s*([\s\S]+)$/.exec(st);
    if (gr) {
      const inds: string[] = [];
      const times: number[] = [];
      for (const tok of gr[2].trim().split(/\s+/)) {
        const q = /^([A-Za-z_][\w.]*)@(-?[\d.]+)$/.exec(tok);
        if (!q) nope(`the growth term “${tok}” (write each measure with its time score, y1@0)`);
        inds.push(expandList(q![1], names)[0]);
        times.push(Number(q![2]));
      }
      latents.push({
        kind: 'growth',
        names: gr[1].trim().toLowerCase().split(/\s+/),
        indicators: inds,
        times,
        by: classNames[0],
      });
      continue;
    }
    const ml = /^([A-Za-z_]\w*(?:\s+[A-Za-z_]\w*)+)\s+ON\s+([\s\S]+)$/i.exec(st);
    if (ml && ml[1].trim().split(/\s+/).every(isClass)) {
      const rhs = ml[2].trim().split(/\s+/);
      for (const to of ml[1].trim().toLowerCase().split(/\s+/)) {
        if (rhs.every(isClass))
          rhs.forEach((f) => g.associations.push({ from: f.toLowerCase(), to }));
        else if (rhs.some(isClass))
          nope(`“${st}”: class variables and covariates in one statement`);
        else g.covariates.push({ classVar: to, columns: expandList(ml[2], names) });
      }
      continue;
    }
    let m = /^([A-Za-z_]\w*)\s+ON\s+([\s\S]+)$/i.exec(st);
    if (m && isClass(m[1])) {
      const rhs = m[2].trim().split(/\s+/);
      if (rhs.every(isClass)) {
        rhs.forEach((f) => g.associations.push({ from: f.toLowerCase(), to: m![1].toLowerCase() }));
        continue;
      }
      if (rhs.some(isClass)) nope(`“${st}”: class variables and covariates in one statement`);
      g.covariates.push({ classVar: m[1].toLowerCase(), columns: expandList(m[2], names) });
      continue;
    }
    // (several outcomes on the same predictors: i s ON x)
    const mm = m ?? /^([A-Za-z_]\w*(?:\s+[A-Za-z_]\w*)+)\s+ON\s+([\s\S]+)$/i.exec(st);
    if (mm && !mm[1].trim().split(/\s+/).some(isClass)) {
      const ys = vars(mm[1]);
      const xs = vars(mm[2]);
      for (const y of ys) {
        if (regs.some((r) => r.outcome === y)) nope(`two regressions of ${y}`);
        regs.push({ outcome: y, predictors: xs, by: classNames[0], varying: [] });
        if (!latentOf(y)) outcomes.add(y);
      }
      continue;
    }
    // (a variance fixed at 0: f@0; or i@0 s@0; or the growth factors' covariance i WITH s@0)
    const zs = st.trim().split(/\s+/);
    if (zs.every((t) => /@0$/.test(t) && latentOf(t.slice(0, -2)))) {
      zs.forEach((t) => zeroed.add(t.slice(0, -2).toLowerCase()));
      continue;
    }
    const zw = /^([A-Za-z_]\w*)\s+WITH\s+([A-Za-z_]\w*)@0$/i.exec(st);
    if (zw && latentOf(zw[1]) && latentOf(zw[1]) === latentOf(zw[2])) continue;
    m = /^([A-Za-z_]\w*)\s+WITH\s+([A-Za-z_]\w*)$/i.exec(st);
    if (m && isClass(m[1]) && isClass(m[2])) {
      if (g.parameterization !== 'loglinear')
        nope('WITH between latent class variables outside LOGLINEAR');
      g.associations.push({ from: m[1].toLowerCase(), to: m[2].toLowerCase() });
      continue;
    }
    if (m) {
      const [a] = expandList(m[1], names);
      const [b] = expandList(m[2], names);
      g.within.push([a, b]);
      continue;
    }
    nope(`“${st.slice(0, 50)}”`);
  }
  // (equality labels in class parts: measurement invariance across occasions; and class-variable regressions that
  // differ between the classes of another: transitions or covariate effects)
  const parsedLabels = new Map<string, string[]>();
  const byPart = new Map<string, { cv: string; js: Set<number> }>();
  for (const sp of specific) {
    const { cv, j } = sp;
    let st = sp.st;
    const k = g.classes.find((c) => c.name === cv)!.k;
    if (j < 0 || j >= k) nope(`class ${cv}#${j + 1}`);
    const lab = /^(\[[^\]]+\])\s*\((\w+)\)$/.exec(st);
    if (lab) {
      const toks = lab[1].slice(1, -1).trim().split(/\s+/);
      const q = toks.length !== 1 ? null : /^([A-Za-z_][\w.]*)(\$\d+)?$/.exec(toks[0]);
      if (!q) nope(`the labelled “${st.slice(0, 40)}” (one mean or threshold per label)`);
      const tok = expandList(q![1], names)[0] + (q![2] ?? '');
      parsedLabels.set(lab[2], [...(parsedLabels.get(lab[2]) ?? []), `${cv}|${j}|${tok}`]);
      st = lab[1];
    }
    const cm = /^([A-Za-z_]\w*)\s+ON\s+([\s\S]+)$/i.exec(st);
    if (cm && isClass(cm[1])) {
      const to = cm[1].toLowerCase();
      const rhs = cm[2].trim().split(/\s+/);
      const keys = rhs.every(isClass)
        ? rhs.map((f) => `a|${f.toLowerCase()}|${to}`)
        : rhs.some(isClass)
          ? nope(`“${st}”: class variables and covariates in one statement`)
          : [`c|${to}|${expandList(cm[2], names).join(' ')}`];
      for (const key of keys) {
        const e = byPart.get(key) ?? { cv, js: new Set<number>() };
        if (e.cv !== cv) nope(`“${st}” differing by two latent class variables`);
        e.js.add(j);
        byPart.set(key, e);
      }
      continue;
    }
    // (a factor's or growth factors' mean, start values aside: Mplus's default, its class variable named)
    const lm = /^\[([^\]]+)\]$/.exec(st);
    if (
      lm &&
      lm[1]
        .trim()
        .split(/\s+/)
        .every((t) => latentOf(t.replace(/\*-?[\d.]+$/, '')))
    ) {
      for (const t of lm[1].trim().split(/\s+/)) {
        const l = latentOf(t.replace(/\*-?[\d.]+$/, ''))!;
        if (l.by !== cv && (l.varianceVaries || l.loadingsVary || l.by !== classNames[0]))
          nope(`${t}’s parameters differing by two latent class variables`);
        l.by = cv;
      }
      continue;
    }
    const lv = st.trim().split(/\s+/);
    if (/^[A-Za-z_][\w\s]*$/.test(st) && lv.every((t) => latentOf(t))) {
      for (const t of lv) {
        const l = latentOf(t)!;
        if (l.kind === 'growth' && !l.names.every((n) => lv.includes(n)))
          nope(
            `the variance of ${t} alone (the form frees all growth factors' variances together)`,
          );
        l.by = cv;
        l.varianceVaries = true;
      }
      continue;
    }
    const lb = /^([A-Za-z_]\w*)\s+BY\s+([\s\S]+)$/i.exec(st);
    if (lb && latentOf(lb[1])) {
      const l = latentOf(lb[1])!;
      const inds = expandList(lb[2], names);
      if (l.kind !== 'factor' || inds.join(' ') !== l.indicators.join(' '))
        nope(`loadings of ${lb[1]} differing for some indicators only`);
      l.by = cv;
      l.loadingsVary = true;
      continue;
    }
    let m = /^\[([^\]]+)\]$/.exec(st);
    if (m) {
      const toks = m[1]
        .trim()
        .split(/\s+/)
        .flatMap((tok) => {
          // (a range of means or thresholds: y1-y4, u1$1-u4$1)
          const rg = /^([A-Za-z_][\w.]*?)(\$\d+)?-([A-Za-z_][\w.]*?)(\$\d+)?$/.exec(tok);
          if (!rg) return [tok];
          if ((rg[2] ?? '') !== (rg[4] ?? '')) nope(`the range ${tok}`);
          return expandList(`${rg[1]}-${rg[3]}`, names).map((c) => c + (rg[2] ?? ''));
        });
      for (const tok of toks) {
        const q = /^([A-Za-z_][\w.]*)(?:\$(\d+))?(?:@(-?[\d.]+))?$/.exec(tok);
        if (!q || /[*]/.test(tok)) nope(`the mean or threshold “${tok}”`);
        const [col] = expandList(q![1], names);
        const ind = ensureIndicator(col, cv);
        if (latents.some((l) => l.indicators.includes(col)) && q![3] === undefined) {
          ind.interceptVaries = true;
          continue;
        }
        if (q![3] !== undefined) {
          if (q![2] !== undefined && q![2] !== '1')
            nope(`a fixed threshold other than the first (${tok})`);
          ind.fixed = ind.fixed ?? Array<number | null>(k).fill(null);
          ind.fixed[j] = Number(q![3]);
        }
      }
      continue;
    }
    // (variances: y1; or a list y1-y4;)
    if (/^[A-Za-z_][\w.\s-]*$/.test(st) && !/\s(ON|WITH|BY)\s/i.test(` ${st} `)) {
      for (const col of expandList(st, names)) {
        if (varBy.has(col) && varBy.get(col) !== cv)
          nope(`${col}’s variance differing by two latent class variables`);
        varBy.set(col, cv);
      }
      continue;
    }
    m = /^([A-Za-z_]\w*)\s+ON\s+([\s\S]+)$/i.exec(st);
    if (m && !isClass(m[1])) {
      const [y] = vars(m[1]);
      const xs = vars(m[2]);
      const r = regs.find((x) => x.outcome === y);
      if (!r) nope(`${y} ON … only in a class-specific part`);
      if (!xs.every((x) => r!.predictors.includes(x)))
        nope(`${y} ON … with other predictors in a class`);
      if (r!.varying.length && r!.by !== cv)
        nope(`${y}’s slopes differing by two latent class variables`);
      r!.by = cv;
      for (const x of xs) if (!r!.varying.includes(x)) r!.varying.push(x);
      r!.varying.sort((a, b) => r!.predictors.indexOf(a) - r!.predictors.indexOf(b));
      continue;
    }
    nope(`“${st.slice(0, 50)}” in a class-specific part`);
  }
  for (const l of latents) {
    const z = l.names.filter((n) => zeroed.has(n));
    if (!z.length) continue;
    if (z.length < l.names.length)
      nope(
        `the variance of ${z.join(' ')} alone fixed at 0 (the form fixes all growth factors' together)`,
      );
    if (l.varianceVaries) nope(`a variance fixed at 0 and differing between classes`);
    l.varianceZero = true;
  }
  for (const [key, e] of byPart) {
    const k = g.classes.find((c) => c.name === e.cv)!.k;
    const [kind, a, b] = key.split('|');
    if (e.js.size !== k)
      nope(`“${kind === 'a' ? `${b} ON ${a}` : `${a} ON ${b}`}” in only some classes of ${e.cv}`);
    if (kind === 'a') {
      if (a === e.cv || b === e.cv) nope(`${b} ON ${a} in the classes of ${e.cv}`);
      const have = g.associations.find((x) => x.from === a && x.to === b);
      if (have) have.by = e.cv;
      else g.associations.push({ from: a, to: b, by: e.cv });
    } else {
      const cols = b.split(' ');
      const have = g.covariates.find((x) => x.classVar === a);
      if (have && have.columns.join(' ') !== b)
        nope(`covariates of ${a} differing between the classes of ${e.cv} for some only`);
      if (have) have.by = e.cv;
      else g.covariates.push({ classVar: a, columns: cols, by: e.cv });
    }
  }
  // Indicators: the declared and used outcomes that are not only predictors.
  const predictors = new Set([
    ...regs.flatMap((r) => r.predictors),
    ...g.covariates.flatMap((c) => c.columns),
  ]);
  // (not the weight, the known classes' columns, or columns named as a latent class variable)
  const knownCols = g.classes.flatMap((c) => (c.known ? [c.known.column] : []));
  const declared =
    use ??
    names.filter(
      (n) => n !== g.weight && !knownCols.includes(n) && !classNames.includes(n.toLowerCase()),
    );
  for (const l of latents)
    for (const col of l.indicators) {
      const i = indicators.get(col);
      if (i && i.by !== l.by)
        nope(`${col}’s intercept differing by another class variable than its factor`);
      if (!i) ensureIndicator(col, l.by);
    }
  for (const col of declared) {
    if (indicators.has(col)) continue;
    if (predictors.has(col) && !scale.has(col)) continue;
    if (g.classes.length > 1 && !outcomes.has(col))
      nope(`${col}, not assigned to a latent class variable (MODEL c: …)`);
    if (g.classes.length > 1) continue;
    ensureIndicator(col, classNames[0]);
  }
  for (const [col, cv] of varBy) {
    const i = indicators.get(col);
    if (!i) nope(`the variance of ${col}, which is not an outcome`);
    i!.varianceBy = cv;
  }
  for (const i of indicators.values()) {
    if (i.fixed && i.scale !== 'continuous' && i.scale !== 'categorical')
      nope(`a fixed value for ${i.column}`);
    if (g.classes.length > 1 && i.scale !== 'continuous' && i.scale !== 'categorical')
      nope(`${i.column} (${i.scale}) with several latent class variables`);
  }
  // Order the indicators as the data's columns.
  g.indicators = names.filter((n) => indicators.has(n)).map((n) => indicators.get(n)!);
  if (parsedLabels.size) {
    // which latent class variable is measured like which: the earliest one sharing a label
    const order = (cv: string) => classNames.indexOf(cv);
    for (const keys of parsedLabels.values()) {
      const cvs = [...new Set(keys.map((k) => k.split('|')[0]))].sort(
        (a, b) => order(a) - order(b),
      );
      for (const other of cvs.slice(1)) {
        const c = g.classes.find((x) => x.name === other)!;
        if (c.sameAs && c.sameAs !== cvs[0])
          nope(`${other} measured like two latent class variables`);
        c.sameAs = cvs[0];
      }
    }
    // the labels must be exactly those of the same measurement at each occasion
    const seen = new Map<string, Set<string>>();
    for (const keys of parsedLabels.values())
      for (const key of keys) {
        const [, , tok] = key.split('|');
        const col = tok.split('$')[0];
        seen.set(col, (seen.get(col) ?? new Set()).add(tok));
      }
    const tokens = (i: GuidedIndicator) => [...(seen.get(i.column) ?? [i.column])].sort();
    const want = invarianceLabels(g, tokens);
    const groups = (m: Map<string, string[]>) =>
      [...m.values()].map((ks) => [...ks].sort().join(',')).sort();
    const wantGroups = new Map<string, string[]>();
    for (const [key, n] of want)
      wantGroups.set(String(n), [...(wantGroups.get(String(n)) ?? []), key]);
    if (groups(parsedLabels).join(';') !== groups(wantGroups).join(';'))
      nope('equality labels other than the same measurement at each occasion');
  }
  g.regressions = regs;
  if (latents.length) g.latents = latents;
  return { guided: g, starts };
}

// ---------------------------------------------------------------------------------------------------------------
// What a fitted specification says, in words and as a diagram: read from the parsed model (any syntax the card fits),
// so the guided form and the syntax are described alike.

const BLOCK_WORD: Record<string, string> = {
  cat: 'binary / ordinal',
  nominal: 'nominal',
  normal: 'continuous',
  mvn: 'continuous',
  censored: 'censored',
  count: 'count (Poisson)',
  zip: 'count, zero-inflated',
  nb: 'count, negative binomial',
};
const listWords = (xs: string[]) =>
  xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
const classOf = (name: string) => name.split('#')[0];

/** The model in sentences, one per aspect (classes, outcomes, covariates, regressions, what differs, fixed values). */
export function explainMixture(p: MixtureParse): string[] {
  const { spec } = p;
  const names = p.classes.map((c) => c.name);
  const isClass = (s: string) => names.includes(classOf(s));
  const out: string[] = [];
  const joint = p.classes.reduce((a, c) => a * c.k, 1);
  const classWords = p.classes.map(
    (c) => `${c.name} with ${c.k} classes${c.known ? ' (known: an observed grouping)' : ''}`,
  );
  out.push(
    `${p.classes.length === 1 ? 'Latent class variable' : 'Latent class variables'}: ${listWords(classWords)}${
      p.classes.length > 1 ? `; ${joint} joint classes` : ''
    }.`,
  );
  const byType = new Map<string, string[]>();
  for (const b of spec.blocks) {
    const w = BLOCK_WORD[b.type] ?? b.type;
    const have = byType.get(w) ?? [];
    byType.set(w, [...have, ...b.y.filter((y) => !have.includes(y))]);
  }
  if (byType.size) {
    const parts = [...byType].map(([w, ys]) => `${listWords(ys)} (${w})`);
    out.push(`Observed outcomes: ${parts.join('; ')}.`);
  }
  const rows = spec.report;
  const factors = new Map<string, string[]>();
  for (const r of rows.filter((x) => x.op === '=~')) {
    const have = factors.get(r.lhs) ?? [];
    if (!have.includes(r.rhs)) factors.set(r.lhs, [...have, r.rhs]);
  }
  // (growth factors: factors whose loadings are all fixed, at the time scores, sharing their measures)
  const loadingsFixed = (f: string) =>
    rows.filter((x) => x.op === '=~' && x.lhs === f).every((x) => x.fixed);
  const valueOf = (r: MixtureReportRow) =>
    r.slot === undefined ? undefined : (spec.slots[r.slot]?.c ?? undefined);
  const growth = new Map<string, string[]>();
  for (const [f, ys] of factors) {
    if (!loadingsFixed(f)) continue;
    const key = ys.join(' ');
    growth.set(key, [...(growth.get(key) ?? []), f]);
  }
  const fmt = (v: number) => String(Math.round(v * 1000) / 1000);
  for (const [f, ys] of factors) {
    const g = growth.get(ys.join(' '));
    if (g && g.length > 1) {
      if (g[0] !== f) continue;
      const slope = rows.filter((x) => x.op === '=~' && x.lhs === g[1] && x.at.every((a) => !a));
      const times = slope.map(valueOf).filter((v): v is number => v !== undefined);
      const when = times.length === ys.length ? ` at times ${listWords(times.map(fmt))}` : '';
      out.push(`Growth factors ${listWords(g)} of the repeated measures ${listWords(ys)}${when}.`);
    } else out.push(`Factor ${f}, measured by ${listWords(ys)}.`);
  }
  // (a factor's variance fixed for all classes: f@0, no variation within a class)
  const zero: string[] = [];
  for (const f of factors.keys()) {
    const r = rows.find(
      (x) => x.op === '~~' && x.lhs === f && x.rhs === f && x.at.every((a) => !a),
    );
    if (!r?.fixed) continue;
    const v = valueOf(r);
    if (v === 0) zero.push(f);
    else if (v !== undefined) out.push(`The variance of ${f} is fixed at ${fmt(v)}.`);
  }
  if (zero.length) {
    const many = zero.length > 1;
    const lcga = many && zero.every((f) => [...growth.values()].some((g) => g.includes(f)));
    out.push(
      `${many ? 'The variances' : 'The variance'} of ${listWords(zero)} ${many ? 'are' : 'is'} fixed at 0: ` +
        `no variation within a class, the classes differ only in ${many ? 'their means' : 'its mean'}` +
        `${lcga ? ' (latent class growth analysis)' : ''}.`,
    );
  }
  const cov = new Map<string, string[]>();
  const assoc: string[] = [];
  // (a regression of a latent class variable specific to the classes of a third: "differs by")
  const differBy = new Map<string, Set<string>>();
  const third = (r: MixtureReportRow, own: string[]) =>
    r.at.flatMap((a, i) => (a > 0 && !own.includes(names[i]) ? [names[i]] : []));
  const regs = new Map<string, { xs: string[]; vary: string[] }>();
  for (const r of rows) {
    if (r.op !== '~' && r.op !== '~~') continue;
    if (isClass(r.lhs)) {
      const c = classOf(r.lhs);
      let key: string;
      if (isClass(r.rhs)) {
        key = r.op === '~~' ? `${c} with ${classOf(r.rhs)}` : `${c} on ${classOf(r.rhs)}`;
        if (!assoc.includes(key)) assoc.push(key);
      } else if (r.op === '~') {
        key = `cov ${c}`;
        const have = cov.get(c) ?? [];
        if (!have.includes(r.rhs)) cov.set(c, [...have, r.rhs]);
      } else continue;
      const by = third(r, [c, isClass(r.rhs) ? classOf(r.rhs) : '']);
      if (by.length) differBy.set(key, new Set([...(differBy.get(key) ?? []), ...by]));
      continue;
    }
    if (r.op === '~') {
      const e = regs.get(r.lhs) ?? { xs: [], vary: [] };
      if (!e.xs.includes(r.rhs)) e.xs.push(r.rhs);
      if (r.at.some((a) => a > 0) && !e.vary.includes(r.rhs)) e.vary.push(r.rhs);
      regs.set(r.lhs, e);
    }
  }
  const byWords = (key: string) => {
    const by = differBy.get(key);
    return by ? listWords([...by]) : '';
  };
  for (const [c, xs] of cov) {
    const by = byWords(`cov ${c}`);
    const vary = by ? `; the effects differ between the classes of ${by}` : '';
    out.push(
      `Class membership of ${c} predicted by ${listWords(xs)} (multinomial logit against the last class)${vary}.`,
    );
  }
  if (assoc.length) {
    const how = p.parameterization === 'loglinear' ? ' (loglinear)' : '';
    const words = assoc.map((a) => (byWords(a) ? `${a} (differing by ${byWords(a)})` : a));
    out.push(`Associations between latent class variables: ${listWords(words)}${how}.`);
  }
  // (means or thresholds shared by indicators of different latent class variables, class by class: the same
  // measurement at each occasion)
  const shared = new Map<string, MixtureReportRow[]>();
  for (const r of rows) {
    if ((r.op !== '|' && r.op !== '~1') || r.fixed || r.slot === undefined) continue;
    if (!r.at.some((a) => a > 0) || isClass(r.lhs)) continue;
    const t = spec.slots[r.slot]?.t ?? [];
    const key = t.length ? `t${t.join(',')}` : `s${r.slot}`;
    shared.set(key, [...(shared.get(key) ?? []), r]);
  }
  const alike = new Map<string, { a: string[]; b: string[]; ops: Set<string> }>();
  const cvOf = (r: MixtureReportRow) => names[r.at.findIndex((a) => a > 0)];
  for (const group of shared.values()) {
    const cvs = [...new Set(group.map(cvOf))].sort((x, y) => names.indexOf(x) - names.indexOf(y));
    if (cvs.length < 2) continue;
    for (const other of cvs.slice(1)) {
      const key = `${other}|${cvs[0]}`;
      const e = alike.get(key) ?? { a: [], b: [], ops: new Set<string>() };
      for (const r of group) {
        const side = cvOf(r) === cvs[0] ? e.a : cvOf(r) === other ? e.b : null;
        if (side && !side.includes(r.lhs)) side.push(r.lhs);
        e.ops.add(r.op);
      }
      alike.set(key, e);
    }
  }
  for (const [key, e] of alike) {
    const [other, first] = key.split('|');
    const pos = (y: string) => spec.columns.indexOf(y);
    e.a.sort((x, y) => pos(x) - pos(y));
    e.b.sort((x, y) => pos(x) - pos(y));
    const what = e.ops.size > 1 ? 'means or thresholds' : e.ops.has('|') ? 'thresholds' : 'means';
    out.push(
      `${other} is measured like ${first}: ${listWords(e.b)} have the same ${what} as ${listWords(e.a)}, class by class (measurement invariance across occasions).`,
    );
  }
  for (const [y, e] of regs) {
    let slopes = 'the slopes are equal in all classes';
    if (e.vary.length === e.xs.length) slopes = 'the slopes differ between classes';
    else if (e.vary.length)
      slopes = `the slope of ${listWords(e.vary)} differs between classes, the others are equal`;
    out.push(`${y} regressed on ${listWords(e.xs)}; ${slopes}.`);
  }
  // What differs between classes, and what is fixed.
  const differs = new Map<string, Set<string>>();
  const fixed = new Map<string, string[]>();
  const word = (op: string) => {
    if (op === '|') return 'thresholds';
    if (op === '~1') return 'means';
    if (op === '~~') return 'variances';
    if (op === '=~') return 'loadings';
    return '';
  };
  for (const r of rows) {
    if (isClass(r.lhs) || !r.at.some((a) => a > 0) || r.op === '~') continue;
    const at = r.at
      .map((a, i) => (a ? `${names[i]}#${a}` : ''))
      .filter(Boolean)
      .join(' ');
    if (r.fixed && r.slot !== undefined) {
      const v = spec.slots[r.slot]?.c;
      const key =
        r.op === '|'
          ? `${r.lhs}$${r.rhs.slice(1)}`
          : r.op === '~1'
            ? `The mean of ${r.lhs}`
            : r.op === '~~'
              ? `The variance of ${r.lhs}`
              : r.lhs;
      if (v !== null && v !== undefined)
        fixed.set(key, [...(fixed.get(key) ?? []), `${Math.round(v * 1000) / 1000} in ${at}`]);
      continue;
    }
    const w = word(r.op);
    if (!w || (r.op === '~~' && r.lhs !== r.rhs)) continue;
    const by = r.at
      .map((a, i) => (a ? names[i] : ''))
      .filter(Boolean)
      .join(' × ');
    // (grouped by kind and by the class variables: "means of y1, y2 and y3 (by c)")
    const key = names.length > 1 ? `${w}\u0000${by}` : w;
    const set = differs.get(key) ?? new Set<string>();
    set.add(r.lhs);
    differs.set(key, set);
  }
  if (differs.size) {
    const parts = [...differs].map(([k, vars]) => {
      const [w, by] = k.split('\u0000');
      return `${w} of ${listWords([...vars])}${by ? ` (by ${by})` : ''}`;
    });
    out.push(
      `Differ between classes: ${parts.join('; ')}. Everything else is equal across classes.`,
    );
  }
  for (const [k, vs] of fixed)
    out.push(`${k}${k.startsWith('The ') ? ' is' : ''} fixed at ${listWords(vs)}.`);
  const trick = [...fixed].some(([k, vs]) => k.includes('$') && vs.some((v) => /^-?15 /.test(v)));
  if (trick)
    out.push(
      'A threshold fixed at ±15 gives the item probability 0 or 1 in that class: the class is the observed category itself (Mplus’s way of putting observed variables into a loglinear model).',
    );
  const how =
    p.parameterization === 'logit'
      ? 'class probabilities as multinomial logits'
      : p.parameterization === 'loglinear'
        ? 'class probabilities as a loglinear model'
        : 'class probabilities as probabilities';
  const weight = spec.weight
    ? `; each row counts as many cases as its frequency weight ${spec.weight}`
    : '';
  out.push(`${spec.theta.length} free parameters; ${how}${weight}.`);
  return out;
}

/** A node of the model diagram: an observed variable (box), a latent class variable (circle) or a factor (ellipse). */
export interface DiagramNode {
  id: string;
  kind: 'observed' | 'class' | 'factor';
  role: 'covariate' | 'latent' | 'outcome';
}
/** An arrow (from → to) or a two-headed association (with). */
export interface DiagramEdge {
  from: string;
  to: string;
  kind: 'arrow' | 'with';
}

/** The diagram of a parsed model, drawn as Mplus draws mixtures: a class variable points at what it changes. */
export function mixtureDiagram(p: MixtureParse): { nodes: DiagramNode[]; edges: DiagramEdge[] } {
  const { spec } = p;
  const names = p.classes.map((c) => c.name);
  const isClass = (s: string) => names.includes(classOf(s));
  const nodes = new Map<string, DiagramNode>();
  const edges: DiagramEdge[] = [];
  const addEdge = (e: DiagramEdge) => {
    if (!edges.some((x) => x.from === e.from && x.to === e.to && x.kind === e.kind)) edges.push(e);
  };
  const obs = (x: string) => {
    if (!nodes.has(x)) nodes.set(x, { id: x, kind: 'observed', role: 'covariate' });
  };
  for (const c of names) nodes.set(c, { id: c, kind: 'class', role: 'latent' });
  const factorNames = new Set(spec.report.filter((r) => r.op === '=~').map((r) => r.lhs));
  for (const f of factorNames) nodes.set(f, { id: f, kind: 'factor', role: 'latent' });
  for (const y of new Set(spec.blocks.flatMap((b) => b.y)))
    nodes.set(y, { id: y, kind: 'observed', role: 'outcome' });
  // A class variable points at the outcomes whose parameters it changes; a factor at its indicators.
  // (from the reported parameters, not the blocks: a factor mixture's items depend on the class only through the
  //  factor mean, and get no arrow of their own)
  const outcomes = new Set(spec.blocks.flatMap((b) => b.y));
  for (const r of spec.report)
    if (
      outcomes.has(r.lhs) &&
      (r.op === '~1' || r.op === '|' || (r.op === '~~' && r.lhs === r.rhs))
    )
      r.at.forEach((a, i) => {
        if (a) addEdge({ from: names[i], to: r.lhs, kind: 'arrow' });
      });
  for (const r of spec.report) {
    if (r.op === '=~') {
      addEdge({ from: r.lhs, to: r.rhs, kind: 'arrow' });
    } else if (r.op === '~') {
      const lhs = classOf(r.lhs);
      const rhs = isClass(r.rhs) ? classOf(r.rhs) : r.rhs;
      if (lhs === rhs) continue;
      obs(rhs);
      obs(lhs);
      addEdge({ from: rhs, to: lhs, kind: 'arrow' });
      // (a class-specific slope: the class variable also points at the outcome)
      if (!isClass(r.lhs))
        r.at.forEach((a, i) => {
          if (a) addEdge({ from: names[i], to: lhs, kind: 'arrow' });
        });
    } else if (r.op === '~~' && r.lhs !== r.rhs && !r.fixed) {
      const a = isClass(r.lhs) ? classOf(r.lhs) : r.lhs;
      const b = isClass(r.rhs) ? classOf(r.rhs) : r.rhs;
      if (a !== b && nodes.has(a) && nodes.has(b)) addEdge({ from: a, to: b, kind: 'with' });
    } else if (r.op === '~1' && factorNames.has(r.lhs)) {
      r.at.forEach((a, i) => {
        if (a) addEdge({ from: names[i], to: r.lhs, kind: 'arrow' });
      });
    }
  }
  spec.classes.forEach((c, i) => {
    for (const x of c.covariates) {
      obs(x);
      addEdge({ from: x, to: names[i], kind: 'arrow' });
    }
  });
  return { nodes: [...nodes.values()], edges };
}

/** A guided model read from a project file, or null when it is not one (anything else is dropped). */
export function readGuided(raw: unknown): GuidedMixture | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, max = 80) => (typeof v === 'string' ? v.slice(0, max) : '');
  const strs = (v: unknown) =>
    Array.isArray(v)
      ? v
          .filter((x) => typeof x === 'string')
          .slice(0, 200)
          .map((x) => str(x))
      : [];
  const arr = (v: unknown) => (Array.isArray(v) ? v.slice(0, 200) : []);
  const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const classes = arr(r.classes)
    .map(obj)
    .filter((c) => typeof c.name === 'string' && Number.isInteger(c.k))
    .slice(0, 4)
    .map((c) => {
      const out: GuidedMixture['classes'][number] = {
        name: str(c.name, 8),
        k: Math.max(2, Math.min(12, c.k as number)),
      };
      const kn = obj(c.known);
      if (typeof kn.column === 'string' && Array.isArray(kn.values))
        out.known = {
          column: str(kn.column),
          values: kn.values
            .filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
            .slice(0, 12),
        };
      if (typeof c.sameAs === 'string') out.sameAs = str(c.sameAs, 8);
      return out;
    });
  if (!classes.length) return null;
  const scales = new Set(SCALES.map((s) => s.id));
  const g: GuidedMixture = {
    classes,
    indicators: arr(r.indicators)
      .map(obj)
      .filter((i) => typeof i.column === 'string' && scales.has(i.scale as IndicatorScale))
      .map((i) => {
        const out: GuidedIndicator = {
          column: str(i.column),
          scale: i.scale as IndicatorScale,
          by: str(i.by, 8) || classes[0].name,
        };
        if (typeof i.varianceBy === 'string') out.varianceBy = str(i.varianceBy, 8);
        if (i.interceptVaries === true) out.interceptVaries = true;
        if (Array.isArray(i.fixed))
          out.fixed = i.fixed
            .slice(0, 12)
            .map((x) => (typeof x === 'number' && Number.isFinite(x) ? x : null));
        return out;
      }),
    covariates: arr(r.covariates)
      .map(obj)
      .map((c) => {
        const out: GuidedMixture['covariates'][number] = {
          classVar: str(c.classVar, 8),
          columns: strs(c.columns),
        };
        if (typeof c.by === 'string') out.by = str(c.by, 8);
        return out;
      }),
    latents: arr(r.latents)
      .map(obj)
      .filter((l) => (l.kind === 'factor' || l.kind === 'growth') && Array.isArray(l.names))
      .slice(0, 10)
      .map((l) => {
        const out: GuidedLatent = {
          kind: l.kind as GuidedLatent['kind'],
          names: strs(l.names)
            .slice(0, 3)
            .map((x) => x.slice(0, 8)),
          indicators: strs(l.indicators),
          by: str(l.by, 8) || classes[0].name,
        };
        if (Array.isArray(l.times))
          out.times = l.times
            .filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
            .slice(0, 200);
        if (l.varianceVaries === true) out.varianceVaries = true;
        if (l.loadingsVary === true) out.loadingsVary = true;
        if (l.varianceZero === true) out.varianceZero = true;
        return out;
      }),
    regressions: arr(r.regressions)
      .map(obj)
      .filter((x) => typeof x.outcome === 'string')
      .map((x) => ({
        outcome: str(x.outcome),
        predictors: strs(x.predictors),
        by: str(x.by, 8) || classes[0].name,
        varying: strs(x.varying),
      })),
    associations: arr(r.associations)
      .map(obj)
      .map((a) => {
        const out: GuidedMixture['associations'][number] = {
          from: str(a.from, 8),
          to: str(a.to, 8),
        };
        if (typeof a.by === 'string') out.by = str(a.by, 8);
        return out;
      }),
    within: arr(r.within)
      .filter(
        (p): p is [string, string] =>
          Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'string'),
      )
      .map(([a, b]) => [str(a), str(b)] as [string, string]),
    parameterization: (['logit', 'loglinear', 'probability'] as const).includes(
      r.parameterization as 'logit',
    )
      ? (r.parameterization as GuidedMixture['parameterization'])
      : 'logit',
  };
  if (!g.latents?.length) delete g.latents;
  if (typeof r.weight === 'string' && r.weight) g.weight = str(r.weight);
  if (typeof r.missing === 'string' && r.missing) g.missing = str(r.missing, 200);
  return g;
}
