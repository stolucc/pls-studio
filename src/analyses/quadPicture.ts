// The integration card's model as a path diagram and in words, read from the parsed specification (the parameters
// the card reports): factors and growth factors as ellipses with their indicators, each outcome's type under its box
// (counts, censored, categorical, survival times), regressions, covariances, XWITH products, and the integration rule.

import type { PictureEdge, PictureNode, PicturePanel } from './pathPicture';
import type { QuadOutcome, QuadParse } from './quadmlSyntax';

/** What an outcome is, in a few words (under its box) and in a sentence (its group's name). */
function outcomeWords(o: QuadOutcome): { mark: string; group: string } | null {
  const link = o.link === 'probit' ? 'probit' : 'logit';
  switch (o.type) {
    case 'cat': {
      const k = (o.thr?.length ?? 1) + 1;
      if (o.asym)
        return {
          mark: `binary, ${o.asym.toUpperCase()}`,
          group: `Binary items with asymptotes (${o.asym.toUpperCase()})`,
        };
      return k > 2
        ? { mark: `ordinal (${k}), ${link}`, group: `Ordinal outcomes (${link})` }
        : { mark: `binary, ${link}`, group: `Binary outcomes (${link})` };
    }
    case 'count':
      return { mark: 'count, Poisson', group: 'Counts (Poisson)' };
    case 'nb':
      return { mark: 'count, neg. binomial', group: 'Counts (negative binomial)' };
    case 'zip':
      return { mark: 'count, zero-infl. Poisson', group: 'Counts (zero-inflated Poisson)' };
    case 'zinb':
      return { mark: 'count, zero-infl. NB', group: 'Counts (zero-inflated negative binomial)' };
    case 'censored':
      return {
        mark: `censored ${o.side === 'above' ? 'above' : 'below'}`,
        group: `Censored outcomes (from ${o.side === 'above' ? 'above' : 'below'})`,
      };
    case 'cinfl':
      return {
        mark: `censored ${o.side === 'above' ? 'above' : 'below'}, inflated`,
        group: `Censored-inflated outcomes (from ${o.side === 'above' ? 'above' : 'below'}; y#1 is the inflation part, the chance of being at the limit)`,
      };
    case 'surv':
      return { mark: 'survival time', group: 'Survival times (discrete-time hazards)' };
    default:
      return null;
  }
}

const list = (xs: string[]) =>
  xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

/** The XWITH products of the syntax: name → its two factors. */
export function xwithProducts(syntax: string): Map<string, [string, string]> {
  const out = new Map<string, [string, string]>();
  const text = syntax.replace(/!.*$/gm, ' ');
  for (const m of text.matchAll(
    /(?:^|;)\s*([A-Za-z_][\w.]*)\s*\|\s*([A-Za-z_][\w.]*)\s+XWITH\s+([A-Za-z_][\w.]*)\s*(?=;)/gi,
  ))
    out.set(m[1], [m[2], m[3]]);
  return out;
}

export function quadPicture(
  p: QuadParse,
  syntax: string,
): { panels: PicturePanel[]; sentences: string[] } {
  const { spec } = p;
  const nodes = new Map<string, PictureNode>();
  const edges: PictureEdge[] = [];
  const sentences: string[] = [];
  const products = xwithProducts(syntax);
  const fixedValue = (slot: number) => {
    const s = spec.slots[slot];
    return s && s.t.every((t) => t === 0) ? s.c : null;
  };
  const fmtNum = (v: number) => String(Math.round(v * 1000) / 1000);

  // factors (and growth factors): everything a loading comes from
  const loadings = spec.report.filter((r) => r.op === '=~');
  const factors = [...new Set(loadings.map((r) => r.lhs))];
  for (const f of factors) nodes.set(f, { id: f, kind: 'factor' });
  for (const [name, [a, b]] of products)
    nodes.set(name, { id: name, label: `${a}×${b}`, kind: 'random', marks: ['XWITH'] });
  const observed = (x: string) => {
    if (!nodes.has(x)) nodes.set(x, { id: x, kind: 'observed' });
  };
  for (const o of spec.outcomes) {
    observed(o.name);
    const w = outcomeWords(o);
    if (w) nodes.get(o.name)!.marks = [w.mark];
  }
  for (const v of spec.gauss.vars) if (!factors.includes(v) && !products.has(v)) observed(v);
  for (const x of spec.gauss.x) observed(x);

  for (const r of loadings) {
    observed(r.rhs);
    if (r.rhs.includes('#')) nodes.get(r.rhs)!.marks = ['inflation'];
    const v = r.fixed ? fixedValue(r.slot) : null;
    edges.push({
      from: r.lhs,
      to: r.rhs,
      kind: 'arrow',
      ...(v !== null ? { value: fmtNum(v) } : {}),
    });
  }
  // regressions, product terms included (the product as a predictor)
  const regs = spec.report.filter((r) => r.op === '~');
  for (const r of regs) {
    if (!nodes.has(r.rhs)) observed(r.rhs);
    if (!nodes.has(r.lhs)) observed(r.lhs);
    edges.push({ from: r.rhs, to: r.lhs, kind: 'arrow' });
  }
  for (const [name, [a, b]] of products) {
    edges.push({ from: a, to: name, kind: 'arrow' });
    if (b !== a) edges.push({ from: b, to: name, kind: 'arrow' });
  }
  // covariances (not those fixed at 0)
  const withs = spec.report.filter((r) => r.op === '~~' && r.lhs !== r.rhs);
  for (const r of withs) {
    if (r.fixed && fixedValue(r.slot) === 0) continue;
    if (!nodes.has(r.lhs) || !nodes.has(r.rhs)) continue;
    edges.push({ from: r.rhs, to: r.lhs, kind: 'with' });
  }

  // --- the words
  const loadOf = (f: string) => loadings.filter((r) => r.lhs === f);
  const growth = factors.filter((f) => loadOf(f).length > 1 && loadOf(f).every((r) => r.fixed));
  const seen = new Set<string>();
  for (const f of growth) {
    if (seen.has(f)) continue;
    const items = loadOf(f).map((r) => r.rhs);
    const group = growth.filter(
      (g) =>
        loadOf(g)
          .map((r) => r.rhs)
          .join() === items.join(),
    );
    group.forEach((g) => seen.add(g));
    const slope = group.find((g) => g !== group[0]);
    const times = slope ? loadOf(slope).map((r) => fmtNum(fixedValue(r.slot) ?? NaN)) : [];
    sentences.push(
      `${list(group)}: growth factors of ${list(items)}${times.length ? `, at times ${times.join(', ')}` : ''} (${group[0]} the intercept${slope ? `, ${slope} the slope` : ''}${group.length > 2 ? `, ${group[2]} the quadratic term` : ''}).`,
    );
  }
  for (const f of factors.filter((x) => !growth.includes(x))) {
    const items = loadOf(f);
    const fixed = items.filter((r) => r.fixed).map((r) => r.rhs);
    sentences.push(
      `${f}: a factor measured by ${list(items.map((r) => r.rhs))}${fixed.length ? ` (loading of ${list(fixed)} fixed${fixed.length === 1 ? ' at 1, which sets its scale' : ''})` : ''}.`,
    );
  }
  for (const [name, [a, b]] of products)
    sentences.push(
      `${name} = ${a} × ${b}: ${a === b ? `the square of ${a}` : `the product of ${a} and ${b}`} (XWITH), a latent interaction; it has no mean or variance of its own.`,
    );
  const groups = new Map<string, string[]>();
  for (const o of spec.outcomes) {
    const w = outcomeWords(o);
    if (!w) continue;
    groups.set(w.group, [...(groups.get(w.group) ?? []), o.name]);
  }
  for (const [g, ys] of groups) sentences.push(`${g}: ${list(ys)}.`);
  const byOutcome = new Map<string, string[]>();
  for (const r of regs) byOutcome.set(r.lhs, [...(byOutcome.get(r.lhs) ?? []), r.rhs]);
  // (outcomes with the same predictors in one sentence)
  const same = new Map<string, string[]>();
  for (const [y, xs] of byOutcome) same.set(xs.join(' '), [...(same.get(xs.join(' ')) ?? []), y]);
  for (const [xs, ys] of same)
    sentences.push(
      `${list(ys)} ${ys.length === 1 ? 'is' : 'are'} regressed on ${list(xs.split(' '))}.`,
    );
  const covs = withs
    .filter((r) => !(r.fixed && fixedValue(r.slot) === 0))
    .map((r) => `${r.lhs} with ${r.rhs}`);
  if (covs.length) sentences.push(`Covariances: ${covs.join('; ')}.`);
  const zero = withs
    .filter((r) => r.fixed && fixedValue(r.slot) === 0)
    .map((r) => `${r.lhs} with ${r.rhs}`);
  const zeroVar = spec.report
    .filter((r) => r.op === '~~' && r.lhs === r.rhs && r.fixed && fixedValue(r.slot) === 0)
    .map((r) => r.lhs);
  if (zero.length || zeroVar.length)
    sentences.push(
      `Fixed at 0: ${[...zeroVar.map((v) => `the variance of ${v}`), ...zero.map((z) => `the covariance of ${z}`)].join('; ')}.`,
    );
  const it = spec.integration;
  const rule =
    it.type === 'mc'
      ? `Monte Carlo integration with ${it.points} points`
      : `${it.type === 'gh' ? 'Gauss–Hermite' : 'rectangular (Mplus STANDARD)'} integration with ${it.points} points per dimension${it.adaptive ? ', adaptive' : ''}`;
  sentences.push(
    p.dims > 0
      ? `The likelihood integrates over ${p.dims} latent dimension${p.dims === 1 ? '' : 's'} (${list(spec.gauss.vars.filter((v) => factors.includes(v)))}): ${rule}${it.type !== 'mc' && p.dims > 1 ? `, ${Math.pow(it.points, p.dims).toLocaleString('en')} points in all` : ''}. Standard errors: ${spec.se === 'mlr' ? 'MLR (robust)' : 'ML'}.`
      : `No latent variables to integrate over: the likelihood is exact. Standard errors: ${spec.se === 'mlr' ? 'MLR (robust)' : 'ML'}.`,
  );
  return { panels: [{ title: 'Model', nodes: [...nodes.values()], edges }], sentences };
}
