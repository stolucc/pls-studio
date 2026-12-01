// Common method bias calculator (engine/cmvBias.ts; Siemsen, Roth & Oliveira 2010): how much one method factor
// shared by the measures inflates or deflates regression estimates, from the method variance of each measure and
// the latent correlations. Linear regressions with any number of predictors, a quadratic term and an interaction.
// No data: the card computes the probability limits the paper derives.

import { c, Table, type Row } from '../components/results/Table';
import {
  deflationPoint,
  interactionDeflation,
  linearCmv,
  linearCmvProblem,
  loadingOf,
  quadraticDeflation,
  shareOf,
} from '../engine/cmvBias';
import { fmt } from '../format';
import { fingerprint } from './codec';
import { Choice, clampNum, isObj, name, oneOf } from './common';
import type { AnalysisType, OptionsProps } from './types';

export const CMVBIAS_MODELS = ['linear', 'quadratic', 'interaction'] as const;
export interface CmvBiasOptions {
  model: (typeof CMVBIAS_MODELS)[number];
  /** The method effects as shares of each measure's variance or as standardised method loadings. */
  entry: 'share' | 'loading';
  /** The outcome measure's method effect (linear). */
  outcome: number;
  /** Each predictor: its method effect and its latent correlation with the outcome (quadratic: the first;
   *  interaction: the first two). */
  predictors: { name: string; method: number; rz: number }[];
  /** The latent correlation of every pair of predictors (interaction: of X and Y). */
  rxx: number;
}
export interface CmvBiasResult {
  model: CmvBiasOptions['model'];
  bz: number;
  rows: {
    name: string;
    b: number;
    share: number;
    rz: number;
    trueSlope?: number;
    observedSlope?: number;
  }[];
  r2?: number;
  trueR?: number;
  observedR?: number;
  kStar?: number;
  deflation?: number;
  /** One predictor: the bias as a share of the true slope over the predictor's method share (Figure 1). */
  curve?: { share: number; bias: number | null }[];
}

const loading = (o: CmvBiasOptions, v: number) => (o.entry === 'share' ? loadingOf(v) : v);
const used = (o: CmvBiasOptions) =>
  o.predictors.slice(0, o.model === 'linear' ? undefined : o.model === 'quadratic' ? 1 : 2);
const sigmaOf = (k: number, r: number) =>
  Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : r)));

export function cmvBias(o: CmvBiasOptions): CmvBiasResult {
  const ps = used(o);
  const b = ps.map((p) => loading(o, p.method));
  const bz = loading(o, o.outcome);
  const rows = ps.map((p, i) => ({ name: p.name, b: b[i], share: shareOf(b[i]), rz: p.rz }));
  if (o.model === 'quadratic')
    return { model: o.model, bz, rows, deflation: quadraticDeflation(b[0]) };
  if (o.model === 'interaction')
    return { model: o.model, bz, rows, deflation: interactionDeflation(b[0], b[1], o.rxx) };
  const sigma = sigmaOf(ps.length, o.rxx);
  const rz = ps.map((p) => p.rz);
  const lin = linearCmv({ sigma, rz, b, bz });
  const out: CmvBiasResult = {
    model: o.model,
    bz,
    rows: rows.map((r, i) => ({
      ...r,
      trueSlope: lin.trueSlopes[i],
      observedSlope: lin.observedSlopes[i],
    })),
    r2: lin.r2,
  };
  if (ps.length === 1) {
    out.trueR = lin.trueR;
    out.observedR = lin.observedR;
    out.curve = Array.from({ length: 9 }, (_, k) => {
      const share = k / 10;
      const s = linearCmv({ sigma, rz, b: [loadingOf(share)], bz }).observedSlopes[0];
      return { share, bias: rz[0] === 0 ? null : (s - rz[0]) / rz[0] };
    });
  }
  // the K* = 1 / r heuristic holds for equal method effects and equal correlations with the outcome
  const equal = (xs: number[]) => xs.every((x) => Math.abs(x - xs[0]) < 1e-12);
  if (ps.length > 1 && o.rxx === 0 && equal([...b, bz]) && equal(rz) && rz[0] > 0)
    out.kStar = deflationPoint(rz[0]);
  return out;
}

export function cmvBiasBlocked(o: CmvBiasOptions): string | null {
  const ps = used(o);
  if (o.model === 'interaction' && ps.length < 2) return 'An interaction needs two predictors.';
  if (!ps.length) return 'Add a predictor.';
  if (o.model !== 'linear') return null;
  return linearCmvProblem({ sigma: sigmaOf(ps.length, o.rxx), rz: ps.map((p) => p.rz) });
}

const MAX_SHARE = 0.95;
const MAX_LOADING = 4;
const clampMethod = (entry: CmvBiasOptions['entry'], v: unknown, d: number) =>
  clampNum(v, 0, entry === 'share' ? MAX_SHARE : MAX_LOADING, d);

function CmvBiasForm({ options: o, set, disabled }: OptionsProps<CmvBiasOptions>) {
  const ps = o.predictors;
  const label = o.entry === 'share' ? 'Method share' : 'Method loading';
  const setP = (i: number, p: Partial<CmvBiasOptions['predictors'][number]>) =>
    set({ ...o, predictors: ps.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  const count = o.model === 'linear' ? ps.length : o.model === 'quadratic' ? 1 : 2;
  return (
    <fieldset className="card-options" disabled={disabled}>
      <Choice
        label="Estimate"
        value={o.model}
        onChange={(model) =>
          set({
            ...o,
            model,
            predictors:
              model === 'interaction' && ps.length < 2
                ? [...ps, { name: 'Y', method: ps[0]?.method ?? 0, rz: 0.3 }]
                : ps,
          })
        }
        options={[
          ['linear', 'Linear slopes'],
          ['quadratic', 'Quadratic term'],
          ['interaction', 'Interaction term'],
        ]}
        hint="Siemsen, Roth & Oliveira (2010): one method factor, uncorrelated with the latent variables, adds b·M to every measure; latent variables and M standardised, large samples (probability limits of OLS)."
      />
      <Choice
        label="Method effects as"
        value={o.entry}
        onChange={(entry) => set({ ...o, entry })}
        options={[
          ['share', 'Share of variance'],
          ['loading', 'Method loading b'],
        ]}
        hint="Share: the proportion of a measure’s variance due to the method factor (Doty & Glick 1998 found .32 on average); b = √(share / (1 − share))."
      />
      {o.model === 'linear' && (
        <div className="field">
          <label htmlFor="cmv-outcome">{label}: outcome</label>
          <input
            id="cmv-outcome"
            className="input num"
            type="number"
            step={0.01}
            value={o.outcome}
            onChange={(e) => set({ ...o, outcome: clampMethod(o.entry, e.target.value, 0) })}
          />
        </div>
      )}
      <table className="grid">
        <thead>
          <tr>
            <th>Predictor</th>
            <th>{label}</th>
            {o.model === 'linear' && <th>r with outcome</th>}
            {o.model === 'linear' && ps.length > 1 && <th />}
          </tr>
        </thead>
        <tbody>
          {ps.slice(0, count).map((p, i) => (
            <tr key={i}>
              <td>
                <input
                  className="input"
                  aria-label={`Name of predictor ${i + 1}`}
                  value={p.name}
                  onChange={(e) => setP(i, { name: e.target.value })}
                />
              </td>
              <td>
                <input
                  className="input num"
                  type="number"
                  step={0.01}
                  aria-label={`${label} of ${p.name}`}
                  value={p.method}
                  onChange={(e) => setP(i, { method: clampMethod(o.entry, e.target.value, 0) })}
                />
              </td>
              {o.model === 'linear' && (
                <td>
                  <input
                    className="input num"
                    type="number"
                    step={0.05}
                    aria-label={`Correlation of ${p.name} with the outcome`}
                    value={p.rz}
                    onChange={(e) => setP(i, { rz: clampNum(e.target.value, -0.99, 0.99, 0) })}
                  />
                </td>
              )}
              {o.model === 'linear' && ps.length > 1 && (
                <td>
                  <button
                    type="button"
                    className="btn sm ghost"
                    aria-label={`Remove ${p.name}`}
                    onClick={() => set({ ...o, predictors: ps.filter((_, k) => k !== i) })}
                  >
                    ×
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {o.model === 'linear' && ps.length < 10 && (
        <button
          type="button"
          className="btn sm ghost"
          onClick={() =>
            set({
              ...o,
              predictors: [
                ...ps,
                { name: `X${ps.length + 1}`, method: ps[0]?.method ?? 0, rz: 0.3 },
              ],
            })
          }
        >
          Add predictor
        </button>
      )}
      {(o.model === 'interaction' || (o.model === 'linear' && ps.length > 1)) && (
        <div className="field">
          <label htmlFor="cmv-rxx">Latent correlation between predictors</label>
          <input
            id="cmv-rxx"
            className="input num"
            type="number"
            step={0.05}
            value={o.rxx}
            onChange={(e) => set({ ...o, rxx: clampNum(e.target.value, -0.99, 0.99, 0) })}
          />
        </div>
      )}
    </fieldset>
  );
}

const pct = (x: number) => `${fmt(100 * x, 1)}%`;

function CmvBiasView({ result: r }: { result: CmvBiasResult }) {
  if (r.model !== 'linear') {
    const d = r.deflation!;
    const what = r.model === 'quadratic' ? 'quadratic' : 'interaction';
    return (
      <div className="tables">
        <Table
          title={`Common method variance and the ${what} term`}
          file="cmv-bias-deflation"
          columns={['Predictor', 'Method loading b', 'Method share']}
          rows={r.rows.map((x): Row => [c(x.name), c(x.b), c(x.share)])}
          note={`True ${what} effect / observed = ${fmt(d, 3)}: the observed estimate is ${pct(1 / d)} of the true one; multiply it by ${fmt(d, 2)} to undo the attenuation. Common method variance cannot create a ${what} effect, only deflate one (Siemsen, Roth & Oliveira 2010, Equation ${r.model === 'quadratic' ? '22' : '26'}).`}
        />
      </div>
    );
  }
  return (
    <div className="tables">
      <Table
        title={`Common method bias in the slopes (outcome: b = ${fmt(r.bz, 3)}, share ${fmt(shareOf(r.bz), 3)})`}
        file="cmv-bias-slopes"
        columns={[
          'Predictor',
          'Method loading b',
          'Method share',
          'r with outcome',
          'True slope',
          'Observed slope',
          'Bias',
          'True / observed',
        ]}
        rows={r.rows.map((x): Row => {
          const bias = x.observedSlope! - x.trueSlope!;
          return [
            c(x.name),
            c(x.b),
            c(x.share),
            c(x.rz),
            c(x.trueSlope!),
            c(x.observedSlope!),
            c(bias, bias > 0 ? 'warn' : ''),
            c(x.observedSlope === 0 ? null : x.trueSlope! / x.observedSlope!),
          ];
        })}
        note={`Standardised slopes in large samples: true, Σ⁻¹c; observed, (Σ + b bᵀ)⁻¹(c + b·b_Z), with Σ the latent predictor correlations and c their correlations with the outcome (Siemsen, Roth & Oliveira 2010, Equations 7, 8, 13 and 15). A positive bias inflates the estimate, a negative one deflates it: method variance adds covariance but also lowers the measures’ reliability, and with several predictors more of it is partialled out.${r.rows.length === 1 && r.rows[0].rz !== 0 ? ` With one predictor it inflates exactly when b_Z / b_X > r (here ${fmt(r.bz / r.rows[0].b, 3)} against ${fmt(r.rows[0].rz, 3)}).` : ''} True R² = ${fmt(r.r2!, 3)}.`}
      />
      {r.observedR !== undefined && (
        <p className="hint">
          Correlation: true {fmt(r.trueR!, 3)}, observed {fmt(r.observedR, 3)} (Equation 11). Unlike
          the slope, the correlation is biased even when only the outcome’s measure carries method
          variance.
        </p>
      )}
      {r.kStar !== undefined && (
        <p className="hint">
          Equal method effects and correlations, uncorrelated predictors: the bias turns from
          inflation to deflation at K* = 1 / r = {fmt(r.kStar, 2)} predictors (Equation 18).
        </p>
      )}
      {r.curve && (
        <Table
          title="Bias over the predictor’s method share"
          file="cmv-bias-curve"
          columns={['Method share of the predictor', 'Bias, share of the true slope']}
          rows={r.curve.map(
            (x): Row => [c(x.share, undefined, 1), c(x.bias === null ? null : pct(x.bias))],
          )}
          note="The outcome’s method effect and the true correlation as set above (the paper’s Figure 1 draws this for outcome shares of 10, 20 and 40% at r = .3): the bias first grows with the predictor’s method share, then falls and turns negative as attenuation wins."
        />
      )}
    </div>
  );
}

export const cmvBiasAnalysis: AnalysisType<CmvBiasOptions, CmvBiasResult> = {
  id: 'cmvbias',
  title: 'Common method bias calculator',
  sub: 'how one method factor inflates or deflates regression estimates (Siemsen, Roth & Oliveira 2010)',
  group: 'Measurement',
  defaults: () => ({
    model: 'linear',
    entry: 'share',
    outcome: 0.32,
    predictors: [{ name: 'X', method: 0.32, rz: 0.3 }],
    rxx: 0,
  }),
  parseOptions: (raw) => {
    if (!isObj(raw)) return null;
    const entry = oneOf(raw.entry, ['share', 'loading'] as const, 'share');
    const predictors = (Array.isArray(raw.predictors) ? raw.predictors : [])
      .filter(isObj)
      .slice(0, 10)
      .map((p, i) => ({
        name: name(p.name) || `X${i + 1}`,
        method: clampMethod(entry, p.method, 0),
        rz: clampNum(p.rz, -0.99, 0.99, 0),
      }));
    return {
      model: oneOf(raw.model, CMVBIAS_MODELS, 'linear'),
      entry,
      outcome: clampMethod(entry, raw.outcome, 0),
      predictors: predictors.length ? predictors : [{ name: 'X', method: 0, rz: 0.3 }],
      rxx: clampNum(raw.rxx, -0.99, 0.99, 0),
    };
  },
  Options: CmvBiasForm,
  View: CmvBiasView,
  blocked: cmvBiasBlocked,
  fingerprint: (o) => fingerprint([JSON.stringify(o)]),
  run: async (o) => cmvBias(o),
  summary: (o) =>
    `${o.model} · ${used(o).length} predictor${used(o).length === 1 ? '' : 's'} · method ${o.entry === 'share' ? 'shares' : 'loadings'}`,
};
