// Heatmap shading of results tables (as SmartPLS colours its matrices): a cell's background tinted by its
// value. Off by default; one switch for every table that offers it, remembered in this browser only.

import { create } from 'zustand';

/**
 * How a table's numbers map to a tint. diverging: positive values blue and negative ones orange, full
 * strength at ±limit (correlations, loadings); sequential: from min (no tint) to max (full red; HTMT,
 * where higher is worse). `columns`: the headers of the columns shaded (all but the first when not given).
 */
export type HeatScale =
  | { kind: 'diverging'; limit: number; columns?: string[] }
  | { kind: 'sequential'; min: number; max: number; columns?: string[] };

/** HTMT: no tint at 0, full at 1 (higher is worse). */
export const HTMT_HEAT: HeatScale = { kind: 'sequential', min: 0, max: 1 };
/** Correlations (Fornell–Larcker, construct correlations): full at ±1. */
export const CORRELATION_HEAT: HeatScale = { kind: 'diverging', limit: 1 };
/** Residual correlations: full at ±0.2 (above 0.10 already points to local misfit). */
export const RESIDUAL_HEAT: HeatScale = { kind: 'diverging', limit: 0.2 };
/** The CB factor loadings table: its standardised loadings. */
export const STANDARDISED_LOADING_HEAT: HeatScale = {
  kind: 'diverging',
  limit: 1,
  columns: ['Standardised'],
};
/** The PLS measurement model: its loadings and weights. */
export const OUTER_MODEL_HEAT: HeatScale = {
  kind: 'diverging',
  limit: 1,
  columns: ['Loading', 'Weight'],
};

/** The strongest tint, in percent: dark text stays readable on it. */
const MAX_TINT = 55;

/** The background of a value on a scale (a CSS colour), or undefined for no tint. */
export function heatBackground(v: number, scale: HeatScale): string | undefined {
  if (!Number.isFinite(v)) return undefined;
  let share: number;
  let token: string;
  if (scale.kind === 'diverging') {
    if (!(scale.limit > 0)) return undefined;
    share = Math.min(Math.abs(v) / scale.limit, 1);
    token = v >= 0 ? '--heat-pos' : '--heat-neg';
  } else {
    const span = scale.max - scale.min;
    if (!(span > 0)) return undefined;
    share = Math.min(Math.max((v - scale.min) / span, 0), 1);
    token = '--heat-seq';
  }
  const tint = Math.round(share * MAX_TINT);
  if (tint === 0) return undefined;
  return `color-mix(in srgb, var(${token}) ${tint}%, transparent)`;
}

/** Whether the column at this index (of these headers) is shaded by a scale. */
export const heatColumn = (scale: HeatScale, headers: string[], column: number) =>
  scale.columns ? scale.columns.includes(headers[column]) : column > 0;

const KEY = 'pls-studio:heatmap';

function stored(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** The heatmap switch, shared by every table that offers it. */
export const useHeatmap = create<{ on: boolean; toggle: () => void }>((set, get) => ({
  on: stored(),
  toggle: () => {
    const on = !get().on;
    try {
      localStorage.setItem(KEY, on ? '1' : '0');
    } catch {
      // (private window or blocked storage: the switch still works for this session)
    }
    set({ on });
  },
}));
