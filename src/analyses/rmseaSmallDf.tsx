// RMSEA of a correct model with few degrees of freedom (engine/rmseaSmallDf.ts; Kenny, Kaniskan & McCoach 2015): how
// often a correctly specified model's RMSEA exceeds the usual cutoffs, for the CB-SEM model's df and N or typed ones,
// and over the paper's grid of sample sizes and degrees of freedom. No fitting: the χ² distribution alone.

import { c, Table, type Row } from '../components/results/Table';
import {
  chisqAtRmsea,
  KENNY_DF,
  KENNY_N,
  pRmseaAbove,
  type RmseaDivisor,
} from '../engine/rmseaSmallDf';
import { fmt } from '../format';
import { fingerprint } from './codec';
import { Choice, clampNum, isObj, oneOf } from './common';
import type { AnalysisCtx, AnalysisType, OptionsProps } from './types';

export interface RmseaSmallDfOptions {
  source: 'model' | 'manual';
  df: number;
  n: number;
  /** The RMSEA cutoffs (Kenny et al.: .10, .08, .05). */
  cutoffs: number[];
  divisor: RmseaDivisor;
}
export interface RmseaSmallDfResult {
  df: number;
  n: number;
  divisor: RmseaDivisor;
  /** The model's own RMSEA, when it comes from the CB-SEM results. */
  rmsea: number | null;
  rows: { cutoff: number; chisq: number; p: number }[];
  /** Tables 1 and 2: P(RMSEA > c) for each N and df of the paper's design, each cutoff. */
  grid: { n: number; df: number; p: number[] }[];
}

const DEFAULT_CUTOFFS = [0.1, 0.08, 0.05];

/** The df and N a run uses (the CB-SEM results' when the source is the model). */
export function rmseaInputs(o: RmseaSmallDfOptions, ctx: AnalysisCtx) {
  if (o.source === 'model' && ctx.cb)
    return { df: ctx.cb.fit.df, n: ctx.cb.n, rmsea: ctx.cb.fit.rmsea as number | null };
  return { df: o.df, n: o.n, rmsea: null };
}

export function rmseaSmallDf(o: RmseaSmallDfOptions, ctx: AnalysisCtx): RmseaSmallDfResult {
  const { df, n, rmsea } = rmseaInputs(o, ctx);
  return {
    df,
    n,
    divisor: o.divisor,
    rmsea,
    rows: o.cutoffs.map((cutoff) => ({
      cutoff,
      chisq: chisqAtRmsea(df, n, cutoff, o.divisor),
      p: pRmseaAbove(df, n, cutoff, o.divisor),
    })),
    grid: KENNY_N.flatMap((gn) =>
      KENNY_DF.map((gdf) => ({
        n: gn,
        df: gdf,
        p: o.cutoffs.map((cutoff) => pRmseaAbove(gdf, gn, cutoff, o.divisor)),
      })),
    ),
  };
}

function RmseaForm({ options: o, set, ctx, disabled }: OptionsProps<RmseaSmallDfOptions>) {
  return (
    <fieldset className="card-options" disabled={disabled}>
      <p className="hint" style={{ marginTop: 0 }}>
        How often does a correctly specified model’s RMSEA exceed the usual cutoffs? With few
        degrees of freedom and small samples, often (Kenny, Kaniskan &amp; McCoach 2015).
      </p>
      <div className="field">
        <label>Degrees of freedom and N</label>
        <div className="segmented">
          <button
            type="button"
            className={o.source === 'model' ? 'on' : ''}
            onClick={() => set({ ...o, source: 'model' })}
            title={
              ctx.cb
                ? 'The df and N of the current CB-SEM results'
                : 'Calculate the CB-SEM model first'
            }
          >
            From the CB-SEM model
          </button>
          <button
            type="button"
            className={o.source === 'manual' ? 'on' : ''}
            onClick={() => set({ ...o, source: 'manual' })}
          >
            Typed
          </button>
        </div>
      </div>
      {o.source === 'manual' && (
        <div className="row2">
          <div className="field">
            <label htmlFor="rmsea-df">df</label>
            <input
              id="rmsea-df"
              className="input num"
              type="number"
              min={1}
              step={1}
              value={o.df}
              onChange={(e) => set({ ...o, df: Math.round(clampNum(e.target.value, 1, 10000, 1)) })}
            />
          </div>
          <div className="field">
            <label htmlFor="rmsea-n">N</label>
            <input
              id="rmsea-n"
              className="input num"
              type="number"
              min={2}
              step={1}
              value={o.n}
              onChange={(e) => set({ ...o, n: Math.round(clampNum(e.target.value, 2, 1e7, 100)) })}
            />
          </div>
        </div>
      )}
      <div className="field">
        <label htmlFor="rmsea-cutoffs">Cutoffs</label>
        <input
          id="rmsea-cutoffs"
          className="input"
          defaultValue={o.cutoffs.join(', ')}
          onBlur={(e) => set({ ...o, cutoffs: parseCutoffs(e.target.value) })}
        />
      </div>
      <Choice
        label="RMSEA divides by"
        value={o.divisor}
        onChange={(divisor) => set({ ...o, divisor })}
        options={[
          ['n-1', 'N − 1 (Kenny et al.)'],
          ['n', 'N (lavaan, Mplus)'],
        ]}
      />
    </fieldset>
  );
}

/** Cutoffs from text: numbers in (0, 1), distinct, largest first; the paper's three when none is usable. */
export function parseCutoffs(raw: unknown): number[] {
  const xs = (Array.isArray(raw) ? raw : String(raw ?? '').split(/[\s,;]+/))
    .map(Number)
    .filter((x) => Number.isFinite(x) && x > 0 && x < 1);
  const out = [...new Set(xs)].sort((a, b) => b - a).slice(0, 6);
  return out.length ? out : DEFAULT_CUTOFFS;
}

const p3 = (p: number) => c(p, p >= 0.05 ? 'warn' : '', 3);

function RmseaView({ result: r }: { result: RmseaSmallDfResult }) {
  const div = r.divisor === 'n-1' ? 'N − 1' : 'N';
  return (
    <div className="tables">
      <Table
        title={`RMSEA of a correct model: df = ${r.df}, N = ${r.n}`}
        file="rmsea-small-df"
        columns={['Cutoff', 'χ² at the cutoff', 'P(RMSEA > cutoff)']}
        rows={r.rows.map((x): Row => [c(x.cutoff, undefined, 2), c(x.chisq), p3(x.p)])}
        note={`If the model is exactly right, χ² follows χ²(${r.df}) and the RMSEA exceeds a cutoff c whenever χ² > df [(${div}) c² + 1] (Kenny, Kaniskan & McCoach 2015, Equation 2). Their simulation found the real rates a little higher, especially for small N and low cutoffs.${r.rmsea !== null ? ` The model’s RMSEA is ${fmt(r.rmsea, 3)}.` : ''} With few df, Kenny et al. recommend not computing the RMSEA at all and instead estimating the parameters the model leaves out.`}
      />
      <Table
        title="P(RMSEA > cutoff) for a correct model, by N and df"
        file="rmsea-small-df-grid"
        columns={['N', 'df', ...r.rows.map((x) => `> ${fmt(x.cutoff, 2)}`)]}
        rows={r.grid.map((g): Row => [c(g.n, undefined, 0), c(g.df, undefined, 0), ...g.p.map(p3)])}
        note="Kenny et al.’s design (their Tables 1 and 2, theoretical columns). Highlighted: 5% or more of correct models judged poor."
      />
    </div>
  );
}

export const rmseaSmallDfAnalysis: AnalysisType<RmseaSmallDfOptions, RmseaSmallDfResult> = {
  id: 'rmseasmalldf',
  title: 'RMSEA with few degrees of freedom',
  sub: 'how often a correct model’s RMSEA exceeds the cutoffs (Kenny, Kaniskan & McCoach 2015)',
  group: 'CB-SEM model',
  defaults: (ctx) => ({
    source: ctx.cb ? 'model' : 'manual',
    df: 1,
    n: 200,
    cutoffs: DEFAULT_CUTOFFS,
    divisor: 'n-1',
  }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          source: oneOf(raw.source, ['model', 'manual'] as const, 'manual'),
          df: Math.round(clampNum(raw.df, 1, 10000, 1)),
          n: Math.round(clampNum(raw.n, 2, 1e7, 200)),
          cutoffs: parseCutoffs(raw.cutoffs),
          divisor: oneOf(raw.divisor, ['n-1', 'n'] as const, 'n-1'),
        }
      : null,
  Options: RmseaForm,
  View: RmseaView,
  blocked: (o, ctx) => {
    if (o.source !== 'model') return null;
    if (!ctx.cb) return 'Calculate the CB-SEM model first (Model tab), or type the df and N.';
    if (!(ctx.cb.fit.df > 0))
      return 'The CB-SEM model has no degrees of freedom: its RMSEA is not defined.';
    return null;
  },
  fingerprint: (o, ctx) => {
    const i = rmseaInputs(o, ctx);
    return fingerprint([JSON.stringify(o), i.df, i.n, i.rmsea ?? '']);
  },
  run: async (o, ctx) => rmseaSmallDf(o, ctx),
  summary: (o) =>
    `${o.source === 'model' ? 'df and N of the model' : `df ${o.df}, N ${o.n}`} · cutoffs ${o.cutoffs.join(', ')}`,
};
