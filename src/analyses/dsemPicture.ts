// What a DSEM / Bayesian multilevel model written in Mplus syntax says, as a path diagram per level and in sentences:
// read from the MODEL statements alone (no data needed), so every model the card fits can be drawn. The within level
// (or the single level of an N = 1 time series) shows observed variables, factors and lagged values (y at t − 1);
// a random slope or loading is a dot on its arrow. Each between level shows the random effects as circles: an
// outcome's cluster-level part (its random intercept), the random slopes and log residual variances, with what
// predicts them and their covariances.

import type { PictureEdge, PictureNode, PicturePanel } from './pathPicture';

export interface DsemPicture {
  panels: PicturePanel[];
  sentences: string[];
}

const lc = (s: string) => s.toLowerCase();
const words = (xs: string[]) =>
  xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
const lagLabel = (id: string) => {
  const [v, k] = id.split('&');
  return `${v} (t−${k})`;
};

interface Statement {
  level: number;
  text: string;
}

/** The options before MODEL (VARIABLE, DEFINE, ANALYSIS) as KEY = value; DEFINE's statements kept whole. */
function options(head: string) {
  const out = new Map<string, string>();
  const centred: string[] = [];
  for (const raw of head.split(';')) {
    const st = raw.replace(/^\s*(VARIABLE|DEFINE|ANALYSIS|DATA|TITLE)\s*:/i, '').trim();
    const c = /^CENTER\s+([\w\s-]+?)\s*\(\s*GROUPMEAN/i.exec(st);
    if (c) {
      centred.push(...c[1].trim().split(/\s+/).map(lc));
      continue;
    }
    const m = /^([A-Za-z]+)\s*(?:=|ARE|IS)\s*([\s\S]*)$/i.exec(st);
    if (m) out.set(m[1].toUpperCase(), m[2].trim());
  }
  return { opt: out, centred };
}

/** The picture and description of a DSEM model's syntax. Throws nothing: what it cannot read it leaves out. */
export function dsemPicture(syntax: string): DsemPicture {
  const text = syntax.replace(/!.*$/gm, '');
  const mi = /\bMODEL\s*:/i.exec(text);
  const head = mi ? text.slice(0, mi.index) : text;
  let body = mi ? text.slice(mi.index + mi[0].length) : '';
  const pri = /\bMODEL\s+PRIORS\s*:/i.exec(body);
  if (pri) body = body.slice(0, pri.index);
  const { opt, centred } = options(head);
  const clusters = (opt.get('CLUSTER') ?? '').split(/\s+/).filter(Boolean).map(lc);
  const type = lc(opt.get('TYPE') ?? '');

  // The levels: %WITHIN%, %BETWEEN% or %BETWEEN name%; a model without them has one level.
  const titles: string[] = [];
  const statements: Statement[] = [];
  let level = -1;
  for (const tok of body.split(/(%[^%]+%|;)/)) {
    const t = tok.trim();
    if (!t || t === ';') continue;
    const p = /^%\s*(WITHIN|BETWEEN)\s*([A-Za-z_]\w*)?\s*%$/i.exec(t);
    if (p) {
      const name =
        p[1].toUpperCase() === 'WITHIN' ? 'Within' : `Between${p[2] ? ` ${lc(p[2])}` : ''}`;
      level = titles.indexOf(name);
      if (level < 0) level = titles.push(name) - 1;
      continue;
    }
    if (level < 0) level = titles.push(clusters.length ? 'Within' : 'Model') - 1;
    statements.push({ level, text: t });
  }

  // Names in order of appearance: ranges (s1-s21, sy-logv) run over these when both ends are known.
  const seen: string[] = [];
  // (random effects in the order they are declared: Mplus's ranges over them, s1-s21 for s1 s2 s12 s21)
  const randomOrder: string[] = [];
  const note = (n: string) => {
    if (!seen.includes(n)) seen.push(n);
  };
  const expand = (list: string): string[] =>
    list
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .flatMap((tok) => {
        const t = lc(tok.replace(/[*@].*$/, ''));
        if (!t || /^[\d.-]+$/.test(t)) return [];
        const r = /^([a-z_][\w.]*)-([a-z_][\w.]*)$/.exec(t);
        if (!r) return [t];
        const ra = randomOrder.indexOf(r[1]);
        const rb = randomOrder.indexOf(r[2]);
        if (ra >= 0 && rb > ra) return randomOrder.slice(ra, rb + 1);
        const na = /^(.*?)(\d+)$/.exec(r[1]);
        const nb = /^(.*?)(\d+)$/.exec(r[2]);
        if (na && nb && na[1] === nb[1] && Number(nb[2]) >= Number(na[2]))
          return Array.from(
            { length: Number(nb[2]) - Number(na[2]) + 1 },
            (_, i) => `${na[1]}${Number(na[2]) + i}`,
          );
        const a = seen.indexOf(r[1]);
        const b = seen.indexOf(r[2]);
        if (a >= 0 && b > a) return seen.slice(a, b + 1);
        return [r[1], r[2]];
      });

  const panels: PicturePanel[] = titles.map((title) => ({ title, nodes: [], edges: [] }));
  const factors = new Set<string>();
  const randomNames = new Set<string>();
  const residualRandom = new Map<string, string>();
  const laggedFactor = new Map<string, number>();
  // (a factor measured at a level: `${level}|${factor}`)
  const measuredAt = new Set<string>();
  const kindsAt = panels.map(() => new Map<string, PictureNode['kind']>());
  const touch = (lv: number, id: string, kind?: PictureNode['kind']) => {
    note(id.split('&')[0]);
    const k = kindsAt[lv];
    if (!k.has(id) || kind) k.set(id, kind ?? k.get(id) ?? 'observed');
  };
  const edge = (lv: number, e: PictureEdge) => {
    const list = panels[lv].edges;
    const dup = (x: PictureEdge) =>
      x.kind === e.kind &&
      ((x.from === e.from && x.to === e.to) ||
        (e.kind === 'with' && x.from === e.to && x.to === e.from));
    if (!list.some(dup)) list.push(e);
  };
  const plain = (s: string) => s.replace(/\([^)]*\)/g, ' ').trim();
  const lagOf = (id: string, lv: number) => {
    if (id.includes('&')) touch(lv, id, 'lag');
    else touch(lv, id);
    return id;
  };

  for (const { level: lv, text: st } of statements) {
    // (random effects: s | y ON x; s1-s4 | f BY y1-y4; logv | y)
    const rnd = /^([\w\s.-]+?)\s*\|\s*([\s\S]+)$/.exec(st);
    if (rnd) {
      const rs = expand(rnd[1]);
      rs.forEach((r) => {
        randomNames.add(r);
        if (!randomOrder.includes(r)) randomOrder.push(r);
        note(r);
      });
      const rest = plain(rnd[2]);
      const on = /^(\S+)\s+ON\s+([\s\S]+)$/i.exec(rest);
      const by = /^(\S+)\s+BY\s+([\s\S]+)$/i.exec(rest);
      if (on) {
        const [y] = expand(on[1]);
        lagOf(y, lv);
        expand(on[2]).forEach((x, i) => {
          lagOf(x, lv);
          edge(lv, { from: x, to: y, kind: 'arrow', random: rs[i] ?? rs[0] });
        });
      } else if (by) {
        const [f] = expand(by[1]);
        factors.add(f);
        measuredAt.add(`${lv}|${f}`);
        touch(lv, f, 'factor');
        expand(by[2]).forEach((y, i) => {
          touch(lv, y);
          edge(lv, { from: f, to: y, kind: 'arrow', random: rs[i] ?? rs[0] });
        });
      } else {
        const [y] = expand(rest);
        if (y) {
          touch(lv, y);
          residualRandom.set(`${lv}|${y}`, rs[0]);
        }
      }
      continue;
    }
    const by = /^(\S+)\s+BY\s+([\s\S]*)$/i.exec(st);
    if (by) {
      const [f] = expand(by[1]);
      const lag = /\(\s*&(\d+)/.exec(by[2]);
      if (lag) laggedFactor.set(f, Number(lag[1]));
      factors.add(f);
      measuredAt.add(`${lv}|${f}`);
      touch(lv, f, 'factor');
      for (const tok of plain(by[2]).split(/\s+/).filter(Boolean)) {
        const fixed = /@(-?[\d.]+)/.exec(tok);
        for (const y of expand(tok)) {
          touch(lv, y);
          edge(lv, { from: f, to: y, kind: 'arrow', ...(fixed ? { value: fixed[1] } : {}) });
        }
      }
      continue;
    }
    const on = /^([\s\S]+?)\s+ON\s+([\s\S]+)$/i.exec(st);
    if (on) {
      const ys = expand(plain(on[1]));
      const xs = expand(plain(on[2]));
      for (const y of ys) {
        lagOf(y, lv);
        for (const x of xs) {
          lagOf(x, lv);
          edge(lv, { from: x, to: y, kind: 'arrow' });
        }
      }
      continue;
    }
    const w = /^([\s\S]+?)\s+WITH\s+([\s\S]+)$/i.exec(st);
    if (w) {
      const a = expand(plain(w[1]));
      const b = expand(plain(w[2]));
      const same = a.join(' ') === b.join(' ');
      a.forEach((x, i) =>
        b.forEach((y, j) => {
          if (x === y || (same && j <= i)) return;
          touch(lv, x);
          touch(lv, y);
          edge(lv, { from: x, to: y, kind: 'with' });
        }),
      );
      continue;
    }
    // (variances, means, fixed values: f@1; y1-y3; [s*1]: no arrows, but a between-level variance names a variable)
    if (!st.startsWith('[') && panels[lv].title.startsWith('Between'))
      for (const y of expand(plain(st))) touch(lv, y);
  }

  // Node kinds: a factor is an ellipse; on a between level, a random effect or a within variable's cluster-level part
  // is a circle; the rest are observed.
  const withinVars = new Set<string>();
  panels.forEach((p, lv) => {
    if (p.title.startsWith('Between')) return;
    for (const [id, k] of kindsAt[lv]) if (k === 'observed') withinVars.add(id);
  });
  const withinOnly = new Set((opt.get('WITHIN') ?? '').split(/\s+/).filter(Boolean).map(lc));
  panels.forEach((p, lv) => {
    const between = p.title.startsWith('Between');
    for (const [id, k0] of kindsAt[lv]) {
      let kind = k0;
      // (a within factor named on a between level without its indicators: its cluster-level part)
      if (factors.has(id)) kind = between && !measuredAt.has(`${lv}|${id}`) ? 'random' : 'factor';
      else if (between && (randomNames.has(id) || (withinVars.has(id) && !withinOnly.has(id))))
        kind = 'random';
      const node: PictureNode = { id, kind };
      if (kind === 'lag') node.label = lagLabel(id);
      const rv = residualRandom.get(`${lv}|${id}`);
      if (rv) node.marks = [`${rv}: random log variance`];
      p.nodes.push(node);
    }
  });

  return { panels: panels.filter((p) => p.nodes.length), sentences: describe() };

  function describe(): string[] {
    const out: string[] = [];
    if (!clusters.length)
      out.push('A single time series (N = 1): the rows are occasions in time order.');
    else if (type.includes('crossclassified'))
      out.push(
        `Cross-classified: each row belongs to a ${clusters[1] ?? clusters[0]} and a ${clusters[0]} at once (neither nested in the other).`,
      );
    else if (type.includes('threelevel'))
      out.push(`Three levels: rows within ${clusters[1] ?? '?'}, within ${clusters[0]}.`);
    else out.push(`Two levels: rows within clusters of ${clusters[0]}.`);
    const lagged = opt.get('LAGGED');
    if (lagged) {
      const ls = [...lagged.matchAll(/([A-Za-z_][\w-]*)\s*\(\s*(\d+)\s*\)/g)].map(
        (m) => `${lc(m[1])} (up to lag ${m[2]})`,
      );
      out.push(
        `Lagged values of ${words(ls)}: each occasion’s previous value(s) in the same ${clusters[0] ?? 'series'}.`,
      );
    }
    const ti = /^(\S+)\s*\(\s*([\d.]+)\s*\)/.exec(opt.get('TINTERVAL') ?? '');
    if (ti)
      out.push(
        `Occasions on ${lc(ti[1])} in steps of ${ti[2]}: occasions a series skips are inserted as missing, so lags are one step apart.`,
      );
    if (centred.length)
      out.push(
        `${words(centred)} centred at each ${clusters[0] ?? 'cluster'}’s own mean (within-cluster centring).`,
      );
    const cat = opt.get('CATEGORICAL');
    if (cat) out.push(`Binary or ordinal outcomes (probit): ${cat.trim()}.`);
    for (const p of panels) {
      if (!p.nodes.length) continue;
      const parts: string[] = [];
      const between = p.title.startsWith('Between');
      for (const f of p.nodes.filter((n) => n.kind === 'factor')) {
        const ys = p.edges.filter(
          (e) => e.from === f.id && e.kind === 'arrow' && !factors.has(e.to),
        );
        const rand = ys.filter((e) => e.random).map((e) => e.random!);
        const lag =
          laggedFactor.get(f.id) && !between
            ? ` (lagged: ${f.id} at t−${laggedFactor.get(f.id)} is used)`
            : '';
        parts.push(
          `factor ${f.id} measured by ${words(ys.map((e) => e.to))}${rand.length ? `, with random loadings ${words(rand)}` : ''}${lag}`,
        );
      }
      const regs = new Map<string, string[]>();
      // (regressions: every arrow but a factor's loadings)
      const isLoading = (e: PictureEdge) => factors.has(e.from) && !factors.has(e.to);
      for (const e of p.edges.filter((x) => x.kind === 'arrow' && !isLoading(x))) {
        const x = e.from.includes('&') ? lagLabel(e.from) : e.from;
        const what = e.random ? `${x} (random slope ${e.random})` : x;
        regs.set(e.to, [...(regs.get(e.to) ?? []), what]);
      }
      for (const [y, xs] of regs) parts.push(`${y} on ${words(xs)}`);
      for (const n of p.nodes.filter((x) => x.marks?.length))
        parts.push(
          `${n.id}’s residual variance varies over ${clusters[0] ?? 'clusters'} (${n.marks![0]})`,
        );
      const withs = p.edges.filter((e) => e.kind === 'with');
      if (withs.length) {
        const vs = [...new Set(withs.flatMap((e) => [e.from, e.to]))];
        const all = (vs.length * (vs.length - 1)) / 2 === withs.length;
        parts.push(
          all
            ? `covariances among ${words(vs)}`
            : `covariances ${words(withs.map((e) => `${e.from} with ${e.to}`))}`,
        );
      }
      if (between) {
        const ints = p.nodes
          .filter((n) => n.kind === 'random' && !randomNames.has(n.id))
          .map((n) => n.id);
        const res = p.nodes
          .filter((n) => n.kind === 'random' && randomNames.has(n.id))
          .map((n) => n.id);
        const lead: string[] = [];
        if (ints.length)
          lead.push(
            `${words(ints)} at the ${p.title.slice(8) || clusters[0] || 'cluster'} level (random intercepts)`,
          );
        if (res.length) lead.push(`the random effects ${words(res)}`);
        if (lead.length) parts.unshift(`circles: ${lead.join('; ')}`);
      }
      if (parts.length) out.push(`${p.title} level: ${parts.join('; ')}.`);
    }
    return out;
  }
}
