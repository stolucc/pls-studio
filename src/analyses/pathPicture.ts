// A path diagram as SEM software draws one, for models written as syntax: observed variables as boxes, factors as
// ellipses, random effects (random intercepts, slopes, log variances of a multilevel model) as circles; one-headed
// arrows for regressions and loadings, two-headed arrows for covariances. A random slope is a dot on its arrow,
// labelled with its name, as in Mplus's multilevel diagrams. Laid out left to right by how far each variable is from
// the variables nothing points at.

export type PictureKind = 'observed' | 'factor' | 'random' | 'lag';
export interface PictureNode {
  id: string;
  /** What the box shows (absent: the id). */
  label?: string;
  kind: PictureKind;
  /** Short notes drawn under the node, e.g. "logv" for a random residual variance. */
  marks?: string[];
  /**
   * A place on a grid (columns left to right, rows top to bottom; halves allowed): a panel whose nodes all have one
   * is drawn as placed (waves as columns, as panel models are drawn), not by the arrows' depth.
   */
  at?: { col: number; row: number };
}
export interface PictureEdge {
  from: string;
  to: string;
  kind: 'arrow' | 'with';
  /** The random effect this coefficient is (a random slope or loading): a dot on the arrow. */
  random?: string;
  /** A fixed value, drawn on the arrow (e.g. 1). */
  value?: string;
}
export interface PicturePanel {
  title: string;
  nodes: PictureNode[];
  edges: PictureEdge[];
}

export const ROW = 40;
export const PAD = 16;
export const RAND_R = 19;
export const textWidth = (s: string) => Math.max(36, s.length * 7 + 18);

export interface Placed extends PictureNode {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Each node's column: 0 for those no arrow points at, else one more than the furthest node pointing at it. */
export function depths(nodes: PictureNode[], edges: PictureEdge[]): Map<string, number> {
  const ids = new Set(nodes.map((n) => n.id));
  const into = new Map<string, string[]>();
  for (const e of edges)
    if (e.kind === 'arrow' && e.from !== e.to && ids.has(e.from) && ids.has(e.to))
      into.set(e.to, [...(into.get(e.to) ?? []), e.from]);
  const out = new Map<string, number>();
  const visit = (id: string, path: Set<string>): number => {
    const have = out.get(id);
    if (have !== undefined) return have;
    // (a cycle, e.g. reciprocal effects: cut it where it closes)
    if (path.has(id)) return 0;
    path.add(id);
    const from = (into.get(id) ?? []).map((f) => visit(f, path) + 1);
    path.delete(id);
    const d = Math.max(0, ...from);
    out.set(id, d);
    return d;
  };
  for (const n of nodes) visit(n.id, new Set());
  return out;
}

const size = (n: PictureNode) => {
  const text = n.label ?? n.id;
  if (n.kind === 'random') return { w: Math.max(2 * RAND_R, textWidth(text) - 8), h: 2 * RAND_R };
  if (n.kind === 'factor') return { w: textWidth(text) + 12, h: 34 };
  // (a box holds its notes under its name: arrows end at the box, not across the notes)
  const notes = n.marks ?? [];
  return {
    w: Math.max(textWidth(text), ...notes.map((m) => m.length * 5.8 + 14)),
    h: 26 + 12 * notes.length,
  };
};
/** Notes drawn inside the node (boxes), not under it. */
export const notesInside = (n: PictureNode) => n.kind === 'observed' || n.kind === 'lag';

/** A panel whose nodes all have a grid place: each node at its cell's centre, the cells as big as the biggest node. */
function layoutGrid(panel: PicturePanel) {
  const sizes = panel.nodes.map(size);
  const cellW = Math.max(...sizes.map((s) => s.w)) + 56;
  const cellH = Math.max(...sizes.map((s) => s.h)) + 30;
  // (places may be negative or fractional: the grid starts at the smallest)
  const col0 = Math.min(...panel.nodes.map((n) => n.at!.col));
  const row0 = Math.min(...panel.nodes.map((n) => n.at!.row));
  const cols = Math.max(...panel.nodes.map((n) => n.at!.col)) - col0 + 1;
  const rows = Math.max(...panel.nodes.map((n) => n.at!.row)) - row0 + 1;
  const placed: Placed[] = panel.nodes.map((n, i) => ({
    ...n,
    x: PAD + cellW / 2 + (n.at!.col - col0) * cellW,
    y: PAD + cellH / 2 + (n.at!.row - row0) * cellH,
    ...sizes[i],
  }));
  return { placed, width: 2 * PAD + cols * cellW, height: 2 * PAD + rows * cellH };
}

/** Where each node goes: columns by depth, nodes spread evenly down each column (or as placed on a grid). */
export function layoutPanel(panel: PicturePanel) {
  if (panel.nodes.length && panel.nodes.every((n) => n.at)) return layoutGrid(panel);
  const d = depths(panel.nodes, panel.edges);
  const cols: PictureNode[][] = [];
  for (const n of panel.nodes) {
    const k = d.get(n.id) ?? 0;
    (cols[k] ??= []).push(n);
  }
  const filled = cols.filter((c) => c && c.length);
  // (each column's rows as tall as its tallest node, plus a gap and room for notes under nodes)
  const marks = panel.nodes.some((n) => n.marks?.length && !notesInside(n)) ? 14 : 0;
  const rowOf = (col: PictureNode[]) => Math.max(ROW, ...col.map((n) => size(n).h + 26)) + marks;
  const height = Math.max(ROW, ...filled.map((c) => c.length * rowOf(c))) + 2 * PAD;
  const gap = 96;
  const placed: Placed[] = [];
  let x = PAD;
  for (const col of filled) {
    const w = Math.max(...col.map((n) => size(n).w));
    col.forEach((n, i) => {
      const s = size(n);
      placed.push({ ...n, x: x + w / 2, y: (height / (col.length + 1)) * (i + 1), ...s });
    });
    x += w + gap;
  }
  return { placed, width: Math.max(120, x - gap + PAD), height };
}

/** The point where the line from a node's centre towards (tx, ty) leaves the node's outline. */
export function exitPoint(n: Placed, tx: number, ty: number): [number, number] {
  const dx = tx - n.x;
  const dy = ty - n.y;
  if (dx === 0 && dy === 0) return [n.x, n.y];
  if (n.kind === 'factor' || n.kind === 'random') {
    const rx = n.w / 2;
    const ry = n.h / 2;
    const t = 1 / Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
    return [n.x + dx * t, n.y + dy * t];
  }
  const sx = dx === 0 ? Infinity : n.w / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : n.h / 2 / Math.abs(dy);
  const s = Math.min(sx, sy);
  return [n.x + dx * s, n.y + dy * s];
}
