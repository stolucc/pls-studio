// A path diagram and a description of a model written in lavaan's syntax (cards with their own model: the growth
// card's form or its lavaan syntax): factors (=~) with their indicators, regressions (~), covariances (~~), fixed
// values on the arrows, and parameters made equal by a shared label. Means (~ 1), thresholds, constraints and
// defined parameters are described, not drawn.

import type { PictureEdge, PictureNode, PicturePanel } from './pathPicture';

interface Term {
  v: string;
  fixed?: number;
  label?: string;
}

const list = (xs: string[]) =>
  xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
const fmtNum = (v: number) => String(Math.round(v * 1000) / 1000);

/** A right-hand side term: var, 1*var, a*var, c(…)*var, start(…)*var, NA*var. */
function term(raw: string): Term | null {
  const t = raw.trim();
  if (!t) return null;
  const i = t.lastIndexOf('*');
  const v = (i < 0 ? t : t.slice(i + 1)).trim();
  if (!v || v === '1') return null;
  const mod = i < 0 ? '' : t.slice(0, i).trim();
  const out: Term = { v };
  if (/^-?\d*\.?\d+(e-?\d+)?$/i.test(mod)) out.fixed = Number(mod);
  else if (/^[A-Za-z_.][\w.]*$/.test(mod) && mod !== 'NA') out.label = mod;
  else if (/^c\(/.test(mod)) {
    // (per-group values: the first group's)
    const first = mod.slice(2, -1).split(',')[0]?.trim() ?? '';
    if (/^-?\d*\.?\d+$/.test(first)) out.fixed = Number(first);
    else if (/^[A-Za-z_.][\w.]*$/.test(first) && first !== 'NA') out.label = first;
  }
  return out;
}

export interface LavaanPicture {
  panels: PicturePanel[];
  sentences: string[];
}

export function lavaanPicture(syntax: string, opt: { title?: string } = {}): LavaanPicture {
  const statements = syntax
    .replace(/#.*$/gm, '')
    .split(/[\n;]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const loads: { f: string; t: Term }[] = [];
  const regs: { y: string; t: Term }[] = [];
  const covs: { a: string; t: Term }[] = [];
  const other: string[] = [];
  for (const s of statements) {
    const m = /^(.+?)\s*(:=|=~|~~|~|==|<|>)\s*(.+)$/.exec(s);
    if (!m) continue;
    const [, lhsText, op, rhsText] = m;
    const lhs = lhsText
      .split('+')
      .map((x) => x.trim())
      .filter(Boolean);
    const rhs = rhsText
      .split('+')
      .map(term)
      .filter((x): x is Term => !!x);
    if (op === '=~') for (const f of lhs) for (const t of rhs) loads.push({ f, t });
    else if (op === '~') for (const y of lhs) for (const t of rhs) regs.push({ y, t });
    else if (op === '~~') for (const a of lhs) for (const t of rhs) covs.push({ a, t });
    else other.push(s);
  }
  const factors = [...new Set(loads.map((l) => l.f))];
  const nodes = new Map<string, PictureNode>();
  const node = (id: string) => {
    if (nodes.has(id)) return;
    const product = id.includes(':');
    nodes.set(id, {
      id,
      ...(product ? { label: id.split(':').join('×') } : {}),
      kind: factors.includes(id) ? 'factor' : 'observed',
    });
  };
  factors.forEach(node);
  const edges: PictureEdge[] = [];
  for (const { f, t } of loads) {
    node(t.v);
    edges.push({
      from: f,
      to: t.v,
      kind: 'arrow',
      ...(t.fixed !== undefined ? { value: fmtNum(t.fixed) } : {}),
    });
  }
  for (const { y, t } of regs) {
    node(y);
    node(t.v);
    edges.push({
      from: t.v,
      to: y,
      kind: 'arrow',
      ...(t.fixed !== undefined ? { value: fmtNum(t.fixed) } : {}),
    });
  }
  const zero: string[] = [];
  const fixedVar: string[] = [];
  for (const { a, t } of covs) {
    if (a === t.v) {
      if (t.fixed !== undefined) fixedVar.push(`the variance of ${a} at ${fmtNum(t.fixed)}`);
      continue;
    }
    if (t.fixed === 0) {
      zero.push(`${a} with ${t.v}`);
      continue;
    }
    node(a);
    node(t.v);
    edges.push({ from: t.v, to: a, kind: 'with' });
  }

  const sentences: string[] = [];
  for (const f of factors) {
    const ts = loads.filter((l) => l.f === f).map((l) => l.t);
    const allFixed = ts.length > 0 && ts.every((t) => t.fixed !== undefined);
    sentences.push(
      allFixed
        ? `${f}: loadings fixed at ${ts.map((t) => `${fmtNum(t.fixed!)} (${t.v})`).join(', ')}.`
        : `${f}: a factor measured by ${list(ts.map((t) => t.v))}${
            ts.some((t) => t.fixed !== undefined)
              ? ` (fixed: ${ts
                  .filter((t) => t.fixed !== undefined)
                  .map((t) => `${t.v} at ${fmtNum(t.fixed!)}`)
                  .join(', ')})`
              : ''
          }.`,
    );
  }
  const byOutcome = new Map<string, string[]>();
  for (const { y, t } of regs) byOutcome.set(y, [...(byOutcome.get(y) ?? []), t.v]);
  const same = new Map<string, string[]>();
  for (const [y, xs] of byOutcome) same.set(xs.join(' '), [...(same.get(xs.join(' ')) ?? []), y]);
  for (const [xs, ys] of same)
    sentences.push(
      `${list(ys)} ${ys.length === 1 ? 'is' : 'are'} regressed on ${list(xs.split(' '))}.`,
    );
  const free = covs
    .filter(({ a, t }) => a !== t.v && t.fixed !== 0)
    .map(({ a, t }) => `${a} with ${t.v}`);
  if (free.length) sentences.push(`Covariances: ${free.join('; ')}.`);
  if (zero.length || fixedVar.length)
    sentences.push(
      `Fixed: ${[...fixedVar, ...zero.map((z) => `the covariance of ${z} at 0`)].join('; ')}.`,
    );
  // (a label used more than once: those parameters are equal)
  const labelled = new Map<string, string[]>();
  const add = (label: string | undefined, what: string) => {
    if (label) labelled.set(label, [...(labelled.get(label) ?? []), what]);
  };
  loads.forEach(({ f, t }) => add(t.label, `${f} → ${t.v}`));
  regs.forEach(({ y, t }) => add(t.label, `${t.v} → ${y}`));
  covs.forEach(({ a, t }) => add(t.label, a === t.v ? `the variance of ${a}` : `${a} with ${t.v}`));
  for (const [label, what] of labelled)
    if (what.length > 1) sentences.push(`Equal (label ${label}): ${what.join(', ')}.`);
  for (const s of other) sentences.push(`Also: ${s}`);
  return {
    panels: [{ title: opt.title ?? 'Model', nodes: [...nodes.values()], edges }],
    sentences,
  };
}
