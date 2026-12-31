// The class enumeration card's population, as a grid to edit and a picture to see: one column per class (its share
// of the population), one row per item (its probability or mean in each class, with its loading or variance), or
// per growth class its growth parameters; with each class's item profile or mean trajectory drawn, as the classes
// a sample is drawn from.

import { useEffect, useState } from 'react';
import type { ClassEnumDesign, GrowthClass } from '../engine/classEnum';
import { seriesColor } from '../figure/palette';

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** A number input that keeps what is typed until it is a number. */
function Num({
  value,
  onChange,
  label,
  width = 54,
}: {
  value: number;
  onChange: (v: number) => void;
  label: string;
  width?: number;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    if (Number(text) !== value) setText(String(value));
    // (only when the value changes from outside)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      className="input num"
      aria-label={label}
      inputMode="decimal"
      style={{ width }}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const v = Number(e.target.value);
        if (e.target.value.trim() !== '' && Number.isFinite(v)) onChange(v);
      }}
    />
  );
}

/** Shares rescaled to add up to 1. */
export const normalised = (shares: number[]) => {
  const sum = shares.reduce((a, b) => a + b, 0);
  return sum > 0 ? shares.map((s) => r3(s / sum)) : shares;
};
/** A class added: a copy of the last, with an equal share taken from the others. */
export function addClass(o: ClassEnumDesign): ClassEnumDesign {
  const K = o.shares.length;
  const shares = [...o.shares.map((s) => r3((s * K) / (K + 1))), 0];
  shares[K] = r3(1 - shares.slice(0, K).reduce((a, b) => a + b, 0));
  return {
    ...o,
    shares,
    items: o.items.map((row) => [...row, row[K - 1] ?? 0.5]),
    growth: o.growth.length
      ? [...o.growth, structuredClone(o.growth[o.growth.length - 1])]
      : o.growth,
  };
}
/** A class removed; the other shares rescaled to add up to 1. */
export function removeClass(o: ClassEnumDesign, k: number): ClassEnumDesign {
  return {
    ...o,
    shares: normalised(o.shares.filter((_, j) => j !== k)),
    items: o.items.map((row) => row.filter((_, j) => j !== k)),
    growth: o.growth.filter((_, j) => j !== k),
  };
}

/**
 * Growth parameters for every class that has none (a growth mixture chosen for a population of item classes):
 * intercept means one unit apart, a slope of 0.5, unit intercept variance, slope variance 0.2, residuals 0.5.
 */
export function withGrowthClasses(o: ClassEnumDesign): ClassEnumDesign {
  if (o.growth.length === o.shares.length) return o;
  const growth = o.shares.map(
    (_, k): GrowthClass =>
      o.growth[k] ?? { alpha: [k, 0.5], psi: [1, 0, 0.2], theta: o.times.map(() => 0.5) },
  );
  return { ...o, growth };
}

/** The classes' item profiles (or mean trajectories) as lines. */
export function ProfileChart({
  xs,
  xLabels,
  lines,
  yLabel,
  yRange,
  shares,
}: {
  xs: number[];
  xLabels: string[];
  lines: number[][];
  yLabel: string;
  yRange?: [number, number];
  shares: number[];
}) {
  const W = 360;
  const H = 180;
  const L = 44;
  const R = 12;
  const T = 10;
  const B = 34;
  const all = lines.flat().filter(Number.isFinite);
  if (!all.length || xs.length < 2) return null;
  let [lo, hi] = yRange ?? [Math.min(...all), Math.max(...all)];
  if (hi - lo < 1e-9) {
    lo -= 1;
    hi += 1;
  }
  const pad = yRange ? 0 : (hi - lo) * 0.08;
  lo -= pad;
  hi += pad;
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const px = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - R);
  const py = (y: number) => T + (1 - (y - lo) / (hi - lo)) * (H - T - B);
  // (round ticks: steps of 1, 2 or 5 times a power of 10)
  const raw = (hi - lo) / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((st) => st >= raw) ?? raw;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) ticks.push(r3(t));
  return (
    <figure className="class-profile">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${yLabel} of each class`}
        style={{ width: '100%', maxWidth: W }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={py(t)} y2={py(t)} stroke="var(--border)" strokeWidth={1} />
            <text x={L - 5} y={py(t) + 3.5} fontSize={10} textAnchor="end" fill="var(--text-2)">
              {t}
            </text>
          </g>
        ))}
        {xs.map((x, i) => (
          <text
            key={i}
            x={px(x)}
            y={H - B + 14}
            fontSize={10}
            textAnchor="middle"
            fill="var(--text-2)"
          >
            {xLabels[i]}
          </text>
        ))}
        <text
          x={12}
          y={(H - B) / 2}
          fontSize={10}
          fill="var(--text-2)"
          transform={`rotate(-90 12 ${(H - B) / 2})`}
          textAnchor="middle"
        >
          {yLabel}
        </text>
        {lines.map((ys, k) => (
          <g key={k}>
            <polyline
              points={ys.map((y, i) => `${px(xs[i])},${py(y)}`).join(' ')}
              fill="none"
              stroke={seriesColor(k)}
              strokeWidth={2}
            />
            {ys.map((y, i) => (
              <circle
                key={i}
                cx={px(xs[i])}
                cy={py(y)}
                r={4}
                fill={seriesColor(k)}
                stroke="var(--surface)"
                strokeWidth={2}
              >
                <title>{`Class ${k + 1}, ${xLabels[i]}: ${r3(y)}`}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      <figcaption className="class-profile-legend">
        {lines.map((_, k) => (
          <span key={k}>
            <i style={{ background: seriesColor(k) }} />
            Class {k + 1} ({Math.round((shares[k] ?? 0) * 100)}%)
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

/** Latent class and factor mixture populations: items by classes. */
export function ItemPopulation({
  o,
  set,
}: {
  o: ClassEnumDesign;
  set: (o: ClassEnumDesign) => void;
}) {
  const K = o.shares.length;
  const binary = o.model === 'factor' || o.scale === 'binary';
  const setItem = (j: number, k: number, v: number) =>
    set({
      ...o,
      items: o.items.map((row, a) => (a === j ? row.map((x, b) => (b === k ? v : x)) : row)),
    });
  const sum = o.shares.reduce((a, b) => a + b, 0);
  return (
    <div className="field">
      <label>
        The population:{' '}
        {binary
          ? o.model === 'factor'
            ? 'each item’s probability of a 1 in each class, at a factor score of 0'
            : 'each item’s probability of a 1 in each class'
          : 'each item’s mean in each class'}
      </label>
      <div className="class-grid-wrap">
        <table className="mix-table class-grid">
          <thead>
            <tr>
              <th>class</th>
              {o.shares.map((_, k) => (
                <th key={k}>
                  <span className="class-swatch" style={{ background: seriesColor(k) }} />
                  {k + 1}
                  {K > 1 && (
                    <button
                      className="btn sm ghost"
                      aria-label={`Remove class ${k + 1}`}
                      onClick={() => set(removeClass(o, k))}
                    >
                      ×
                    </button>
                  )}
                </th>
              ))}
              {o.model === 'factor' && <th>Loading</th>}
              {o.model === 'lca' && !binary && <th>Variance</th>}
              <th />
            </tr>
            <tr>
              <td className="muted">share</td>
              {o.shares.map((s, k) => (
                <td key={k}>
                  <Num
                    value={s}
                    label={`Share of class ${k + 1}`}
                    onChange={(v) =>
                      set({ ...o, shares: o.shares.map((x, b) => (b === k ? v : x)) })
                    }
                  />
                </td>
              ))}
            </tr>
          </thead>
          <tbody>
            {o.items.map((row, j) => (
              <tr key={j}>
                <td>item {j + 1}</td>
                {row.map((v, k) => (
                  <td key={k}>
                    <Num
                      value={v}
                      label={`Item ${j + 1}, class ${k + 1}`}
                      onChange={(x) => setItem(j, k, x)}
                    />
                  </td>
                ))}
                {o.model === 'factor' && (
                  <td>
                    <Num
                      value={o.loadings[j] ?? 1}
                      label={`Loading of item ${j + 1}`}
                      onChange={(x) =>
                        set({
                          ...o,
                          loadings: o.items.map((_, a) => (a === j ? x : (o.loadings[a] ?? 1))),
                        })
                      }
                    />
                  </td>
                )}
                {o.model === 'lca' && !binary && (
                  <td>
                    <Num
                      value={o.variances[j] ?? 1}
                      label={`Variance of item ${j + 1}`}
                      onChange={(x) =>
                        set({
                          ...o,
                          variances: o.items.map((_, a) => (a === j ? x : (o.variances[a] ?? 1))),
                        })
                      }
                    />
                  </td>
                )}
                <td>
                  {o.items.length > 2 && (
                    <button
                      className="btn sm ghost"
                      aria-label={`Remove item ${j + 1}`}
                      onClick={() =>
                        set({
                          ...o,
                          items: o.items.filter((_, a) => a !== j),
                          loadings: o.loadings.filter((_, a) => a !== j),
                          variances: o.variances.filter((_, a) => a !== j),
                        })
                      }
                    >
                      ×
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mix-row">
        <button
          className="btn sm"
          onClick={() =>
            set({
              ...o,
              items: [...o.items, [...(o.items[o.items.length - 1] ?? o.shares.map(() => 0.5))]],
              loadings: [...o.loadings, o.loadings[o.loadings.length - 1] ?? 1],
              variances: [...o.variances, o.variances[o.variances.length - 1] ?? 1],
            })
          }
        >
          + Item
        </button>
        {K < 8 && (
          <button className="btn sm" onClick={() => set(addClass(o))}>
            + Class
          </button>
        )}
        {Math.abs(sum - 1) > 1e-6 && (
          <button className="btn sm" onClick={() => set({ ...o, shares: normalised(o.shares) })}>
            Rescale the shares to add up to 1 (now {r3(sum)})
          </button>
        )}
      </div>
      <ProfileChart
        xs={o.items.map((_, j) => j + 1)}
        xLabels={o.items.map((_, j) => String(j + 1))}
        lines={o.shares.map((_, k) => o.items.map((row) => row[k]))}
        yLabel={binary ? 'P(item = 1)' : 'mean'}
        yRange={binary ? [0, 1] : undefined}
        shares={o.shares}
      />
    </div>
  );
}

/** Growth mixture populations: each class's share and growth parameters, and its mean trajectory. */
export function GrowthPopulation({
  o,
  set,
}: {
  o: ClassEnumDesign;
  set: (o: ClassEnumDesign) => void;
}) {
  const K = o.shares.length;
  const T = o.times.length;
  const setClass = (k: number, g: GrowthClass) =>
    set({ ...o, growth: o.growth.map((x, b) => (b === k ? g : x)) });
  const sum = o.shares.reduce((a, b) => a + b, 0);
  const rows: {
    label: string;
    get: (g: GrowthClass) => number;
    put: (g: GrowthClass, v: number) => GrowthClass;
  }[] = [
    {
      label: 'mean of i (intercept)',
      get: (g) => g.alpha[0],
      put: (g, v) => ({ ...g, alpha: [v, g.alpha[1]] }),
    },
    {
      label: 'mean of s (slope)',
      get: (g) => g.alpha[1],
      put: (g, v) => ({ ...g, alpha: [g.alpha[0], v] }),
    },
    {
      label: 'Var(i)',
      get: (g) => g.psi[0],
      put: (g, v) => ({ ...g, psi: [v, g.psi[1], g.psi[2]] }),
    },
    {
      label: 'Cov(i, s)',
      get: (g) => g.psi[1],
      put: (g, v) => ({ ...g, psi: [g.psi[0], v, g.psi[2]] }),
    },
    {
      label: 'Var(s)',
      get: (g) => g.psi[2],
      put: (g, v) => ({ ...g, psi: [g.psi[0], g.psi[1], v] }),
    },
    ...o.times.map((t, i) => ({
      label: `residual var., t = ${t}`,
      get: (g: GrowthClass) => g.theta[i] ?? 1,
      put: (g: GrowthClass, v: number) => ({
        ...g,
        theta: o.times.map((_, a) => (a === i ? v : (g.theta[a] ?? 1))),
      }),
    })),
  ];
  return (
    <div className="field">
      <label>The population: each class’s share and growth parameters</label>
      <div className="class-grid-wrap">
        <table className="mix-table class-grid">
          <thead>
            <tr>
              <th>class</th>
              {o.growth.map((_, k) => (
                <th key={k}>
                  <span className="class-swatch" style={{ background: seriesColor(k) }} />
                  {k + 1}
                  {K > 1 && (
                    <button
                      className="btn sm ghost"
                      aria-label={`Remove class ${k + 1}`}
                      onClick={() => set(removeClass(o, k))}
                    >
                      ×
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="muted">share</td>
              {o.shares.map((s, k) => (
                <td key={k}>
                  <Num
                    value={s}
                    label={`Share of class ${k + 1}`}
                    onChange={(v) =>
                      set({ ...o, shares: o.shares.map((x, b) => (b === k ? v : x)) })
                    }
                  />
                </td>
              ))}
            </tr>
            {rows.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                {o.growth.map((g, k) => (
                  <td key={k}>
                    <Num
                      value={r.get(g)}
                      label={`${r.label}, class ${k + 1}`}
                      onChange={(v) => setClass(k, r.put(g, v))}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mix-row">
        {K < 8 && (
          <button className="btn sm" onClick={() => set(addClass(o))}>
            + Class
          </button>
        )}
        {Math.abs(sum - 1) > 1e-6 && (
          <button className="btn sm" onClick={() => set({ ...o, shares: normalised(o.shares) })}>
            Rescale the shares to add up to 1 (now {r3(sum)})
          </button>
        )}
      </div>
      {T >= 2 && (
        <ProfileChart
          xs={o.times}
          xLabels={o.times.map(String)}
          lines={o.growth.map((g) => o.times.map((t) => g.alpha[0] + g.alpha[1] * t))}
          yLabel="mean trajectory"
          shares={o.shares}
        />
      )}
    </div>
  );
}
