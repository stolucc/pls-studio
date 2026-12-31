// NCA's power analysis as an analysis card (Dul 2027, NCA's nca_power): how likely is NCA's permutation test to
// find a necessary condition of a given effect size in a sample of a given size? No data needed.

import { NCA_CEILINGS, type NcaCeiling } from '../rengine/nca';
import type { NcaPowerRequest, NcaPowerResult } from '../rengine/ncaPower';
import { c, Table } from '../components/results/Table';
import { fingerprint } from './codec';
import { CEILING_NAME, numberList } from './nca';
import type { AnalysisType } from './types';
import { NcaPowerCharts } from './cardCharts';

export interface NcaPowerOptions {
  /** Sample sizes, typed as a list ("20, 50, 100"). */
  n: string;
  /** Effect sizes, typed as a list. */
  effect: string;
  /** Slopes of the ceiling line, typed as a list. */
  slope: string;
  ceilings: NcaCeiling[];
  threshold: number;
  replications: number;
  permutations: number;
  /** set.seed() first (empty: none). */
  seed: number | null;
}

/** The typed lists as numbers, or a message saying what is wrong. */
export function ncaPowerRequestOf(o: NcaPowerOptions): NcaPowerRequest | string {
  const n = numberList(o.n);
  if (!n?.length || !n.every((v) => Number.isInteger(v) && v >= 3 && v <= 5000))
    return 'Sample sizes: whole numbers from 3 to 5000, separated by commas.';
  const effect = numberList(o.effect);
  if (!effect?.length || !effect.every((v) => v > 0 && v < 1))
    return 'Effect sizes: numbers larger than 0 and smaller than 1, separated by commas.';
  const slope = numberList(o.slope);
  if (!slope?.length || !slope.every((v) => v > 0 && v <= 100))
    return 'Slopes: numbers larger than 0 (at most 100), separated by commas.';
  if (!o.ceilings.length) return 'Choose at least one ceiling line.';
  if (!(o.threshold > 0 && o.threshold < 1)) return 'The threshold p-value lies between 0 and 1.';
  return {
    n: [...new Set(n)],
    effect: [...new Set(effect)],
    slope: [...new Set(slope)],
    ceilings: o.ceilings,
    threshold: o.threshold,
    replications: o.replications,
    permutations: o.permutations,
    seed: o.seed,
  };
}

const whole = (v: string, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, Math.round(Number(v)) || lo));

function NcaPowerForm({
  options: o,
  set,
  disabled,
}: {
  options: NcaPowerOptions;
  set: (o: NcaPowerOptions) => void;
  disabled: boolean;
}) {
  return (
    <fieldset className="card-options" disabled={disabled}>
      <p className="hint" style={{ marginTop: 0 }}>
        How often would NCA’s permutation test find a necessary condition of this size? Random
        samples are drawn from a population with an empty upper-left corner of that size (uniform X
        and Y under a straight ceiling line), and each is tested (Dul 2027, as NCA’s nca_power).
      </p>
      <div className="field">
        <label htmlFor="ncap-n">Sample sizes</label>
        <input
          id="ncap-n"
          className="input"
          value={o.n}
          onChange={(e) => set({ ...o, n: e.target.value.slice(0, 200) })}
        />
      </div>
      <div className="field">
        <label htmlFor="ncap-effect">Effect sizes in the population</label>
        <input
          id="ncap-effect"
          className="input"
          value={o.effect}
          onChange={(e) => set({ ...o, effect: e.target.value.slice(0, 200) })}
        />
      </div>
      <div className="field">
        <label htmlFor="ncap-slope">Slopes of the ceiling line</label>
        <input
          id="ncap-slope"
          className="input"
          value={o.slope}
          onChange={(e) => set({ ...o, slope: e.target.value.slice(0, 200) })}
        />
      </div>
      <div className="field">
        <label>Ceiling lines</label>
        {NCA_CEILINGS.map((cl) => (
          <label key={cl} className="check">
            <input
              type="checkbox"
              checked={o.ceilings.includes(cl)}
              // (the last ceiling ticked stays: the analysis needs one)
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
        <label htmlFor="ncap-p">Significant when p ≤</label>
        <input
          id="ncap-p"
          className="input num"
          type="number"
          step={0.01}
          min={0.001}
          max={0.5}
          value={o.threshold}
          onChange={(e) => {
            const v = Number(e.target.value);
            set({ ...o, threshold: Number.isFinite(v) ? v : 0.05 });
          }}
        />
      </div>
      <div className="field">
        <label htmlFor="ncap-rep">Random samples per combination</label>
        <input
          id="ncap-rep"
          className="input num"
          type="number"
          min={1}
          max={10000}
          value={o.replications}
          onChange={(e) => set({ ...o, replications: whole(e.target.value, 1, 10000) })}
        />
      </div>
      <div className="field">
        <label htmlFor="ncap-perm">Permutations of each test</label>
        <input
          id="ncap-perm"
          className="input num"
          type="number"
          min={1}
          max={10000}
          value={o.permutations}
          onChange={(e) => set({ ...o, permutations: whole(e.target.value, 1, 10000) })}
        />
      </div>
      <div className="field">
        <label htmlFor="ncap-seed">Seed (empty: none)</label>
        <input
          id="ncap-seed"
          className="input num"
          type="number"
          value={o.seed ?? ''}
          onChange={(e) => {
            const n = Math.round(Number(e.target.value));
            set({ ...o, seed: e.target.value === '' || !Number.isFinite(n) ? null : n });
          }}
        />
      </div>
    </fieldset>
  );
}

export function NcaPowerView({ r }: { r: NcaPowerResult }) {
  const seed = r.seed === null ? '' : `, after set.seed(${r.seed})`;
  return (
    <div className="tables">
      <Table
        title="Power of NCA’s test"
        file="nca-power"
        columns={['Ceiling', 'n', 'Effect size', 'Slope', 'Intercept', 'Power']}
        rows={r.rows.map((k) => [
          c(CEILING_NAME[k.ceiling]),
          c(k.n, undefined, 0),
          c(k.effect),
          c(k.slope),
          c(k.intercept),
          c(k.power),
        ])}
        note={`Power: the share of ${r.replications} random samples in which NCA’s permutation test (${r.permutations} permutations) gives p ≤ ${r.threshold}${seed}. Population: X and Y uniform on the unit square under the ceiling line Y = intercept + slope × X, the intercept chosen so that the empty zone above it is the effect size (NCA’s nca_power).`}
      />
    </div>
  );
}

export const ncaPowerAnalysis: AnalysisType<NcaPowerOptions, NcaPowerResult> = {
  id: 'ncapower',
  title: 'NCA power analysis',
  sub: 'Power of NCA’s test for a planned study',
  group: 'Necessary conditions',
  defaults: () => ({
    n: '20, 50, 100',
    effect: '0.1',
    slope: '1',
    ceilings: ['ce_fdh'],
    threshold: 0.05,
    replications: 100,
    permutations: 200,
    seed: 123,
  }),
  parseOptions: (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const text = (v: unknown, fallback: string) =>
      typeof v === 'string' ? v.slice(0, 200) : fallback;
    const count = (v: unknown, fallback: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(1, Math.min(10000, Math.round(n))) : fallback;
    };
    const ceilings = Array.isArray(r.ceilings)
      ? NCA_CEILINGS.filter((cl) => (r.ceilings as unknown[]).includes(cl))
      : [];
    const threshold = Number(r.threshold);
    const seed = Number(r.seed);
    return {
      n: text(r.n, '20, 50, 100'),
      effect: text(r.effect, '0.1'),
      slope: text(r.slope, '1'),
      ceilings: ceilings.length ? ceilings : ['ce_fdh'],
      threshold: threshold > 0 && threshold < 1 ? threshold : 0.05,
      replications: count(r.replications, 100),
      permutations: count(r.permutations, 200),
      seed: r.seed === null || !Number.isFinite(seed) ? null : Math.round(seed),
    };
  },
  Options: NcaPowerForm,
  View: ({ result }) => (
    <>
      <NcaPowerCharts r={result} />
      <NcaPowerView r={result} />
    </>
  ),
  blocked: (o) => {
    const q = ncaPowerRequestOf(o);
    return typeof q === 'string' ? q : null;
  },
  fingerprint: () => fingerprint(['ncapower']),
  run: async (o) => {
    const q = ncaPowerRequestOf(o);
    if (typeof q === 'string') throw new Error(q);
    return (await import('../rengine/ncaPower')).ncaPowerR(q);
  },
  script: async (o) => {
    const q = ncaPowerRequestOf(o);
    if (typeof q === 'string') throw new Error(q);
    return (await import('../rengine/ncaPower')).ncaPowerScriptR(q);
  },
  summary: (o) => {
    const q = ncaPowerRequestOf(o);
    if (typeof q === 'string') return 'not set up yet';
    const lines = q.ceilings.map((cl) => CEILING_NAME[cl]).join(', ');
    return `n = ${q.n.join(', ')} · effect ${q.effect.join(', ')} · ${lines} · ${q.replications} samples`;
  },
};
