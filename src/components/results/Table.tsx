import { isValidElement, type ReactNode } from 'react';
import { toLatex } from '../../latex';
import { cellOf, type TableBlock } from '../../report/blocks';
import { registerTable } from '../../report/tableRegistry';
import {
  copyText,
  csvCell,
  downloadBlob,
  downloadText,
  fmt,
  fmtP,
  formulaSafe,
  safeFileName,
  stars,
} from '../../format';
import type { BootstrapResult, BootstrapStat } from '../../engine/types';
import {
  AVE_RULES,
  aveMeets,
  HTMT_DISTINCT,
  HTMT_SIMILAR,
  htmtDigits,
  htmtFails,
  RELIABILITY_RULES,
  VIF_RULES,
  verdictDigits,
  type ThresholdRule,
} from '../../reporting/thresholds';
import { useStore } from '../../store';
import { IconCopy, IconDownload } from '../icons';
import { heatBackground, heatColumn, useHeatmap, type HeatScale } from './heatmap';

export type Cell = {
  v: number | string | null;
  cls?: string;
  d?: number;
  bold?: boolean;
  /** background (shading, e.g. a correlation's size) */ bg?: string;
  /** Help shown beside the value (e.g. a HelpTip); not part of the copied or exported table. */
  tip?: ReactNode;
};
export type Row = Cell[];
export const c = (v: number | string | null, cls?: string, d?: number): Cell => ({ v, cls, d });

export function Table({
  title,
  columns,
  rows,
  note,
  file,
  heat,
}: {
  title: string;
  columns: string[];
  rows: Row[];
  note?: ReactNode;
  file: string;
  /** Offer heatmap shading of these numbers (the shared Heatmap switch). */
  heat?: HeatScale;
}) {
  const toast = useStore((s) => s.toast);
  const heatOn = useHeatmap((s) => s.on);
  const toggleHeat = useHeatmap((s) => s.toggle);
  const shade = heat && heatOn ? heat : undefined;
  const project = useStore((s) => s.projectName);
  const raw = (cell: Cell) => (cell.v === null ? '' : String(cell.v));
  const copy = async () => {
    const tsv = [columns, ...rows.map((r) => r.map(raw))]
      .map((r) => r.map(formulaSafe).join('\t'))
      .join('\n');
    const ok = await copyText(tsv);
    toast(
      ok ? 'success' : 'error',
      ok ? 'Table copied. Paste it into Excel or Word.' : 'Clipboard access was blocked.',
    );
  };
  const csv = () => {
    const text = [columns, ...rows.map((r) => r.map(raw))]
      .map((r) => r.map(csvCell).join(','))
      .join('\n');
    downloadText(`${safeFileName(project)}-${file}.csv`, text, 'text/csv');
  };
  // One worksheet: numbers as numbers (with the decimals shown here), the note below the table.
  const excel = async () => {
    const { sheetName, workbookXlsx } = await import('../../report/xlsx');
    const noteText = textOf(note);
    const table: TableBlock = {
      kind: 'table',
      title,
      columns,
      rows: rows.map((r) => r.map((cell) => cellOf(cell.v, cell.d ?? 3, cell.bold))),
      ...(noteText ? { note: noteText } : {}),
    };
    const blob = await workbookXlsx([{ name: sheetName(title, new Set()), table }]);
    downloadBlob(`${safeFileName(project)}-${file}.xlsx`, blob);
  };
  const latex = async () => {
    const tex = toLatex({
      title,
      label: file,
      columns,
      rows: rows.map((r) => r.map((cell) => ({ v: cell.v, d: cell.d }))),
      note: textOf(note),
    });
    downloadText(`${safeFileName(project)}-${file}.tex`, tex, 'application/x-tex');
    const ok = await copyText(tex);
    toast(
      'success',
      `LaTeX table saved${ok ? ' and copied' : ''}. It uses the booktabs package (\\usepackage{booktabs}).`,
    );
  };
  // The report reads the table's values from here (report/tableRegistry.ts).
  const register = (el: HTMLTableElement | null) => {
    if (!el) return;
    registerTable(el, {
      title,
      columns,
      rows: rows.map((r) => r.map((cell) => ({ v: cell.v, d: cell.d, bold: cell.bold }))),
      note: textOf(note),
    });
  };
  return (
    <div>
      <div className="table-tools">
        <h3>{title}</h3>
        <button
          className="btn sm ghost"
          onClick={() => void copy()}
          title="Copy as tab-separated text"
        >
          <IconCopy size={13} /> Copy
        </button>
        <button className="btn sm ghost" onClick={csv} title="Download CSV">
          <IconDownload size={13} /> CSV
        </button>
        <button
          className="btn sm ghost"
          onClick={() => void excel()}
          title="Download as an Excel workbook (numbers as numbers)"
        >
          <IconDownload size={13} /> Excel
        </button>
        <button
          className="btn sm ghost"
          onClick={() => void latex()}
          title="LaTeX table (booktabs: \\toprule, \\midrule, \\bottomrule): downloaded and copied"
        >
          <IconDownload size={13} /> LaTeX
        </button>
        {heat && (
          <button
            className={`btn sm ghost${heatOn ? ' on' : ''}`}
            onClick={toggleHeat}
            aria-pressed={heatOn}
            title="Shade the cells by their value (every table with a heatmap)"
          >
            Heatmap
          </button>
        )}
      </div>
      <table className="grid" ref={register}>
        <thead>
          <tr>
            {columns.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, k) => (
                <td
                  key={k}
                  className={`${typeof cell.v === 'number' ? 'num ' : ''}${cell.cls ?? ''}`}
                  style={cellStyle(
                    cell,
                    shade && heatColumn(shade, columns, k) ? shade : undefined,
                  )}
                >
                  {typeof cell.v === 'number' ? fmt(cell.v, cell.d ?? 3) : (cell.v ?? '—')}
                  {cell.tip}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {note && <div className="table-note">{note}</div>}
    </div>
  );
}

/**
 * Inline style of a bold or shaded cell; none for a plain one. A heatmap tint applies to numbers without a
 * shading of their own (a cell's bg, or a warn / bad status keeps its colour).
 */
function cellStyle(cell: Cell, heat?: HeatScale) {
  const flagged = /\b(warn|bad)\b/.test(cell.cls ?? '');
  const tint =
    heat && typeof cell.v === 'number' && !cell.bg && !flagged
      ? heatBackground(cell.v, heat)
      : undefined;
  const background = cell.bg ?? tint;
  if (!cell.bold && !background) return undefined;
  return {
    ...(cell.bold ? { fontWeight: 600 } : {}),
    ...(background ? { background } : {}),
  };
}

/** Plain text of a table note (string or simple JSX), for exports. */
function textOf(node: ReactNode): string | undefined {
  const walk = (n: ReactNode): string => {
    if (n === null || n === undefined || typeof n === 'boolean') return '';
    if (typeof n === 'string' || typeof n === 'number') return String(n);
    if (Array.isArray(n)) return n.map(walk).join('');
    if (isValidElement<{ children?: ReactNode }>(n)) return walk(n.props.children);
    return '';
  };
  const s = walk(node).replace(/\s+/g, ' ').trim();
  return s || undefined;
}

/** Reliability: .70 to .95 is good; above .95 (redundant items) or .60 to .70 is a warning. */
export function relCls(v: number): string {
  if (v > 0.95) return 'warn';
  if (v >= 0.7) return 'good';
  if (v >= 0.6) return 'warn';
  return 'bad';
}
/**
 * A reflective loading: at least .708 is good, .40 to .708 a warning, below .40 bad. A loading
 * whose sign differs from most loadings of its construct is bad whatever its size: often a
 * reverse-coded item (measurement/negativeLoadings.ts). A construct whose loadings are all
 * negative is only reflected (the sign of a construct is arbitrary), so pass `mostlyNegative`.
 */
export function loadingCls(loading: number, mostlyNegative = false): string {
  if (loading !== 0 && loading < 0 !== mostlyNegative) return 'bad';
  const size = Math.abs(loading);
  if (size >= 0.708) return 'good';
  if (size >= 0.4) return 'warn';
  return 'bad';
}
/** Whether most of these loadings are negative (a tie counts as positive: the negative ones are then flagged). */
export function mostlyNegative(loadings: number[]): boolean {
  const negative = loadings.filter((l) => l < 0).length;
  return negative > loadings.length - negative;
}

/** Collinearity: a VIF of 5 or above is critical, 3 or above a warning (reporting/thresholds.ts VIF_RULES). */
export function vifCls(vif: number): string {
  if (vif >= 5) return 'bad';
  if (vif >= 3) return 'warn';
  return '';
}

// Cells whose colour judges the value by a threshold, shown with enough decimals that the number
// never reads as the threshold on the other side of it (reporting/thresholds.ts verdictDigits).
const REL_CELL_RULES: readonly ThresholdRule[] = [
  ...RELIABILITY_RULES,
  { at: 0.6, fails: (v) => v < 0.6 },
];
const LOADING_CELL_RULES: readonly ThresholdRule[] = [0.708, 0.4].map((at) => ({
  at,
  fails: (v: number) => Math.abs(v) < at,
}));
/** A reliability (α, ρA, ρC, CR) cell. */
export const relCell = (v: number): Cell => c(v, relCls(v), verdictDigits(v, 3, REL_CELL_RULES));
/** An AVE cell: at least .50 good. */
export const aveCell = (v: number): Cell =>
  c(v, aveMeets(v) ? 'good' : 'bad', verdictDigits(v, 3, AVE_RULES));
/** A reflective loading cell (loadingCls). */
export const loadingCell = (l: number, negative = false): Cell =>
  c(l, loadingCls(l, negative), verdictDigits(l, 3, LOADING_CELL_RULES));
/** The decimals of a loading shown beside loadingCls' colour. */
export const loadingDigits = (l: number) => verdictDigits(l, 3, LOADING_CELL_RULES);
/** A VIF cell (vifCls). */
export const vifCell = (v: number): Cell => c(v, vifCls(v), verdictDigits(v, 3, VIF_RULES));
export const pCls = (p: number) => (p < 0.05 ? 'good' : 'dim');
export const pCell = (p: number | null): Cell =>
  p === null ? c(null) : { v: `${fmtP(p)} ${stars(p)}`, cls: pCls(p) };

export function bootCells(s: BootstrapStat | undefined): Row {
  if (!s) return [c(null), c(null), c(null), c(null), c(null), c(null)];
  return [c(s.mean), c(s.sd), c(s.t), pCell(s.p), c(s.ciLow), c(s.ciHigh)];
}
export function bootCols(b: BootstrapResult): string[] {
  const oneTailed = b.tails === 1;
  let interval = '';
  if (b.interval === 'bca') interval = ' (BCa)';
  else if (b.interval === 'studentized') interval = ' (studentized)';
  const ciLow = `${Math.round(b.confidence * 100)}% CI low${interval}${oneTailed ? ' (one-sided)' : ''}`;
  return ['Sample mean', 'Std. error', 't', oneTailed ? 'p (one-tailed)' : 'p', ciLow, 'CI high'];
}

/** Lower-triangular matrix table (HTMT, correlations). */
export function matrixRows(
  names: string[],
  get: (i: number, j: number) => number | null,
  cls?: (v: number, i: number, j: number) => string,
  /** The decimals of a value (3 when not given). */
  digits?: (v: number) => number,
): Row[] {
  return names.map((name, i) => [
    c(name),
    ...names.map((_, j) => {
      const v = j > i ? null : get(i, j);
      if (v === null) return c(null, 'dim');
      return c(v, cls?.(v, i, j) ?? '', digits?.(v));
    }),
  ]);
}

/** Decimals of an HTMT cell: 3, more when it is above a threshold it would round to. */
export const htmtCellDigits = (v: number) => htmtDigits(v, 3);

/** HTMT above .90 is bad, above .85 a warning (the stricter cut-off; reporting/thresholds.ts). */
export function htmtCls(v: number): string {
  if (htmtFails(v, HTMT_SIMILAR)) return 'bad';
  if (htmtFails(v, HTMT_DISTINCT)) return 'warn';
  return '';
}
