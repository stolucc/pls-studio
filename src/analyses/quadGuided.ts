// The integration card's guided form as data: the type of each outcome (normal, binary/ordinal, counts, censored),
// factors with their indicators, growth factors with their time scores (and the growth of an inflation part),
// latent interactions (XWITH), regressions, and the integration rule; written as the card's Mplus syntax, and read
// back from syntax the form can show (anything else stays syntax, with the reason).

export type QuadScale =
  | 'continuous'
  | 'categorical'
  | 'count'
  | 'count-zi'
  | 'count-nb'
  | 'count-zinb'
  | 'censored-below'
  | 'censored-above'
  | 'censored-below-inflated'
  | 'censored-above-inflated';

export const QUAD_SCALES: { id: QuadScale; label: string }[] = [
  { id: 'continuous', label: 'Continuous (normal)' },
  { id: 'categorical', label: 'Binary / ordinal' },
  { id: 'count', label: 'Count (Poisson)' },
  { id: 'count-zi', label: 'Count, zero-inflated Poisson' },
  { id: 'count-nb', label: 'Count, negative binomial' },
  { id: 'count-zinb', label: 'Count, zero-inflated neg. binomial' },
  { id: 'censored-below', label: 'Censored from below (floor)' },
  { id: 'censored-above', label: 'Censored from above (ceiling)' },
  { id: 'censored-below-inflated', label: 'Censored from below, inflated' },
  { id: 'censored-above-inflated', label: 'Censored from above, inflated' },
];
/** Scales with an inflation part (y#1: the chance of a structural zero, or of being at the limit). */
export const inflated = (s: QuadScale | undefined) =>
  s === 'count-zi' ||
  s === 'count-zinb' ||
  s === 'censored-below-inflated' ||
  s === 'censored-above-inflated';

export interface QuadFactor {
  name: string;
  indicators: string[];
  /** The scale: the variance fixed at 1 and every loading free (absent: the first loading fixed at 1, Mplus's default). */
  unitVariance?: boolean;
}
export interface QuadGrowth {
  /** Intercept, slope (and quadratic) growth factors. */
  names: string[];
  indicators: string[];
  times: number[];
  /** The growth of the indicators' inflation parts (y#1). */
  inflation?: boolean;
  /** Growth factors whose variance is fixed at 0 (a fixed effect only). */
  zeroVariance: string[];
}
export interface QuadProduct {
  name: string;
  a: string;
  b: string;
}
export interface QuadRegression {
  outcome: string;
  predictors: string[];
}
export interface GuidedQuad {
  scales: Record<string, QuadScale>;
  factors: QuadFactor[];
  growth: QuadGrowth[];
  products: QuadProduct[];
  regressions: QuadRegression[];
  /** Covariances fixed at 0 (pairs of latent variables, which otherwise covary). */
  zeroCovariances: [string, string][];
  link: 'logit' | 'probit';
  estimator: 'MLR' | 'ML';
  integration: { type: 'rect' | 'gh' | 'mc'; points?: number; adaptive: boolean };
}

export const emptyQuad = (): GuidedQuad => ({
  scales: {},
  factors: [],
  growth: [],
  products: [],
  regressions: [],
  zeroCovariances: [],
  link: 'logit',
  estimator: 'MLR',
  integration: { type: 'rect', adaptive: true },
});

export class NotGuidedQuad extends Error {}
const nope = (why: string): never => {
  throw new NotGuidedQuad(why);
};

/** The latent variables: factors, growth factors and products. */
export const quadLatents = (g: GuidedQuad): string[] => [
  ...g.factors.map((f) => f.name),
  ...g.growth.flatMap((x) => x.names),
  ...g.products.map((p) => p.name),
];
/** The columns the model uses, in the data's order. */
export function quadColumnsUsed(g: GuidedQuad, names: string[]): string[] {
  const lat = new Set(quadLatents(g));
  const used = new Set<string>([
    ...g.factors.flatMap((f) => f.indicators),
    ...g.growth.flatMap((x) => x.indicators),
    ...g.regressions.flatMap((r) => [r.outcome, ...r.predictors]).filter((v) => !lat.has(v)),
  ]);
  return names.filter((n) => used.has(n));
}
/** A name not yet used by a column or latent variable. */
export function freshLatent(g: GuidedQuad, names: string[], base: string): string {
  const taken = new Set([
    ...names.map((n) => n.toLowerCase()),
    ...quadLatents(g).map((n) => n.toLowerCase()),
  ]);
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}${i}`.toLowerCase())) return `${base}${i}`;
}

/** A list of columns, consecutive runs of the data's columns written as ranges (y1-y5). */
function listText(cols: string[], names: string[]): string {
  const idx = cols.map((c) => names.indexOf(c));
  const out: string[] = [];
  for (let i = 0; i < cols.length; ) {
    let j = i;
    while (j + 1 < cols.length && idx[j] >= 0 && idx[j + 1] === idx[j] + 1) j++;
    out.push(j - i >= 2 ? `${cols[i]}-${cols[j]}` : cols.slice(i, j + 1).join(' '));
    i = j + 1;
  }
  return out.join(' ');
}
const num = (v: number) => String(Math.round(v * 1e6) / 1e6);

export function quadToSyntax(g: GuidedQuad, names: string[]): string {
  const used = quadColumnsUsed(g, names);
  const scaleOf = (c: string): QuadScale => g.scales[c] ?? 'continuous';
  const lines: string[] = [];
  const cat = used.filter((c) => scaleOf(c) === 'categorical');
  if (cat.length) lines.push(`CATEGORICAL = ${listText(cat, names)};`);
  // (each kind's columns then its option in parentheses; the Poisson ones last, without one)
  const runs = (kinds: [QuadScale, string][]) =>
    kinds
      .map(([k, code]) => {
        const cs = used.filter((c) => scaleOf(c) === k);
        return cs.length ? `${listText(cs, names)}${code ? ` (${code})` : ''}` : '';
      })
      .filter(Boolean)
      .join(' ');
  const count = runs([
    ['count-zi', 'i'],
    ['count-nb', 'nb'],
    ['count-zinb', 'nbi'],
    ['count', ''],
  ]);
  if (count) lines.push(`COUNT = ${count};`);
  const cens = runs([
    ['censored-below', 'b'],
    ['censored-above', 'a'],
    ['censored-below-inflated', 'bi'],
    ['censored-above-inflated', 'ai'],
  ]);
  if (cens) lines.push(`CENSORED = ${cens};`);
  const analysis: string[] = [];
  if (g.products.length) analysis.push('TYPE = RANDOM;', 'ALGORITHM = INTEGRATION;');
  if (g.estimator === 'ML') analysis.push('ESTIMATOR = ML;');
  if (g.link === 'probit') analysis.push('LINK = PROBIT;');
  const it = g.integration;
  if (it.type === 'gh') analysis.push(`INTEGRATION = GAUSSHERMITE (${it.points ?? 15});`);
  else if (it.type === 'mc')
    analysis.push(`INTEGRATION = MONTECARLO${it.points ? ` (${it.points})` : ''};`);
  else if (it.points && it.points !== 15) analysis.push(`INTEGRATION = ${it.points};`);
  if (!it.adaptive) analysis.push('ADAPTIVE = OFF;');
  if (analysis.length) lines.push(`ANALYSIS: ${analysis[0]}`, ...analysis.slice(1));
  lines.push('MODEL:');
  for (const f of g.factors) {
    if (!f.indicators.length) continue;
    lines.push(`${f.name} BY ${listText(f.indicators, names)}${f.unitVariance ? '*' : ''};`);
    if (f.unitVariance) lines.push(`${f.name}@1;`);
  }
  for (const x of g.growth) {
    if (!x.indicators.length) continue;
    const hash = x.inflation ? '#1' : '';
    lines.push(
      `${x.names.join(' ')} | ${x.indicators.map((y, i) => `${y}${hash}@${num(x.times[i] ?? i)}`).join(' ')};`,
    );
    for (const v of x.zeroVariance) lines.push(`${v}@0;`);
  }
  for (const p of g.products) lines.push(`${p.name} | ${p.a} XWITH ${p.b};`);
  // (outcomes with the same predictors in one statement)
  const groups: { ys: string[]; xs: string[] }[] = [];
  for (const r of g.regressions) {
    if (!r.predictors.length) continue;
    const same = groups.find((q) => q.xs.join() === r.predictors.join());
    if (same) same.ys.push(r.outcome);
    else groups.push({ ys: [r.outcome], xs: [...r.predictors] });
  }
  const lat = new Set(quadLatents(g));
  const anyText = (vs: string[]) =>
    vs.some((v) => lat.has(v)) ? vs.join(' ') : listText(vs, names);
  for (const q of groups) lines.push(`${anyText(q.ys)} ON ${anyText(q.xs)};`);
  for (const [a, b] of g.zeroCovariances) lines.push(`${a} WITH ${b}@0;`);
  return lines.join('\n');
}

const SECTION =
  /^\s*(TITLE|DATA|VARIABLE|ANALYSIS|MODEL|OUTPUT|SAVEDATA|PLOT|DEFINE|MONTECARLO)\s*:\s*/i;
const name = /^[A-Za-z_][\w.]*$/;

/** Read a model the form can show; NotGuidedQuad (with the reason) otherwise. */
export function syntaxToGuidedQuad(syntax: string, names: string[]): GuidedQuad {
  const g = emptyQuad();
  const lc = (s: string) => s.toLowerCase();
  const colOf = (s: string) => names.find((n) => lc(n) === lc(s));
  let text = syntax.replace(/!.*$/gm, ' ');
  const m = /\bMODEL\s*:/i.exec(text);
  if (!m) nope('no MODEL section');
  const decl = text.slice(0, m!.index);
  text = text.slice(m!.index + m![0].length);
  if (/\bMODEL\s+(PRIORS|CONSTRAINT|TEST|INDIRECT)\s*:/i.test(text))
    nope('MODEL PRIORS, CONSTRAINT, TEST or INDIRECT');
  if (/\b(DEFINE|DATA\s+\w+)\s*:/i.test(decl)) nope('DEFINE or a DATA transformation');
  const expand = (list: string, latents: string[] = []): string[] => {
    const out: string[] = [];
    for (const tok of list.trim().split(/\s+/).filter(Boolean)) {
      const r = /^([A-Za-z_][\w.]*)-([A-Za-z_][\w.]*)$/.exec(tok);
      if (r) {
        const a = names.findIndex((n) => lc(n) === lc(r[1]));
        const b = names.findIndex((n) => lc(n) === lc(r[2]));
        if (a < 0 || b < a) nope(`the list ${tok}`);
        out.push(...names.slice(a, b + 1));
        continue;
      }
      if (!name.test(tok)) nope(`“${tok}” (labels, starting or fixed values)`);
      const lat = latents.find((l) => lc(l) === lc(tok));
      const col = colOf(tok);
      if (lat) out.push(lat);
      else if (col) out.push(col);
      else nope(`${tok}, which is not a column`);
    }
    return out;
  };
  const setScale = (cols: string[], s: QuadScale) => cols.forEach((c) => (g.scales[c] = s));
  for (const raw0 of decl.split(';')) {
    const raw = raw0.replace(SECTION, '').trim();
    if (!raw) continue;
    const o = /^([A-Za-z]+)\s*(?:=|\s+IS\s+|\s+ARE\s+)\s*([\s\S]*)$/i.exec(raw);
    if (!o) nope(`“${raw}”`);
    const key = o![1].toUpperCase();
    const value = o![2].trim();
    switch (key) {
      case 'CATEGORICAL':
        if (/\(/.test(value)) nope('3PL or 4PL items');
        setScale(expand(value), 'categorical');
        break;
      case 'COUNT':
      case 'CENSORED': {
        const codes: Record<string, QuadScale> =
          key === 'COUNT'
            ? { p: 'count', i: 'count-zi', nb: 'count-nb', nbi: 'count-zinb' }
            : {
                b: 'censored-below',
                a: 'censored-above',
                bi: 'censored-below-inflated',
                ai: 'censored-above-inflated',
              };
        for (const p of value.matchAll(/([^()]+?)(?:\(\s*([a-z]+)\s*\)|$)/gi)) {
          if (!p[1].trim()) continue;
          const code = lc(p[2] ?? (key === 'COUNT' ? 'p' : ''));
          if (!codes[code]) nope(`${key} = … (${p[2] ?? ''})`);
          setScale(expand(p[1]), codes[code]);
        }
        break;
      }
      case 'LINK':
        g.link = /^probit$/i.test(value)
          ? 'probit'
          : /^logit$/i.test(value)
            ? 'logit'
            : nope(`LINK = ${value}`);
        break;
      case 'ESTIMATOR':
        g.estimator = /^ml$/i.test(value)
          ? 'ML'
          : /^mlr$/i.test(value)
            ? 'MLR'
            : nope(`ESTIMATOR = ${value}`);
        break;
      case 'INTEGRATION': {
        const v = value.toUpperCase().replace(/\s+/g, '');
        const r = /^(STANDARD|GAUSSHERMITE|MONTECARLO)?(?:\((\d+)\))?$/.exec(v);
        if (/^\d+$/.test(v)) g.integration.points = Number(v);
        else if (r && (r[1] || r[2])) {
          g.integration.type =
            r[1] === 'GAUSSHERMITE' ? 'gh' : r[1] === 'MONTECARLO' ? 'mc' : 'rect';
          if (r[2]) g.integration.points = Number(r[2]);
          else if (g.integration.type === 'gh') g.integration.points = 15;
        } else nope(`INTEGRATION = ${value}`);
        if (g.integration.type === 'rect' && g.integration.points === 15)
          delete g.integration.points;
        break;
      }
      case 'ADAPTIVE':
        g.integration.adaptive = !/^OFF$/i.test(value);
        break;
      case 'TYPE':
        if (!/^(RANDOM|GENERAL|GENERAL\s+RANDOM|RANDOM\s+GENERAL)$/i.test(value))
          nope(`TYPE = ${value}`);
        break;
      case 'ALGORITHM':
      case 'NAMES':
      case 'USEVARIABLES':
      case 'USEVARIABLE':
      case 'USEVAR':
      case 'USEV':
      case 'PROCESSORS':
        break;
      default:
        nope(`the option ${key}`);
    }
  }
  // MODEL: factors, growth and products first (they name the latent variables), then the rest.
  const statements = text
    .split(';')
    .map((s) => s.replace(SECTION, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const rest: string[] = [];
  for (const s of statements) {
    const by = /^([A-Za-z_][\w.]*) BY (.+?)(\*)?$/i.exec(s);
    const growth = /^((?:[A-Za-z_][\w.]* ){1,2}[A-Za-z_][\w.]*) \| (.+)$/i.exec(s);
    const xw = /^([A-Za-z_][\w.]*) \| ([A-Za-z_][\w.]*) XWITH ([A-Za-z_][\w.]*)$/i.exec(s);
    if (by) {
      if (colOf(by[1])) nope(`${by[1]} BY …: ${by[1]} is a column`);
      if (/[@*(]/.test(by[2])) nope('fixed or starting loadings, or labels');
      g.factors.push({
        name: by[1],
        indicators: expand(by[2]),
        ...(by[3] ? { unitVariance: true } : {}),
      });
    } else if (xw) {
      g.products.push({ name: xw[1], a: xw[2], b: xw[3] });
    } else if (growth) {
      const gn = growth[1].split(' ');
      if (gn.length < 2) nope('a random effect of one name (a random slope)');
      const items: string[] = [];
      const times: number[] = [];
      let infl: boolean | null = null;
      for (const tok of growth[2].split(' ')) {
        const t = /^([A-Za-z_][\w.]*)(#1)?@(-?[\d.]+)$/.exec(tok);
        if (!t) nope(`the time score “${tok}” (each written y@t)`);
        const col = colOf(t![1]) ?? nope(`${t![1]}, which is not a column`);
        const isInfl = !!t![2];
        if (infl !== null && infl !== isInfl)
          nope('a growth model mixing outcomes and their inflation parts');
        infl = isInfl;
        items.push(col);
        times.push(Number(t![3]));
      }
      g.growth.push({
        names: gn,
        indicators: items,
        times,
        zeroVariance: [],
        ...(infl ? { inflation: true } : {}),
      });
    } else rest.push(s);
  }
  const latents = quadLatents(g);
  for (const p of g.products)
    for (const v of [p.a, p.b])
      if (!latents.includes(v)) nope(`${p.name} | … XWITH …: ${v} is not a factor of the model`);
  for (const s of rest) {
    if (s.includes('|')) nope(`a random slope or random effect (“${s}”)`);
    const on = /^(.+?) ON (.+)$/i.exec(s);
    const zv = /^([A-Za-z_][\w.]*)@0$/.exec(s);
    const unit = /^([A-Za-z_][\w.]*)@1$/.exec(s);
    const wz = /^([A-Za-z_][\w.]*) WITH ([A-Za-z_][\w.]*)@0$/i.exec(s);
    if (on) {
      if (/[@*(#]/.test(on[2]) || /[@*(#]/.test(on[1]))
        nope('labels, fixed or starting values in ON, or ON for an inflation part');
      const xs = expand(on[2], latents);
      for (const y of expand(on[1], latents)) {
        if (g.products.some((p) => p.name === y)) nope('a regression of a product');
        const r = g.regressions.find((q) => q.outcome === y);
        if (r) r.predictors.push(...xs.filter((x) => !r.predictors.includes(x)));
        else g.regressions.push({ outcome: y, predictors: [...xs] });
      }
    } else if (zv) {
      const x = g.growth.find((q) => q.names.includes(zv[1]));
      if (!x) nope(`${zv[1]}@0 (only a growth factor's variance is fixed at 0 in the form)`);
      x!.zeroVariance.push(zv[1]);
    } else if (unit) {
      const f = g.factors.find((q) => q.name === unit[1]);
      if (!f || !f.unitVariance) nope(`${unit[1]}@1 without freeing every loading (f BY y1-y5*)`);
    } else if (wz) {
      if (!latents.includes(wz[1]) || !latents.includes(wz[2]))
        nope(`${s} (a covariance of observed variables)`);
      g.zeroCovariances.push([wz[1], wz[2]]);
    } else nope(`“${s}” (means, thresholds, variances, covariances, labels or starting values)`);
  }
  for (const f of g.factors)
    if (f.unitVariance && !statements.some((s) => new RegExp(`^${f.name}@1$`, 'i').test(s)))
      nope(`${f.name} BY …* without fixing its variance (${f.name}@1)`);
  return g;
}

/** A guided model from an options file (null: none, or not a model). */
export function readGuidedQuad(raw: unknown): GuidedQuad | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const strs = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 500) : [];
  const objs = (v: unknown) =>
    Array.isArray(v)
      ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object').slice(0, 200)
      : [];
  const g = emptyQuad();
  if (r.scales && typeof r.scales === 'object')
    for (const [k, v] of Object.entries(r.scales as Record<string, unknown>))
      if (QUAD_SCALES.some((s) => s.id === v)) g.scales[k] = v as QuadScale;
  g.factors = objs(r.factors)
    .filter((f) => typeof f.name === 'string')
    .map((f) => ({
      name: f.name as string,
      indicators: strs(f.indicators),
      ...(f.unitVariance === true ? { unitVariance: true } : {}),
    }));
  g.growth = objs(r.growth).map((x) => ({
    names: strs(x.names),
    indicators: strs(x.indicators),
    times: Array.isArray(x.times)
      ? x.times.filter((t): t is number => typeof t === 'number' && Number.isFinite(t))
      : [],
    zeroVariance: strs(x.zeroVariance),
    ...(x.inflation === true ? { inflation: true } : {}),
  }));
  g.products = objs(r.products)
    .filter((p) => typeof p.name === 'string' && typeof p.a === 'string' && typeof p.b === 'string')
    .map((p) => ({ name: p.name as string, a: p.a as string, b: p.b as string }));
  g.regressions = objs(r.regressions)
    .filter((q) => typeof q.outcome === 'string')
    .map((q) => ({ outcome: q.outcome as string, predictors: strs(q.predictors) }));
  g.zeroCovariances = (Array.isArray(r.zeroCovariances) ? r.zeroCovariances : [])
    .filter(
      (p): p is [string, string] =>
        Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'string'),
    )
    .map(([a, b]) => [a, b] as [string, string]);
  if (r.link === 'probit') g.link = 'probit';
  if (r.estimator === 'ML') g.estimator = 'ML';
  const it = r.integration as Record<string, unknown> | undefined;
  if (it && typeof it === 'object') {
    if (it.type === 'gh' || it.type === 'mc') g.integration.type = it.type;
    if (
      typeof it.points === 'number' &&
      Number.isInteger(it.points) &&
      it.points > 0 &&
      it.points <= 100000
    )
      g.integration.points = it.points;
    if (it.adaptive === false) g.integration.adaptive = false;
  }
  return g;
}
