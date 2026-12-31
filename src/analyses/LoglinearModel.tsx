// The loglinear card's model: its terms (the generating class of a hierarchical model) built from the chosen
// factors, and the model drawn as its interaction graph (Darroch, Lauritzen & Speed 1980): a point per factor, a line
// between two factors that share a term, a shaded region for a term of three or more; two factors with no line are
// conditionally independent given the others (graphical models), a factor with no line is independent of the rest.

import { useState } from 'react';
import { seriesColor } from '../figure/palette';

const list = (xs: string[]) =>
  xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

/** Every subset of size k. */
function subsets<T>(xs: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (xs.length < k) return [];
  const [h, ...t] = xs;
  return [...subsets(t, k - 1).map((s) => [h, ...s]), ...subsets(t, k)];
}

/** The terms with any term inside another removed (the generating class). */
export function generatingClass(terms: string[][]): string[][] {
  const uniq = terms.filter(
    (t, i) => terms.findIndex((u) => u.length === t.length && u.every((f) => t.includes(f))) === i,
  );
  return uniq.filter(
    (t) => !uniq.some((u) => u !== t && u.length > t.length && t.every((f) => u.includes(f))),
  );
}

export const PRESETS: { id: string; label: string; terms: (factors: string[]) => string[][] }[] = [
  { id: 'independence', label: 'Independence (main effects)', terms: (fs) => fs.map((f) => [f]) },
  { id: 'two-way', label: 'All two-way associations', terms: (fs) => subsets(fs, 2) },
  {
    id: 'three-way',
    label: 'All three-way',
    terms: (fs) => (fs.length >= 3 ? subsets(fs, 3) : [fs]),
  },
  { id: 'saturated', label: 'Saturated', terms: (fs) => [fs] },
];

export function TermsEditor({
  value,
  factors,
  onChange,
}: {
  value: string[][];
  factors: string[];
  onChange: (v: string[][]) => void;
}) {
  const [pick, setPick] = useState<string[]>([]);
  const add = (t: string[]) => onChange(generatingClass([...value, t]));
  return (
    <div className="field">
      <label>Model to fit (its highest-order terms)</label>
      <div className="mix-row">
        {value.length === 0 && <span className="muted">none: screening only</span>}
        {value.map((t, i) => (
          <span className="chip" key={t.join('*')}>
            {t.join(' × ')}
            <button
              className="chip-x"
              aria-label={`Remove ${t.join(' × ')}`}
              onClick={() => onChange(value.filter((_, j) => j !== i))}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      {factors.length > 0 && (
        <>
          <div className="mix-row">
            <span className="muted">add a term:</span>
            {factors.map((f) => (
              <label className="check" key={f}>
                <input
                  type="checkbox"
                  checked={pick.includes(f)}
                  onChange={(e) =>
                    setPick(
                      e.target.checked
                        ? factors.filter((x) => x === f || pick.includes(x))
                        : pick.filter((x) => x !== f),
                    )
                  }
                />
                <span>{f}</span>
              </label>
            ))}
            <button
              className="btn sm"
              disabled={!pick.length}
              onClick={() => {
                add(pick);
                setPick([]);
              }}
            >
              Add {pick.length ? pick.join(' × ') : 'term'}
            </button>
          </div>
          <div className="mix-row">
            {PRESETS.map((p) => (
              <button
                className="btn sm ghost"
                key={p.id}
                onClick={() => onChange(p.terms(factors))}
              >
                {p.label}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="hint">
        The generating class of a hierarchical model: each term with every lower-order term inside
        it (a term inside another is dropped). None: screening only. A factor in no term is left out
        of the model (uniform over its categories). The model’s interaction graph is on the{' '}
        <b>Model</b> tab.
      </div>
    </div>
  );
}

/** What the model says: associated pairs, conditional independences, factors on their own. */
export function describeLoglinear(factors: string[], terms: string[][]): string[] {
  if (!terms.length)
    return [
      'No model chosen: the card screens the k-way effects and the partial associations only.',
    ];
  const g = generatingClass(terms);
  const linked = (a: string, b: string) => g.some((t) => t.includes(a) && t.includes(b));
  const out = [
    `Generating class: [${g.map((t) => t.join('')).join('] [')}] (${g.map((t) => t.join(' × ')).join(', ')}).`,
  ];
  const missing = factors.filter((f) => !g.some((t) => t.includes(f)));
  if (missing.length)
    out.push(
      `${list(missing)} ${missing.length > 1 ? 'are' : 'is'} in no term: uniform over ${missing.length > 1 ? 'their' : 'its'} categories.`,
    );
  const high = g.filter((t) => t.length >= 3);
  for (const t of high)
    out.push(
      `${t.join(' × ')}: the association of any two of ${list(t)} differs with the level of the other${t.length > 3 ? 's' : ''}.`,
    );
  const alone = factors.filter(
    (f) => !missing.includes(f) && !factors.some((h) => h !== f && linked(f, h)),
  );
  if (alone.length) out.push(`Independent of the other factors: ${list(alone)}.`);
  const pairs = subsets(
    factors.filter((f) => !missing.includes(f) && !alone.includes(f)),
    2,
  ).filter(([a, b]) => !linked(a, b));
  for (const [a, b] of pairs) {
    // (a factor's neighbours separate it from the factors it has no line to: the model's terms factor the table
    //  over the graph's cliques, so the graph's separations are conditional independences; the smaller set given)
    const nb = (x: string) => factors.filter((f) => f !== x && linked(x, f));
    const given = nb(a).length <= nb(b).length ? nb(a) : nb(b);
    out.push(`${a} and ${b} are independent given ${list(given)} (no line between them).`);
  }
  return out;
}

/** The interaction graph: factors on a circle, a line for each pair in a term, a shaded region for each term of 3+. */
export function InteractionGraph({ factors, terms }: { factors: string[]; terms: string[][] }) {
  const g = generatingClass(terms);
  const n = factors.length;
  const W = 320;
  const R = n <= 2 ? 70 : 100;
  const cx = W / 2;
  const cy = W / 2;
  const at = new Map(
    factors.map((f, i) => {
      const a = n === 2 ? Math.PI * i : -Math.PI / 2 + (2 * Math.PI * i) / n;
      return [f, [cx + R * Math.cos(a), cy + R * Math.sin(a)] as const];
    }),
  );
  const pairs = new Map<string, [string, string]>();
  for (const t of g) for (const [a, b] of subsets(t, 2)) pairs.set([a, b].sort().join('|'), [a, b]);
  return (
    <svg
      viewBox={`0 0 ${W} ${W}`}
      role="img"
      aria-label="Interaction graph of the loglinear model"
      style={{ width: '100%', maxWidth: W }}
    >
      {g
        .filter((t) => t.length >= 3)
        .map((t, k) => {
          // (the term's factors in their order around the circle, so the region is a convex polygon)
          const pts = factors.filter((f) => t.includes(f)).map((f) => at.get(f)!);
          return (
            <polygon
              key={t.join('*')}
              points={pts.map(([x, y]) => `${x},${y}`).join(' ')}
              fill={seriesColor(k)}
              fillOpacity={0.14}
              stroke={seriesColor(k)}
              strokeOpacity={0.5}
              strokeWidth={1}
            >
              <title>{t.join(' × ')}</title>
            </polygon>
          );
        })}
      {[...pairs.values()].map(([a, b]) => {
        const [x1, y1] = at.get(a)!;
        const [x2, y2] = at.get(b)!;
        return (
          <line
            key={`${a}|${b}`}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--text-2)"
            strokeWidth={2}
          />
        );
      })}
      {factors.map((f) => {
        const [x, y] = at.get(f)!;
        const inModel = g.some((t) => t.includes(f));
        return (
          <g key={f}>
            <circle
              cx={x}
              cy={y}
              r={22}
              fill="var(--surface)"
              stroke={inModel ? 'var(--text)' : 'var(--border)'}
              strokeWidth={1.5}
              strokeDasharray={inModel ? undefined : '3 3'}
            />
            <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fill="var(--text)">
              {f.length > 7 ? `${f.slice(0, 6)}…` : f}
              <title>{f}</title>
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function LoglinearModelView({ factors, terms }: { factors: string[]; terms: string[][] }) {
  if (factors.length < 2) return <div className="hint">Choose two to eight factors.</div>;
  return (
    <div className="mix-picture">
      <div className="mix-section-title">The model</div>
      <InteractionGraph factors={factors} terms={terms} />
      <div className="hint">
        The interaction graph: a circle per factor; a line joins two factors that appear together in
        a term (they are associated); a shaded region is a term of three or more factors (their
        association differs across the levels of each other). Two factors with no line between them
        are conditionally independent given the factors that separate them; a dashed circle is a
        factor in no term.
      </div>
      <ul className="mix-explain">
        {describeLoglinear(factors, terms).map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    </div>
  );
}
