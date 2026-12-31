// The DSEM card's guided form: the common two-level dynamic SEM (Hamaker, Asparouhov & Muthén) and N = 1 time-series
// regressions, as choices an analyst knows (persons, occasions, outcomes, lags, random slopes, what predicts the random
// effects), written to the card's Mplus syntax and read back from it. Factors, three levels, cross-classified data,
// labels, priors and fixed values stay syntax: syntaxToGuidedDsem says which construct the form has no control for.

/** A within-level predictor of an outcome: an outcome's earlier value (lag ≥ 1) or a covariate column (lag 0). */
export interface DsemEffect {
  outcome: string;
  predictor: string;
  lag: number;
  /** The name of the random slope (it varies over the clusters); absent: a fixed slope. */
  random?: string;
}
export interface DsemOutcome {
  column: string;
  binary?: boolean;
  /** The name of the random log residual variance (it varies over the clusters); absent: one residual variance. */
  logv?: string;
}
export interface GuidedDsem {
  /** The clusters (persons) the occasions belong to; absent: one time series (N = 1). */
  cluster?: string;
  /** The occasions' time and its step: occasions a series skips are inserted as missing (Mplus TINTERVAL). */
  time?: { column: string; step: number };
  outcomes: DsemOutcome[];
  effects: DsemEffect[];
  /** Covariates centred at each cluster's own mean (DEFINE: CENTER x (GROUPMEAN)). */
  centred: string[];
  /** Between level: random effects (an outcome's name: its random intercept) regressed on cluster-level columns. */
  predicts: { target: string; predictors: string[] }[];
  /** Between level: whether the random effects covary (all pairs); Mplus's default: uncorrelated. */
  covary: boolean;
  /** Between level: cluster-level outcomes regressed on random effects. */
  distal: { column: string; predictors: string[] }[];
}

export const emptyDsem = (): GuidedDsem => ({
  outcomes: [],
  effects: [],
  centred: [],
  predicts: [],
  covary: false,
  distal: [],
});

export class NotGuidedDsem extends Error {}
const nope = (m: string): never => {
  throw new NotGuidedDsem(m);
};

const uniq = (xs: string[]) => [...new Set(xs)];
const lagName = (e: Pick<DsemEffect, 'predictor' | 'lag'>) =>
  e.lag > 0 ? `${e.predictor}&${e.lag}` : e.predictor;

/** The random effects, in the order the syntax declares them: random intercepts first, then slopes, log variances. */
export function dsemRandomEffects(g: GuidedDsem): string[] {
  if (!g.cluster) return [];
  return uniq([
    ...g.outcomes.map((o) => o.column),
    ...g.effects.flatMap((e) => (e.random ? [e.random] : [])),
    ...g.outcomes.flatMap((o) => (o.logv ? [o.logv] : [])),
  ]);
}

/** The covariates of the within level: predictors that are columns, not outcomes' lags. */
export const dsemWithinCovariates = (g: GuidedDsem) =>
  uniq(g.effects.filter((e) => e.lag === 0).map((e) => e.predictor));
/** The cluster-level columns: predictors of random effects, and cluster-level outcomes. */
export const dsemBetweenColumns = (g: GuidedDsem) =>
  uniq([...g.predicts.flatMap((p) => p.predictors), ...g.distal.map((d) => d.column)]);

/** A default name for a new random effect, not yet taken. */
export function freshName(g: GuidedDsem, base: string): string {
  const taken = new Set([
    ...dsemRandomEffects(g),
    ...g.outcomes.map((o) => o.column),
    ...dsemWithinCovariates(g),
    ...dsemBetweenColumns(g),
  ]);
  let name = base.slice(0, 8);
  for (let i = 2; taken.has(name); i++) name = `${base.slice(0, 6)}${i}`;
  return name;
}

/** The Mplus syntax of a guided model (estimation options stay the card's). */
export function dsemToSyntax(g: GuidedDsem): string {
  const L: string[] = [];
  const outs = g.outcomes.map((o) => o.column);
  const within = dsemWithinCovariates(g).filter((x) => !outs.includes(x));
  const between = dsemBetweenColumns(g);
  if (g.cluster) {
    L.push(`CLUSTER = ${g.cluster};`);
    if (within.length) L.push(`WITHIN = ${within.join(' ')};`);
    if (between.length) L.push(`BETWEEN = ${between.join(' ')};`);
  }
  const bin = g.outcomes.filter((o) => o.binary).map((o) => o.column);
  if (bin.length) L.push(`CATEGORICAL = ${bin.join(' ')};`);
  // (the furthest lag of each outcome another uses)
  const lags = outs
    .map(
      (y) =>
        [y, Math.max(0, ...g.effects.filter((e) => e.predictor === y).map((e) => e.lag))] as const,
    )
    .filter(([, k]) => k > 0);
  if (lags.length) L.push(`LAGGED = ${lags.map(([y, k]) => `${y}(${k})`).join(' ')};`);
  if (g.time) L.push(`TINTERVAL = ${g.time.column} (${g.time.step});`);
  if (g.centred.length) L.push('DEFINE:', `CENTER ${g.centred.join(' ')} (GROUPMEAN);`);
  // (random effects vary over clusters: one time series has none)
  const rnd = (e: DsemEffect) => (g.cluster ? e.random : undefined);
  const logv = (o: DsemOutcome) => (g.cluster ? o.logv : undefined);
  const random = g.effects.some(rnd) || g.outcomes.some(logv);
  if (g.cluster) L.push('ANALYSIS:', `TYPE = TWOLEVEL${random ? ' RANDOM' : ''};`);
  L.push('MODEL:');
  if (g.cluster) L.push('%WITHIN%');
  for (const y of outs) {
    const mine = g.effects.filter((e) => e.outcome === y);
    const fixed = mine.filter((e) => !rnd(e));
    if (fixed.length) L.push(`${y} ON ${fixed.map(lagName).join(' ')};`);
    for (const e of mine.filter(rnd)) L.push(`${e.random} | ${y} ON ${lagName(e)};`);
  }
  for (const o of g.outcomes.filter(logv)) L.push(`${o.logv} | ${o.column};`);
  if (g.cluster) {
    L.push('%BETWEEN%');
    // (random effects with the same predictors in one statement)
    const groups = new Map<string, string[]>();
    for (const p of g.predicts.filter((x) => x.predictors.length)) {
      const key = p.predictors.join(' ');
      groups.set(key, [...(groups.get(key) ?? []), p.target]);
    }
    for (const [xs, ys] of groups) L.push(`${ys.join(' ')} ON ${xs};`);
    const re = dsemRandomEffects(g);
    if (g.covary && re.length > 1) L.push(`${re.join(' ')} WITH ${re.join(' ')};`);
    for (const d of g.distal.filter((x) => x.predictors.length))
      L.push(`${d.column} ON ${d.predictors.join(' ')};`);
  }
  return L.join('\n');
}

/**
 * The guided form of a DSEM syntax, or NotGuidedDsem naming the first construct the form cannot show. names: the data's
 * columns.
 */
export function syntaxToGuidedDsem(syntax: string, names: string[]): GuidedDsem {
  const g = emptyDsem();
  const lower = names.map((n) => n.toLowerCase());
  const col = (w: string) => {
    const k = lower.indexOf(w.toLowerCase());
    if (k < 0) nope(`${w}, which is not a column`);
    return names[k];
  };
  // (a list of columns with ranges, y1-y4, in the data's order)
  const cols = (list: string) =>
    list
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .flatMap((tok) => {
        const r = /^([A-Za-z_][\w.]*)-([A-Za-z_][\w.]*)$/.exec(tok);
        if (!r) return [col(tok)];
        const a = lower.indexOf(r[1].toLowerCase());
        const b = lower.indexOf(r[2].toLowerCase());
        if (a < 0 || b < a) nope(`the range ${tok}`);
        return names.slice(a, b + 1);
      });
  const text = syntax.replace(/!.*$/gm, '');
  const mi = /\bMODEL\s*:/i.exec(text);
  if (!mi) nope('a syntax without MODEL:');
  const head = text.slice(0, mi!.index);
  const body = text.slice(mi!.index + mi![0].length);
  if (/\bMODEL\s+(PRIORS|CONSTRAINT)\s*:/i.test(body)) nope('MODEL PRIORS or MODEL CONSTRAINT');
  let within: string[] = [];
  let between: string[] = [];
  let type = '';
  const binary = new Set<string>();
  // (DEFINE's new variables first: the columns the rest names may be made there)
  const def = /\bDEFINE\s*:([\s\S]*?)(?:\bANALYSIS\s*:|$)/i.exec(head);
  for (const st of (def?.[1] ?? '')
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean))
    if (!/^CENTER\s/i.test(st)) nope(`DEFINE: “${st.slice(0, 40)}” (new variables)`);
  let section = 'VARIABLE';
  for (const raw of head.split(';')) {
    const sec = /^\s*(VARIABLE|DEFINE|ANALYSIS)\s*:/i.exec(raw);
    if (sec) section = sec[1].toUpperCase();
    const st = raw.replace(/^\s*(VARIABLE|DEFINE|ANALYSIS)\s*:/i, '').trim();
    if (!st) continue;
    const c = /^CENTER\s+([\w\s-]+?)\s*\(\s*GROUPMEAN\s*\)$/i.exec(st);
    if (c) {
      g.centred.push(...cols(c[1]));
      continue;
    }
    if (section === 'DEFINE') nope(`DEFINE: “${st.slice(0, 40)}” (new variables)`);
    const m = /^([A-Za-z]+)\s*(?:=|ARE|IS)\s*([\s\S]*)$/i.exec(st);
    if (!m) nope(`“${st.slice(0, 40)}”`);
    const key = m![1].toUpperCase();
    const val = m![2].trim();
    const list = () => val.split(/\s+/).filter(Boolean);
    if (key === 'CLUSTER') {
      if (list().length !== 1) nope('two cluster variables (three levels or cross-classified)');
      g.cluster = col(val);
    } else if (key === 'WITHIN') within = cols(val);
    else if (key === 'BETWEEN') {
      if (val.includes('(')) nope('BETWEEN with cluster names');
      between = cols(val);
    } else if (key === 'CATEGORICAL') cols(val).forEach((w) => binary.add(w));
    else if (key === 'LAGGED') continue;
    else if (key === 'TINTERVAL') {
      const t = /^(\S+)\s*\(\s*([\d.]+)\s*\)$/.exec(val);
      if (!t) nope(`TINTERVAL = ${val}`);
      g.time = { column: col(t![1]), step: Number(t![2]) };
    } else if (key === 'TYPE') {
      type = val.toUpperCase().replace(/\s+/g, ' ');
      if (type !== 'TWOLEVEL' && type !== 'TWOLEVEL RANDOM') nope(`TYPE = ${val}`);
    } else if (key === 'ESTIMATOR' && /^bayes$/i.test(val)) continue;
    else if (key.startsWith('BITER') || key === 'PROCESSORS' || key === 'CHAINS') continue;
    else nope(`the option ${key}`);
  }
  if (g.cluster && !type) nope('CLUSTER without TYPE = TWOLEVEL');
  if (!g.cluster && type) nope('TYPE = TWOLEVEL without CLUSTER');

  // MODEL: %WITHIN% and %BETWEEN% (or, for one time series, one level).
  const parts: { level: 'w' | 'b'; st: string }[] = [];
  let level: 'w' | 'b' | null = g.cluster ? null : 'w';
  for (const tok of body.split(/(%[^%]+%|;)/)) {
    const t = tok.trim();
    if (!t || t === ';') continue;
    const p = /^%\s*(WITHIN|BETWEEN)\s*([A-Za-z_]\w*)?\s*%$/i.exec(t);
    if (p) {
      if (!g.cluster) nope(`%${p[1]}% without CLUSTER`);
      if (p[2]) nope(`%BETWEEN ${p[2]}%`);
      level = p[1].toUpperCase() === 'WITHIN' ? 'w' : 'b';
      continue;
    }
    if (!level) nope(`“${t.slice(0, 40)}” before %WITHIN%`);
    parts.push({ level: level!, st: t });
  }
  const outcomes: string[] = [];
  const randomOrder: string[] = [];
  const addOutcome = (y: string) => {
    if (!outcomes.includes(y)) outcomes.push(y);
  };
  const pred = (tok: string) => {
    const m = /^([A-Za-z_][\w.]*)(?:&(\d+))?$/.exec(tok);
    if (!m) nope(`the predictor “${tok}”`);
    return { predictor: col(m![1]), lag: m![2] ? Number(m![2]) : 0 };
  };
  const plainList = (s: string) => {
    if (/[@*(\[]/.test(s)) nope(`“${s.slice(0, 40)}” (fixed values, starts or labels)`);
    return s.trim().split(/\s+/).filter(Boolean);
  };
  for (const { level: lv, st } of parts.filter((x) => x.level === 'w')) {
    void lv;
    const r = /^([A-Za-z_]\w*)\s*\|\s*([\s\S]+)$/.exec(st);
    if (r) {
      const name = r[1].toLowerCase();
      if (randomOrder.includes(name)) nope(`the random effect ${name} named twice`);
      randomOrder.push(name);
      const on = /^(\S+)\s+ON\s+(\S+)$/i.exec(r[2].trim());
      if (on) {
        const y = col(on[1]);
        addOutcome(y);
        g.effects.push({ outcome: y, ...pred(on[2]), random: name });
        continue;
      }
      if (/^\S+$/.test(r[2].trim())) {
        const y = col(r[2].trim());
        addOutcome(y);
        (
          g.outcomes.find((o) => o.column === y) ?? g.outcomes[g.outcomes.push({ column: y }) - 1]
        ).logv = name;
        continue;
      }
      nope(`“${st.slice(0, 50)}” (a random loading or a random slope of several predictors)`);
    }
    const on = /^(\S+)\s+ON\s+([\s\S]+)$/i.exec(st);
    if (on) {
      const y = col(on[1]);
      addOutcome(y);
      for (const tok of plainList(on[2])) g.effects.push({ outcome: y, ...pred(tok) });
      continue;
    }
    nope(`“${st.slice(0, 50)}” on the within level`);
  }
  // outcomes in the order the data has them; their scale and log variances kept
  const byCol = new Map(g.outcomes.map((o) => [o.column, o]));
  g.outcomes = names
    .filter((n) => outcomes.includes(n))
    .map((n) => ({
      ...(byCol.get(n) ?? { column: n }),
      ...(binary.has(n) ? { binary: true } : {}),
    }));
  for (const b of binary) if (!outcomes.includes(b)) nope(`${b}, categorical but no outcome`);
  for (const e of g.effects)
    if (e.lag > 0 && !outcomes.includes(e.predictor))
      nope(`${e.predictor}&${e.lag}: a lag of a non-outcome`);
  // (random effects: the outcomes' intercepts, then the others in the order declared)
  const re = [...outcomes.map((o) => o.toLowerCase()), ...randomOrder];
  const expand = (s: string) =>
    plainList(s).flatMap((tok) => {
      const m = /^([A-Za-z_]\w*)-([A-Za-z_]\w*)$/.exec(tok);
      if (!m) return [tok.toLowerCase()];
      const a = re.indexOf(m[1].toLowerCase());
      const b = re.indexOf(m[2].toLowerCase());
      if (a >= 0 && b > a) return re.slice(a, b + 1);
      nope(`the range ${tok}`);
      return [];
    });
  const isRandom = (w: string) => g.cluster && re.includes(w);
  const asTarget = (w: string) => {
    const k = outcomes.findIndex((o) => o.toLowerCase() === w);
    return k >= 0 ? outcomes[k] : w;
  };
  for (const { st } of parts.filter((x) => x.level === 'b')) {
    const on = /^([\s\S]+?)\s+ON\s+([\s\S]+)$/i.exec(st);
    if (on) {
      const ys = expand(on[1]);
      const xs = expand(on[2]);
      if (ys.every(isRandom) && !xs.some(isRandom)) {
        for (const y of ys) {
          const t = asTarget(y);
          if (g.predicts.some((p) => p.target === t)) nope(`two between-level regressions of ${y}`);
          g.predicts.push({ target: t, predictors: xs.map(col) });
        }
        continue;
      }
      if (!ys.some(isRandom) && xs.every(isRandom)) {
        for (const y of ys) g.distal.push({ column: col(y), predictors: xs.map(asTarget) });
        continue;
      }
      nope(`“${st.slice(0, 50)}” on the between level`);
    }
    const w = /^([\s\S]+?)\s+WITH\s+([\s\S]+)$/i.exec(st);
    if (w) {
      const a = expand(w[1]);
      const b = expand(w[2]);
      const all = re.filter((x) => isRandom(x));
      const pairs = new Set<string>();
      for (const x of a) for (const y of b) if (x !== y) pairs.add([x, y].sort().join('|'));
      if (pairs.size !== (all.length * (all.length - 1)) / 2 || ![...a, ...b].every(isRandom))
        nope('covariances among some random effects only (the form: all or none)');
      g.covary = true;
      continue;
    }
    nope(`“${st.slice(0, 50)}” on the between level`);
  }
  // the declared WITHIN and BETWEEN columns must be the ones the model uses
  const usedWithin = dsemWithinCovariates(g).filter((x) => !outcomes.includes(x));
  const usedBetween = dsemBetweenColumns(g);
  if (
    within.some((x) => !usedWithin.includes(x)) ||
    usedWithin.some((x) => g.cluster && !within.includes(x))
  )
    nope('WITHIN columns other than the within-level covariates');
  if (
    between.some((x) => !usedBetween.includes(x)) ||
    usedBetween.some((x) => !between.includes(x))
  )
    nope('BETWEEN columns other than the between-level predictors and outcomes');
  for (const c of g.centred)
    if (!usedWithin.includes(c)) nope(`CENTER ${c}, which is no within-level covariate`);
  return g;
}

/** A guided DSEM model from a project file, or undefined if it is not one. */
export function readGuidedDsem(raw: unknown): GuidedDsem | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, n = 64) => (typeof v === 'string' ? v.slice(0, n) : '');
  const strs = (v: unknown) =>
    Array.isArray(v)
      ? v
          .filter((x): x is string => typeof x === 'string')
          .slice(0, 200)
          .map((x) => x.slice(0, 64))
      : [];
  const arr = (v: unknown) => (Array.isArray(v) ? v.slice(0, 200) : []);
  const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  if (!Array.isArray(r.outcomes) || !Array.isArray(r.effects)) return undefined;
  const g: GuidedDsem = {
    outcomes: arr(r.outcomes)
      .map(obj)
      .filter((o) => typeof o.column === 'string')
      .map((o) => ({
        column: str(o.column),
        ...(o.binary === true ? { binary: true } : {}),
        ...(typeof o.logv === 'string' ? { logv: str(o.logv, 8) } : {}),
      })),
    effects: arr(r.effects)
      .map(obj)
      .filter((e) => typeof e.outcome === 'string' && typeof e.predictor === 'string')
      .map((e) => ({
        outcome: str(e.outcome),
        predictor: str(e.predictor),
        lag:
          typeof e.lag === 'number' && Number.isInteger(e.lag)
            ? Math.max(0, Math.min(10, e.lag))
            : 0,
        ...(typeof e.random === 'string' ? { random: str(e.random, 8) } : {}),
      })),
    centred: strs(r.centred),
    predicts: arr(r.predicts)
      .map(obj)
      .filter((p) => typeof p.target === 'string')
      .map((p) => ({ target: str(p.target), predictors: strs(p.predictors) })),
    covary: r.covary === true,
    distal: arr(r.distal)
      .map(obj)
      .filter((d) => typeof d.column === 'string')
      .map((d) => ({ column: str(d.column), predictors: strs(d.predictors) })),
  };
  if (typeof r.cluster === 'string') g.cluster = str(r.cluster);
  const t = obj(r.time);
  if (typeof t.column === 'string' && typeof t.step === 'number' && t.step > 0)
    g.time = { column: str(t.column), step: t.step };
  return g;
}
