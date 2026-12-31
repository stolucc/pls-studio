// NCA's difference test of two effect sizes as an analysis card (Dul 2027, NCA's nca_difference): is a
// condition more necessary than another (contrast), in one group than in another (independent), or at one
// measurement than at another (paired)?

import type { Dataset } from '../engine/types';
import { NCA_CEILINGS, type NcaCeiling } from '../rengine/nca';
import {
  NCA_DIFFERENCE_TYPES,
  type NcaDifferenceRequest,
  type NcaDifferenceResult,
  type NcaDifferenceScope,
  type NcaDifferenceSeeds,
  type NcaDifferenceType,
} from '../rengine/ncaDifference';
import { c, pCell, Table } from '../components/results/Table';
import { fingerprint } from './codec';
import { CEILING_NAME } from './nca';
import type { AnalysisCtx, AnalysisType } from './types';
import { NcaDifferenceCharts } from './cardCharts';

export interface NcaDifferenceOptions {
  type: NcaDifferenceType;
  x1: string;
  x2: string;
  y1: string;
  y2: string;
  group: string;
  /** The two values of the group column to compare (independent). */
  levels: [number, number] | null;
  ceilings: NcaCeiling[];
  scope: 'pooled' | 'normalized' | 'theoretical';
  theoretical: [number, number, number, number];
  permutations: number;
  /** set.seed() before the test (empty: none). */
  seed: number | null;
  /** The permutation seeds as NCA 5.1 or as NCA 5.0 (Dul 2027's printed output). */
  seeds: NcaDifferenceSeeds;
}

const TYPE_NAME: Record<NcaDifferenceType, string> = {
  contrast: 'Two conditions, one sample (contrast)',
  independent: 'Two independent groups',
  paired: 'Two measurements of the same cases (paired)',
};

const SCOPE_NAME = {
  pooled: 'Pooled empirical scope of both sides',
  normalized: 'Each variable normalised to 0–1',
  theoretical: 'Theoretical scope',
} as const;

/** The names of side 1 and side 2 in the results. */
export function sideNames(o: NcaDifferenceOptions): [string, string] {
  if (o.type === 'contrast') return [o.x1 || 'X1', o.x2 || 'X2'];
  if (o.type === 'independent')
    return o.levels
      ? [`${o.group} = ${o.levels[0]}`, `${o.group} = ${o.levels[1]}`]
      : ['group 1', 'group 2'];
  return ['first measurement', 'second measurement'];
}

/** The columns the options use. */
function used(o: NcaDifferenceOptions): string[] {
  if (o.type === 'contrast') return [o.x1, o.x2, o.y1];
  if (o.type === 'independent') return [o.x1, o.y1, o.group];
  return [o.x1, o.y1, o.x2, o.y2];
}

export function ncaDifferenceRequestOf(o: NcaDifferenceOptions): NcaDifferenceRequest {
  const scope: NcaDifferenceScope = o.scope === 'theoretical' ? o.theoretical : o.scope;
  return {
    type: o.type,
    x1: o.x1,
    x2: o.type === 'independent' ? undefined : o.x2,
    y1: o.y1,
    y2: o.type === 'paired' ? o.y2 : undefined,
    group: o.type === 'independent' ? o.group : undefined,
    levels: o.type === 'independent' && o.levels ? o.levels : undefined,
    ceilings: o.ceilings,
    scope,
    permutations: o.permutations,
    seed: o.seed,
    seeds: o.seeds,
  };
}

function input(ctx: AnalysisCtx): Dataset | null {
  return ctx.data && !(ctx.data.moments && ctx.data.cols.length === 0) ? ctx.data : null;
}

/** The distinct values of a column (at most 50), for the group choice. */
export function distinctValues(ds: Dataset, name: string): number[] {
  const k = ds.names.indexOf(name);
  if (k < 0) return [];
  const seen = new Set<number>();
  for (const v of ds.cols[k]) {
    if (Number.isFinite(v)) seen.add(v);
    if (seen.size > 50) break;
  }
  return [...seen].sort((a, b) => a - b);
}

const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : '');
const finite4 = (v: unknown): v is [number, number, number, number] =>
  Array.isArray(v) && v.length === 4 && v.every((x) => typeof x === 'number' && Number.isFinite(x));

function ColumnSelect({
  id,
  label,
  value,
  columns,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  columns: string[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose…</option>
        {columns.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </div>
  );
}

function NcaDifferenceForm({
  options: o,
  set,
  ctx,
  disabled,
}: {
  options: NcaDifferenceOptions;
  set: (o: NcaDifferenceOptions) => void;
  ctx: AnalysisCtx;
  disabled: boolean;
}) {
  const ds = input(ctx);
  const columns = ds?.names ?? [];
  const groupValues = ds && o.group ? distinctValues(ds, o.group) : [];
  return (
    <fieldset className="card-options" disabled={disabled}>
      <p className="hint" style={{ marginTop: 0 }}>
        Is an NCA effect size larger for one side than for the other? The observed difference is
        compared with the differences after swapping the two sides at random (Dul 2027, as NCA’s
        nca_difference).
      </p>
      {!ds ? (
        <div className="empty-results">Import raw data first.</div>
      ) : (
        <>
          <div className="field">
            <label htmlFor="ncad-type">Compare</label>
            <select
              id="ncad-type"
              className="select"
              value={o.type}
              onChange={(e) => set({ ...o, type: e.target.value as NcaDifferenceType })}
            >
              {NCA_DIFFERENCE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_NAME[t]}
                </option>
              ))}
            </select>
          </div>
          {o.type === 'contrast' && (
            <>
              <ColumnSelect
                id="ncad-x1"
                label="Condition 1 (X1)"
                value={o.x1}
                columns={columns}
                onChange={(x1) => set({ ...o, x1 })}
              />
              <ColumnSelect
                id="ncad-x2"
                label="Condition 2 (X2)"
                value={o.x2}
                columns={columns}
                onChange={(x2) => set({ ...o, x2 })}
              />
              <ColumnSelect
                id="ncad-y"
                label="Outcome (Y)"
                value={o.y1}
                columns={columns}
                onChange={(y1) => set({ ...o, y1 })}
              />
            </>
          )}
          {o.type === 'independent' && (
            <>
              <ColumnSelect
                id="ncad-x1"
                label="Condition (X)"
                value={o.x1}
                columns={columns}
                onChange={(x1) => set({ ...o, x1 })}
              />
              <ColumnSelect
                id="ncad-y"
                label="Outcome (Y)"
                value={o.y1}
                columns={columns}
                onChange={(y1) => set({ ...o, y1 })}
              />
              <ColumnSelect
                id="ncad-group"
                label="Group"
                value={o.group}
                columns={columns}
                onChange={(group) => {
                  const values = distinctValues(ds, group);
                  set({
                    ...o,
                    group,
                    levels: values.length >= 2 ? [values[0], values[1]] : null,
                  });
                }}
              />
              {o.group && (
                <div className="field">
                  <label>Groups to compare (1, 2)</label>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {[0, 1].map((i) => (
                      <select
                        key={i}
                        aria-label={`Group ${i + 1}`}
                        className="select"
                        value={o.levels?.[i] ?? ''}
                        onChange={(e) => {
                          const next: [number, number] = o.levels ? [...o.levels] : [NaN, NaN];
                          next[i] = Number(e.target.value);
                          set({ ...o, levels: next });
                        }}
                      >
                        {groupValues.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
          {o.type === 'paired' && (
            <>
              <ColumnSelect
                id="ncad-x1"
                label="Condition, first measurement (X1)"
                value={o.x1}
                columns={columns}
                onChange={(x1) => set({ ...o, x1 })}
              />
              <ColumnSelect
                id="ncad-y1"
                label="Outcome, first measurement (Y1)"
                value={o.y1}
                columns={columns}
                onChange={(y1) => set({ ...o, y1 })}
              />
              <ColumnSelect
                id="ncad-x2"
                label="Condition, second measurement (X2)"
                value={o.x2}
                columns={columns}
                onChange={(x2) => set({ ...o, x2 })}
              />
              <ColumnSelect
                id="ncad-y2"
                label="Outcome, second measurement (Y2)"
                value={o.y2}
                columns={columns}
                onChange={(y2) => set({ ...o, y2 })}
              />
            </>
          )}
          <div className="field">
            <label>Ceiling lines</label>
            {NCA_CEILINGS.map((cl) => (
              <label key={cl} className="check">
                <input
                  type="checkbox"
                  checked={o.ceilings.includes(cl)}
                  // (the last ceiling ticked stays: the test needs one)
                  disabled={o.ceilings.length === 1 && o.ceilings.includes(cl)}
                  onChange={(e) =>
                    set({
                      ...o,
                      ceilings: NCA_CEILINGS.filter((k) =>
                        k === cl ? e.target.checked : o.ceilings.includes(k),
                      ),
                    })
                  }
                />{' '}
                {CEILING_NAME[cl]}
              </label>
            ))}
          </div>
          <div className="field">
            <label htmlFor="ncad-scope">Common scope</label>
            <select
              id="ncad-scope"
              className="select"
              value={o.scope}
              onChange={(e) =>
                set({ ...o, scope: e.target.value as NcaDifferenceOptions['scope'] })
              }
            >
              {(['pooled', 'normalized', 'theoretical'] as const).map((s) => (
                <option key={s} value={s}>
                  {SCOPE_NAME[s]}
                </option>
              ))}
            </select>
          </div>
          {o.scope === 'theoretical' && (
            <div className="field">
              <label>Scope: X min, X max, Y min, Y max</label>
              <div style={{ display: 'flex', gap: 4 }}>
                {o.theoretical.map((v, i) => (
                  <input
                    key={i}
                    aria-label={['X min', 'X max', 'Y min', 'Y max'][i]}
                    className="input num"
                    type="number"
                    value={v}
                    onChange={(e) => {
                      const next = [...o.theoretical] as [number, number, number, number];
                      const n = Number(e.target.value);
                      next[i] = Number.isFinite(n) ? n : 0;
                      set({ ...o, theoretical: next });
                    }}
                  />
                ))}
              </div>
            </div>
          )}
          <div className="field">
            <label htmlFor="ncad-perm">Permutations (0: no test)</label>
            <input
              id="ncad-perm"
              className="input num"
              type="number"
              min={0}
              max={20000}
              value={o.permutations}
              onChange={(e) =>
                set({
                  ...o,
                  permutations: Math.max(
                    0,
                    Math.min(20000, Math.round(Number(e.target.value)) || 0),
                  ),
                })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="ncad-seed">Seed (empty: none)</label>
            <input
              id="ncad-seed"
              className="input num"
              type="number"
              value={o.seed ?? ''}
              onChange={(e) => {
                const n = Math.round(Number(e.target.value));
                set({ ...o, seed: e.target.value === '' || !Number.isFinite(n) ? null : n });
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="ncad-seeds">Permutations drawn as</label>
            <select
              id="ncad-seeds"
              className="select"
              value={o.seeds}
              onChange={(e) => set({ ...o, seeds: e.target.value as NcaDifferenceSeeds })}
            >
              <option value="nca5.1">NCA 5.1 (current)</option>
              <option value="nca5.0">NCA 5.0 (the output printed in Dul 2027)</option>
            </select>
          </div>
        </>
      )}
    </fieldset>
  );
}

export function NcaDifferenceView({
  r,
  options,
}: {
  r: NcaDifferenceResult;
  options?: NcaDifferenceOptions;
}) {
  const [one, two] = options ? sideNames(options) : ['side 1', 'side 2'];
  const sizes = r.type === 'contrast' ? `n = ${r.n1}` : `n = ${r.n1} and ${r.n2}`;
  const version = r.seeds === 'nca5.0' ? 'NCA 5.0' : 'NCA 5.1';
  const seed = r.seed === null ? '' : `, after set.seed(${r.seed}), drawn as ${version}`;
  const test = r.permutations
    ? `p = (b + 1) / (R + 1) from R = ${r.permutations} permutations${seed}, b of them with a difference at least as large in absolute value as the observed one (NCA’s nca_difference)`
    : 'no permutation test';
  return (
    <div className="tables">
      <Table
        title="Difference of the effect sizes"
        file="nca-difference"
        columns={['Ceiling', `d (${one})`, `d (${two})`, 'Difference (2 − 1)', 'p']}
        rows={r.ceilings.map((k) => [
          c(CEILING_NAME[k.ceiling]),
          c(k.d1),
          c(k.d2),
          c(k.difference),
          pCell(k.p),
        ])}
        note={`${TYPE_NAME[r.type]}, ${sizes}. Both effect sizes refer to the common scope X ${r.scope[0]}–${r.scope[1]}, Y ${r.scope[2]}–${r.scope[3]}. ${test}.`}
      />
    </div>
  );
}

export const ncaDifferenceAnalysis: AnalysisType<NcaDifferenceOptions, NcaDifferenceResult> = {
  id: 'ncadiff',
  title: 'NCA difference test',
  sub: 'Compare two NCA effect sizes by permutation',
  group: 'Necessary conditions',
  defaults: () => ({
    type: 'contrast',
    x1: '',
    x2: '',
    y1: '',
    y2: '',
    group: '',
    levels: null,
    ceilings: ['ce_fdh'],
    scope: 'pooled',
    theoretical: [0, 1, 0, 1],
    permutations: 1000,
    seed: 123,
    seeds: 'nca5.1',
  }),
  parseOptions: (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const p = Number(r.permutations);
    const ceilings = Array.isArray(r.ceilings)
      ? NCA_CEILINGS.filter((cl) => (r.ceilings as unknown[]).includes(cl))
      : [];
    const levels =
      Array.isArray(r.levels) &&
      r.levels.length === 2 &&
      r.levels.every((v) => typeof v === 'number' && Number.isFinite(v))
        ? (r.levels as [number, number])
        : null;
    const seed = Number(r.seed);
    return {
      type: NCA_DIFFERENCE_TYPES.includes(r.type as NcaDifferenceType)
        ? (r.type as NcaDifferenceType)
        : 'contrast',
      x1: str(r.x1),
      x2: str(r.x2),
      y1: str(r.y1),
      y2: str(r.y2),
      group: str(r.group),
      levels,
      ceilings: ceilings.length ? ceilings : ['ce_fdh'],
      scope: r.scope === 'normalized' || r.scope === 'theoretical' ? r.scope : 'pooled',
      theoretical: finite4(r.theoretical) ? r.theoretical : [0, 1, 0, 1],
      permutations: Number.isFinite(p) ? Math.max(0, Math.min(20000, Math.round(p))) : 1000,
      seed: r.seed === null || !Number.isFinite(seed) ? null : Math.round(seed),
      seeds: r.seeds === 'nca5.0' ? 'nca5.0' : 'nca5.1',
    };
  },
  Options: NcaDifferenceForm,
  View: ({ result, options }) => (
    <>
      <NcaDifferenceCharts r={result} />
      <NcaDifferenceView r={result} options={options} />
    </>
  ),
  blocked: (o, ctx) => {
    const ds = input(ctx);
    if (!ds)
      return 'The NCA difference test needs raw data: import a dataset (not a covariance matrix).';
    const cols = used(o);
    if (cols.some((n) => !n)) return 'Choose all the variables of the comparison.';
    const missing = cols.filter((n) => !ds.names.includes(n));
    if (missing.length) return `Not in the data: ${missing.join(', ')}.`;
    if (new Set(cols).size !== cols.length) return 'Choose a different column for each role.';
    if (o.type === 'independent' && (!o.levels || o.levels[0] === o.levels[1]))
      return 'Choose two different groups to compare.';
    if (!o.ceilings.length) return 'Choose at least one ceiling line.';
    const t = o.theoretical;
    if (o.scope === 'theoretical' && !(t[0] < t[1] && t[2] < t[3]))
      return 'The theoretical scope needs X min < X max and Y min < Y max.';
    return null;
  },
  fingerprint: (o, ctx) => {
    const ds = input(ctx);
    if (!ds) return null;
    const cols = used(o).map((n) => ds.names.indexOf(n));
    if (cols.some((k) => k < 0)) return null;
    return fingerprint(cols.flatMap((k) => [ds.names[k], ds.cols[k]]));
  },
  run: async (o, ctx) => {
    const { ncaDifferenceR } = await import('../rengine/ncaDifference');
    return ncaDifferenceR(input(ctx)!, ncaDifferenceRequestOf(o));
  },
  script: async (o, ctx) => {
    const { ncaDifferenceScriptR } = await import('../rengine/ncaDifference');
    return ncaDifferenceScriptR(input(ctx)!, ncaDifferenceRequestOf(o));
  },
  summary: (o) => {
    const cols = used(o);
    if (cols.some((n) => !n)) return 'not set up yet';
    const [one, two] = sideNames(o);
    const lines = o.ceilings.map((cl) => CEILING_NAME[cl]).join(', ');
    const test = o.permutations ? `${o.permutations} permutations` : 'no test';
    return `${one} vs ${two} (${o.type}) · ${lines} · ${test}`;
  },
};
