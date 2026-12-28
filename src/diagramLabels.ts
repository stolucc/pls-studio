// Labels on indicator arrows. CB-SEM identifies each factor by fixing its first
// loading to 1 (marker indicator); that constraint, and any loading the user
// fixed at a value, is always shown, with or without results, so the diagram
// states the model completely.

import type { IndicatorLabel } from './components/ConstructNode';
import { LABEL_CLEARANCE, type IndicatorGeom } from './geometry';
import type { Construct, Method } from './model/project';

export interface LabelSource {
  /** (by construct too: an indicator of several factors has a loading on each) */
  indicator: (name: string, construct?: string) => number | null;
  /** True for loadings fixed to 1 (CB-SEM markers). */
  fixed?: (name: string) => boolean;
  /** Colour weak loadings (standardised reflective loadings only). */
  reflectiveThresholds: (type: string) => boolean;
}

/** A fixed value as written by the user (no trailing zeros). */
export const fixedText = (v: number) => String(Number(v.toPrecision(6)));

/**
 * The value an indicator's loading is held at (CB-SEM): the user's fixed value, or 1 for the marker (the first indicator,
 * unless the factor is scaled by its variance or by effects coding, or rotated in an ESEM block). Undefined: estimated. Shared by the canvas and
 * the figure export.
 */
export function heldLoading(
  c: Pick<Construct, 'indicators' | 'covariate' | 'fixedLoadings' | 'scaling'>,
  method: Method,
  name: string,
  esem = false,
): number | undefined {
  if (method !== 'cbsem' || c.covariate || c.indicators.length === 0) return undefined;
  const marker = !esem && !c.scaling ? c.indicators[0] : null;
  return c.fixedLoadings?.[name] ?? (name === marker ? 1 : undefined);
}

/** Width of a loading's label pill: 38 px, wider for longer text (9.5 px monospace, about 5.8 px a character). */
export const labelWidth = (text: string) => Math.max(38, Math.ceil(text.length * 5.8) + 6);

/**
 * The width a label on indicator i's arrow can take without running into its neighbours: arrows that run sideways
 * (indicators left or right of the construct) leave the arrow's horizontal extent; arrows that hang up or down leave
 * the distance to the next arrow's label on either side.
 */
export function labelRoom(indicators: IndicatorGeom[], i: number): number {
  const mid = (g: IndicatorGeom) => ({ x: (g.ex + g.ax) / 2, y: (g.ey + g.ay) / 2 });
  const g = indicators[i];
  if (Math.abs(g.ex - g.ax) >= Math.abs(g.ey - g.ay))
    return Math.abs(g.ex - g.ax) - LABEL_CLEARANCE;
  const here = mid(g);
  let room = Infinity;
  for (const j of [i - 1, i + 1]) {
    if (j < 0 || j >= indicators.length) continue;
    room = Math.min(room, Math.abs(mid(indicators[j]).x - here.x) - 4);
  }
  return Number.isFinite(room) ? room : 120;
}

/**
 * The text drawn on the arrow: the label's own text when it fits the room, otherwise (a formula too long for the
 * arrow) the label's name; the whole formula stays on hover.
 */
export function fittedText(label: IndicatorLabel, room: number): string {
  if (!label.formula || !label.name || labelWidth(label.text) <= room) return label.text;
  return label.name;
}

/** Longest formula drawn on a loading; a longer one is cut with “…” (the whole formula is on hover). */
export const FORMULA_MAX = 40;

/** A constraint's expression as drawn on the diagram: · for *, single spaces, cut at FORMULA_MAX characters. */
export function formulaText(expr: string): string {
  const s = expr
    .replace(/\s*\*\s*/g, '·')
    .replace(/\s+/g, ' ')
    .trim();
  return s.length > FORMULA_MAX ? `${s.slice(0, FORMULA_MAX - 1)}…` : s;
}

/**
 * The width of the widest formula drawn on construct c's loadings (0: none). Read from the constraints as written,
 * with labelFormulas' rule (the label alone on one side of ==); only formulas that are drawn (no longer than
 * FORMULA_MAX) count, so a construct's arrows never grow for a formula that is shown by its name anyway.
 */
export function formulaLabelSpace(
  c: Pick<Construct, 'indicators' | 'loadingLabels' | 'fixedLoadings' | 'side'>,
  inequalities: string | undefined,
): number {
  if (!inequalities || !c.loadingLabels || (c.side !== 'left' && c.side !== 'right')) return 0;
  const labels = new Set(
    c.indicators
      .filter((i) => c.fixedLoadings?.[i] === undefined)
      .map((i) => c.loadingLabels?.[i])
      .filter((l): l is string => !!l),
  );
  let widest = 0;
  for (const line of inequalities.split('\n')) {
    if (!line.includes('==')) continue;
    const [l, r] = line.split('==').map((x) => x.trim());
    const expr = labels.has(l) ? r : labels.has(r) ? l : undefined;
    if (expr === undefined) continue;
    const text = formulaText(expr);
    if (text.endsWith('…')) continue;
    widest = Math.max(widest, labelWidth(text));
  }
  return widest;
}

/**
 * Loading labels that a constraint sets (label == expression, CB-SEM) carry the expression, as path diagrams write
 * a constrained loading (Grimm, Ram & Estabrook, 2017, Fig. 18.1): with no estimate the formula is drawn on the
 * arrow; with an estimate the number is drawn and the formula is on hover.
 */
export function withFormulas(
  labels: (IndicatorLabel | null)[] | null,
  c: Pick<Construct, 'indicators' | 'loadingLabels'>,
  method: Method,
  formulas: Map<string, string>,
): (IndicatorLabel | null)[] | null {
  if (method !== 'cbsem' || !c.loadingLabels || formulas.size === 0) return labels;
  return c.indicators.map((name, i) => {
    const current = labels?.[i] ?? null;
    const lab = c.loadingLabels?.[name];
    const expr = lab ? formulas.get(lab) : undefined;
    if (!lab || expr === undefined) return current;
    const formula = `${lab} = ${expr.replace(/\s+/g, ' ').trim()}`;
    if (current) return { ...current, formula };
    return { text: formulaText(expr), level: 'ok', formula, name: lab };
  });
}

export function indicatorLabels(
  c: Pick<Construct, 'indicators' | 'type' | 'covariate' | 'fixedLoadings' | 'scaling'> & {
    name?: string;
  },
  method: Method,
  src: LabelSource | null,
  esem = false,
  format: (v: number) => string = (v) => v.toFixed(3),
): (IndicatorLabel | null)[] | null {
  const cb = method === 'cbsem' && !c.covariate && c.indicators.length > 0;
  const held = (name: string) => heldLoading(c, method, name, esem);
  const heldLabel = (name: string): IndicatorLabel | null => {
    const h = held(name);
    return h === undefined ? null : { text: fixedText(h), level: 'ok', fixed: true };
  };
  if (!src) return cb ? c.indicators.map(heldLabel) : null;
  return c.indicators.map((name): IndicatorLabel | null => {
    const v = src.indicator(name, c.name);
    const h = held(name);
    const fixed = h !== undefined || !!src.fixed?.(name);
    if (v === null) return heldLabel(name);
    // Reflective loadings are graded (below .40 low, below .708 mid); fixed ones and weights are not.
    let level: IndicatorLabel['level'] = 'ok';
    if (!fixed && src.reflectiveThresholds(c.type)) {
      if (Math.abs(v) < 0.4) level = 'low';
      else if (Math.abs(v) < 0.708) level = 'mid';
    }
    return {
      text: h !== undefined && Math.abs(v - h) < 1e-9 ? fixedText(h) : format(v),
      level,
      fixed,
    };
  });
}
