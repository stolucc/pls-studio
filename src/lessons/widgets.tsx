// The lessons' building blocks: a displayed formula, a labelled slider, an exercise the reader answers and checks
// (with a hint and the worked answer), and a scatter plot of a simulated sample.

import { useId, useState, type ReactNode } from 'react';
import { fmt } from '../format';

export const Formula = ({ children }: { children: ReactNode }) => (
  <div className="lesson-formula">{children}</div>
);

export function Slider({
  label,
  value,
  min,
  max,
  step,
  digits = 2,
  onChange,
}: {
  label: ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  /** Decimals shown beside the slider (0 for a count). */
  digits?: number;
  onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div className="lesson-slider">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output htmlFor={id}>{fmt(value, digits)}</output>
    </div>
  );
}

/**
 * An exercise: the reader types a number and checks it against the answer (within `tol`), can ask for a hint, and
 * can show the worked answer.
 */
export function Exercise({
  n,
  question,
  answer,
  tol = 0.005,
  hint,
  worked,
}: {
  n: number;
  question: ReactNode;
  answer: number;
  tol?: number;
  hint: ReactNode;
  worked: ReactNode;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const [verdict, setVerdict] = useState<'right' | 'wrong' | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [showWorked, setShowWorked] = useState(false);
  const check = () => {
    const v = Number(text.replace(',', '.').replace('−', '-'));
    setVerdict(text.trim() !== '' && Math.abs(v - answer) <= tol ? 'right' : 'wrong');
  };
  return (
    <div className="lesson-exercise">
      <div className="lesson-exercise-q">
        <span className="lesson-exercise-n">Exercise {n}</span> {question}
      </div>
      <div className="lesson-exercise-a">
        <label htmlFor={id}>Your answer</label>
        <input
          id={id}
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setVerdict(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') check();
          }}
        />
        <button className="btn" onClick={check}>
          Check
        </button>
        <button className="btn ghost" onClick={() => setShowHint(true)} disabled={showHint}>
          Hint
        </button>
        <button className="btn ghost" onClick={() => setShowWorked(!showWorked)}>
          {showWorked ? 'Hide the answer' : 'Show the answer'}
        </button>
      </div>
      {verdict === 'right' && <div className="lesson-verdict right">Right.</div>}
      {verdict === 'wrong' && (
        <div className="lesson-verdict wrong">Not yet. Try the hint, or check your arithmetic.</div>
      )}
      {showHint && <div className="lesson-hint">Hint: {hint}</div>}
      {showWorked && <div className="lesson-worked">{worked}</div>}
    </div>
  );
}

/** A scatter plot of x against y, axes through the data's range, for a simulated sample. */
export function Scatter({
  x,
  y,
  xLabel,
  yLabel,
  title,
}: {
  x: number[];
  y: number[];
  xLabel: string;
  yLabel: string;
  title: string;
}) {
  const W = 320;
  const H = 240;
  const pad = { l: 40, r: 10, t: 10, b: 32 };
  const span = (v: number[]) => {
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    const m = (hi - lo) * 0.05 || 1;
    return [lo - m, hi + m];
  };
  const [x0, x1] = span(x);
  const [y0, y1] = span(y);
  const sx = (v: number) => pad.l + ((v - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const sy = (v: number) => H - pad.b - ((v - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  return (
    <figure className="lesson-scatter">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        <line className="axis" x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} />
        <line className="axis" x1={pad.l} x2={pad.l} y1={pad.t} y2={H - pad.b} />
        {x.map((v, i) => (
          <circle key={i} cx={sx(v)} cy={sy(y[i])} r={2.5}>
            <title>
              {xLabel} {fmt(v, 2)}, {yLabel} {fmt(y[i], 2)}
            </title>
          </circle>
        ))}
        <text className="axis-label" x={(pad.l + W - pad.r) / 2} y={H - 6} textAnchor="middle">
          {xLabel}
        </text>
        <text
          className="axis-label"
          x={12}
          y={(pad.t + H - pad.b) / 2}
          textAnchor="middle"
          transform={`rotate(-90 12 ${(pad.t + H - pad.b) / 2})`}
        >
          {yLabel}
        </text>
      </svg>
      <figcaption>{title}</figcaption>
    </figure>
  );
}

/**
 * A multiple-choice question: the reader picks an option and sees whether it is right, with the explanation once
 * answered.
 */
export function MultipleChoice({
  n,
  question,
  options,
  correct,
  explanation,
}: {
  n: number;
  question: ReactNode;
  options: ReactNode[];
  /** Index of the right option, or the indices when more than one is right. */
  correct: number | number[];
  explanation: ReactNode;
}) {
  const name = useId();
  const [picked, setPicked] = useState<number | null>(null);
  const right = (i: number) => (Array.isArray(correct) ? correct.includes(i) : i === correct);
  return (
    <div className="lesson-exercise">
      <div className="lesson-exercise-q">
        <span className="lesson-exercise-n">Question {n}</span> {question}
      </div>
      <div className="lesson-options" role="radiogroup">
        {options.map((o, i) => (
          <label
            key={i}
            className={picked === null ? '' : right(i) ? 'right' : i === picked ? 'wrong' : ''}
          >
            <input type="radio" name={name} checked={picked === i} onChange={() => setPicked(i)} />
            <span>{o}</span>
          </label>
        ))}
      </div>
      {picked !== null && (
        <div className={`lesson-verdict ${right(picked) ? 'right' : 'wrong'}`}>
          {right(picked) ? 'Right. ' : 'Not quite. '}
          {explanation}
        </div>
      )}
    </div>
  );
}

/** A histogram of counts in equal bins of [0, 1], with an optional reference line (what H0 alone would give). */
export function Histogram({
  counts,
  reference,
  highlight = 0,
  title,
  xLabel,
  lo = 0,
  hi = 1,
  hot,
  labelPeak = true,
}: {
  counts: number[];
  /** Height of the reference line, in counts. */
  reference?: number;
  /** Number of bars from the left drawn in the highlight colour (e.g. those below alpha). */
  highlight?: number;
  title: string;
  xLabel: string;
  lo?: number;
  hi?: number;
  /** Bars drawn in the highlight colour, in place of `highlight` (e.g. the significant effect sizes). */
  hot?: boolean[];
  /** Label a towering bar with its share of p-values (off for histograms of other quantities). */
  labelPeak?: boolean;
}) {
  const W = 420;
  const H = 220;
  const pad = { l: 44, r: 22, t: 10, b: 34 };
  // (headroom above the tallest bar for its label)
  const top = Math.max(...counts, reference ?? 0) * 1.15 || 1;
  const bw = (W - pad.l - pad.r) / counts.length;
  const sy = (v: number) => H - pad.b - (v / top) * (H - pad.t - pad.b);
  const ticks = [lo, (lo + hi) / 2, hi];
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const yTicks = percentTicks((100 * Math.max(...counts, reference ?? 0)) / total);
  const peak = labelPeak ? towering(counts) : -1;
  return (
    <figure className="lesson-scatter lesson-hist">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {yTicks.map((pct) => {
          const y = sy((pct / 100) * total);
          return (
            <g key={pct}>
              <line className="grid" x1={pad.l} x2={W - pad.r} y1={y} y2={y} />
              <text className="axis-label" x={pad.l - 4} y={y + 4} textAnchor="end">
                {pct}%
              </text>
            </g>
          );
        })}
        {counts.map((c, i) => (
          <rect
            key={i}
            className={(hot ? hot[i] : i < highlight) ? 'bar hot' : 'bar'}
            x={pad.l + i * bw + 1}
            y={sy(c)}
            width={Math.max(bw - 2, 1)}
            height={H - pad.b - sy(c)}
          >
            <title>
              {fmt(lo + (i * (hi - lo)) / counts.length, 3)}–
              {fmt(lo + ((i + 1) * (hi - lo)) / counts.length, 3)}: {c}
            </title>
          </rect>
        ))}
        {peak >= 0 && (
          <text
            className="bar-label"
            x={peak < counts.length / 2 ? pad.l + peak * bw + 2 : pad.l + (peak + 1) * bw - 2}
            y={sy(counts[peak]) - 4}
            textAnchor={peak < counts.length / 2 ? 'start' : 'end'}
          >
            {fmt((100 * counts[peak]) / total, 1)}% of studies: p{' '}
            {short(lo + (peak * (hi - lo)) / counts.length)}–
            {short(lo + ((peak + 1) * (hi - lo)) / counts.length)}
          </text>
        )}
        {reference !== undefined && (
          <line
            className="reference"
            x1={pad.l}
            x2={W - pad.r}
            y1={sy(reference)}
            y2={sy(reference)}
          />
        )}
        <line className="axis" x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} />
        {ticks.map((t) => (
          <text
            key={t}
            className="axis-label"
            x={pad.l + ((t - lo) / (hi - lo)) * (W - pad.l - pad.r)}
            y={H - pad.b + 14}
            textAnchor="middle"
          >
            {short(t)}
          </text>
        ))}
        <text className="axis-label" x={(pad.l + W - pad.r) / 2} y={H - 4} textAnchor="middle">
          {xLabel}
        </text>
      </svg>
      <figcaption>{title}</figcaption>
    </figure>
  );
}

export interface CurveSeries {
  label: string;
  x: number[];
  y: number[];
  /** Line pattern, so curves differ by more than colour. */
  pattern?: 'solid' | 'dash' | 'dot';
}

export interface CurveMarker {
  x: number;
  y: number;
  label: string;
}

/** Round gridline values for an axis from 0 to `max`: steps of 1, 2 or 5 times a power of ten, at most four lines. */
export function niceTicks(max: number): number[] {
  if (!(max > 0) || !Number.isFinite(max)) return [];
  const mag = 10 ** Math.floor(Math.log10(max));
  const step = [0.1, 0.2, 0.5, 1, 2, 5].map((m) => m * mag).find((s) => max / s <= 4) ?? 10 * mag;
  const out: number[] = [];
  for (let k = 1; k * step <= max * (1 + 1e-9); k++) out.push(Number((k * step).toPrecision(6)));
  return out;
}

/** Round tick values inside [lo, hi]: a step of 1, 2 or 5 times a power of ten, three to six ticks. */
export function rangeTicks(lo: number, hi: number): number[] {
  if (!(hi > lo)) return [lo];
  const span = hi - lo;
  const mag = 10 ** Math.floor(Math.log10(span));
  const step = [0.1, 0.2, 0.5, 1, 2, 5].map((m) => m * mag).find((st) => span / st <= 6)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9 * span; v += step) {
    out.push(Number(v.toPrecision(6)) || 0);
  }
  return out;
}

/**
 * Line curves over a common x range (likelihood functions), with labelled points on them (the hypotheses compared)
 * and a legend when there is more than one curve.
 */
export function Curves({
  series,
  markers = [],
  xLabel,
  yLabel,
  title,
  lo,
  hi,
  yCap,
  yMax: yFixed,
  yMin = 0,
}: {
  series: CurveSeries[];
  markers?: CurveMarker[];
  xLabel: string;
  yLabel: string;
  title: string;
  lo: number;
  hi: number;
  /** Top of the y-axis, clipping taller curves (a beta density unbounded at an edge); default the tallest value. */
  yCap?: number;
  /** A fixed top for the y-axis whatever the curves reach (1 for power and probabilities). */
  yMax?: number;
  /** Bottom of the y-axis: below 0 for curves that go negative (z boundaries), above 0 to zoom in; default 0. */
  yMin?: number;
}) {
  const W = 420;
  const H = 230;
  const pad = { l: 52, r: 22, t: 22, b: 34 };
  let yMax = 0;
  for (const c of series) for (const v of c.y) if (Number.isFinite(v)) yMax = Math.max(yMax, v);
  if (yCap !== undefined) yMax = Math.min(yMax, yCap);
  if (yFixed !== undefined) yMax = yFixed;
  const top = yMax + 0.1 * (yMax - yMin) || 1;
  const sx = (v: number) => pad.l + ((v - lo) / (hi - lo)) * (W - pad.l - pad.r);
  const sy = (v: number) =>
    H - pad.b - ((Math.min(Math.max(v, yMin), top) - yMin) / (top - yMin)) * (H - pad.t - pad.b);
  const yTicks = yMin !== 0 ? rangeTicks(yMin, yMax) : niceTicks(yMax);
  const path = (c: CurveSeries) =>
    c.x
      .map((v, i) => `${i === 0 ? 'M' : 'L'}${sx(v).toFixed(1)},${sy(c.y[i]).toFixed(1)}`)
      .join('');
  const sorted = [...markers].sort((a, b) => a.x - b.x);
  return (
    <figure className="lesson-scatter lesson-curves">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {yTicks.map((v) => (
          <g key={v}>
            <line className="grid" x1={pad.l} x2={W - pad.r} y1={sy(v)} y2={sy(v)} />
            <text className="axis-label" x={pad.l - 4} y={sy(v) + 4} textAnchor="end">
              {Number(v.toPrecision(3))}
            </text>
          </g>
        ))}
        <line className="axis" x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} />
        {series.map((c, i) => (
          <path key={c.label} className={`curve s${i} ${c.pattern ?? 'solid'}`} d={path(c)} />
        ))}
        {sorted.map((m, i) => (
          <g key={m.label} className="marker">
            <line className="guide" x1={sx(m.x)} x2={sx(m.x)} y1={sy(m.y)} y2={H - pad.b} />
            <circle cx={sx(m.x)} cy={sy(m.y)} r={4.5} />
            <text
              className="marker-label"
              x={sx(m.x) + (i === 0 && sorted.length > 1 ? -7 : 7)}
              y={Math.max(sy(m.y) - 6, 12)}
              textAnchor={i === 0 && sorted.length > 1 ? 'end' : 'start'}
            >
              {m.label}
            </text>
          </g>
        ))}
        {rangeTicks(lo, hi).map((t) => (
          <text key={t} className="axis-label" x={sx(t)} y={H - pad.b + 14} textAnchor="middle">
            {short(t)}
          </text>
        ))}
        <text className="axis-label" x={(pad.l + W - pad.r) / 2} y={H - 4} textAnchor="middle">
          {xLabel}
        </text>
        <text
          className="axis-label"
          x={12}
          y={(pad.t + H - pad.b) / 2}
          textAnchor="middle"
          transform={`rotate(-90 12 ${(pad.t + H - pad.b) / 2})`}
        >
          {yLabel}
        </text>
      </svg>
      {series.length > 1 && (
        <div className="lesson-legend">
          {series.map((c, i) => (
            <span key={c.label}>
              <svg width="26" height="10" aria-hidden="true">
                <line
                  className={`curve s${i} ${c.pattern ?? 'solid'}`}
                  x1="1"
                  x2="25"
                  y1="5"
                  y2="5"
                />
              </svg>
              {c.label}
            </span>
          ))}
        </div>
      )}
      <figcaption>{title}</figcaption>
    </figure>
  );
}

export interface IntervalRow {
  label?: string;
  est: number;
  lo: number;
  hi: number;
  /** A row that misses the reference value (drawn dashed and hollow), or a summary drawn as a diamond. */
  kind?: 'miss' | 'summary';
  /** The study's weight relative to the heaviest (0–1): the estimate becomes a square of that relative size. */
  weight?: number;
}

/**
 * Estimates with intervals, one row each (a forest plot, or many simulated confidence intervals), with a vertical line
 * at a reference value.
 */
export function Intervals({
  rows,
  reference,
  lo,
  hi,
  xLabel,
  title,
  rowHeight = 18,
  bounds,
  labelWidth = 90,
}: {
  rows: IntervalRow[];
  reference?: number;
  lo: number;
  hi: number;
  xLabel: string;
  title: string;
  rowHeight?: number;
  /** Equivalence bounds (or any other values tested against), drawn as solid vertical lines with a shaded band. */
  bounds?: number[];
  /** Room for the row labels, for labels longer than "Study 12". */
  labelWidth?: number;
}) {
  const labelled = rows.some((r) => r.label);
  const W = 420;
  const pad = { l: labelled ? labelWidth : 16, r: 16, t: 8, b: 34 };
  const H = pad.t + pad.b + rows.length * rowHeight;
  const sx = (v: number) =>
    pad.l + ((Math.min(Math.max(v, lo), hi) - lo) / (hi - lo)) * (W - pad.l - pad.r);
  const cy = (i: number) => pad.t + (i + 0.5) * rowHeight;
  return (
    <figure className="lesson-scatter lesson-intervals">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {bounds && bounds.length === 2 && (
          <rect
            className="band"
            x={sx(Math.min(...bounds))}
            width={sx(Math.max(...bounds)) - sx(Math.min(...bounds))}
            y={pad.t}
            height={H - pad.b - pad.t}
          />
        )}
        {bounds?.map((b) => (
          <line key={b} className="bound" x1={sx(b)} x2={sx(b)} y1={pad.t} y2={H - pad.b} />
        ))}
        {reference !== undefined && (
          <line
            className="reference"
            x1={sx(reference)}
            x2={sx(reference)}
            y1={pad.t}
            y2={H - pad.b}
          />
        )}
        {rows.map((r, i) => (
          <g key={i} className={r.kind ?? 'hit'}>
            <title>
              {r.label ? `${r.label}: ` : ''}
              {fmt(r.est, 2)} [{fmt(r.lo, 2)}, {fmt(r.hi, 2)}]
            </title>
            {r.label && (
              <text className="axis-label" x={pad.l - 6} y={cy(i) + 4} textAnchor="end">
                {r.label}
              </text>
            )}
            {r.kind === 'summary' ? (
              <polygon
                points={`${sx(r.lo)},${cy(i)} ${sx(r.est)},${cy(i) - rowHeight * 0.35} ${sx(r.hi)},${cy(i)} ${sx(r.est)},${cy(i) + rowHeight * 0.35}`}
              />
            ) : (
              <>
                <line x1={sx(r.lo)} x2={sx(r.hi)} y1={cy(i)} y2={cy(i)} />
                {r.weight === undefined ? (
                  <circle cx={sx(r.est)} cy={cy(i)} r={Math.min(4, rowHeight * 0.3)} />
                ) : (
                  <rect
                    className="weight"
                    x={sx(r.est) - squareSide(r.weight, rowHeight) / 2}
                    y={cy(i) - squareSide(r.weight, rowHeight) / 2}
                    width={squareSide(r.weight, rowHeight)}
                    height={squareSide(r.weight, rowHeight)}
                  />
                )}
              </>
            )}
          </g>
        ))}
        <line className="axis" x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} />
        {rangeTicks(lo, hi).map((t) => (
          <text key={t} className="axis-label" x={sx(t)} y={H - pad.b + 14} textAnchor="middle">
            {short(t)}
          </text>
        ))}
        <text className="axis-label" x={(pad.l + W - pad.r) / 2} y={H - 4} textAnchor="middle">
          {xLabel}
        </text>
      </svg>
      <figcaption>{title}</figcaption>
    </figure>
  );
}

/** Side of a forest-plot square: its area grows with the weight, the heaviest study filling most of the row. */
const squareSide = (weight: number, rowHeight: number) =>
  Math.max(3, Math.sqrt(Math.min(Math.max(weight, 0), 1)) * rowHeight * 0.75);

/** A bin edge without trailing zeros: 0, 0.05, 0.25. */
const short = (v: number) => String(Number(v.toFixed(3)));

/** Gridline values in percent for an axis running from 0 to `max` percent: a round step, at most four lines. */
export function percentTicks(max: number): number[] {
  const step = [1, 2, 5, 10, 20, 25, 50].find((s) => max / s <= 4) ?? 100;
  const out: number[] = [];
  for (let v = step; v <= max; v += step) out.push(v);
  return out;
}

/**
 * The bar worth labelling: the tallest, when it is more than twice the height of a flat histogram (so a flat one, as
 * without an effect, has no label). -1 when there is none.
 */
export function towering(counts: number[]): number {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return -1;
  const i = counts.indexOf(Math.max(...counts));
  return counts[i] > (2 * total) / counts.length ? i : -1;
}

/** Where a lesson comes from: the chapter it adapts, with the licence. */
export const Source = ({ children }: { children: ReactNode }) => (
  <p className="lesson-source">{children}</p>
);

export interface FunnelPoint {
  /** Effect size and its standard error. */
  yi: number;
  se: number;
  /** An imputed study (trim-and-fill), drawn hollow. */
  imputed?: boolean;
}

/** A line through the funnel: effect = b0 + b1 · se^power (PET: power 1, PEESE: power 2). */
export interface FunnelLine {
  label: string;
  b0: number;
  b1: number;
  power: 1 | 2;
  pattern: 'solid' | 'dash';
}

/**
 * A contour-enhanced funnel plot: effect sizes against their standard error (0 at the top), the region where a study
 * is not significant (|effect| < 1.96 se) drawn as a light triangle around 0, the pooled estimate as a vertical line,
 * and optional meta-regression lines.
 */
export function Funnel({
  points,
  estimate,
  lines = [],
  title,
}: {
  points: FunnelPoint[];
  estimate?: { value: number; label: string };
  lines?: FunnelLine[];
  title: string;
}) {
  const W = 420;
  const H = 260;
  const pad = { l: 52, r: 22, t: 14, b: 34 };
  const seMax = Math.max(...points.map((p) => p.se)) * 1.05;
  const reach = Math.max(1.96 * seMax, ...points.map((p) => Math.abs(p.yi))) * 1.05;
  const lo = -reach;
  const hi = reach;
  const sx = (v: number) => pad.l + ((v - lo) / (hi - lo)) * (W - pad.l - pad.r);
  const sy = (se: number) => pad.t + (se / seMax) * (H - pad.t - pad.b);
  const z = 1.96;
  const bottom = H - pad.b;
  const steps = 40;
  const linePath = (l: FunnelLine) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const se = (seMax * i) / steps;
      const x = l.b0 + l.b1 * se ** l.power;
      return `${i === 0 ? 'M' : 'L'}${sx(x).toFixed(1)},${sy(se).toFixed(1)}`;
    }).join('');
  const seTicks = niceTicks(seMax).filter((v) => v <= seMax);
  return (
    <figure className="lesson-scatter lesson-curves lesson-funnel">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        <polygon
          className="nonsig"
          points={`${sx(0)},${sy(0)} ${sx(-z * seMax)},${bottom} ${sx(z * seMax)},${bottom}`}
        />
        {seTicks.map((v) => (
          <g key={v}>
            <line className="grid" x1={pad.l} x2={W - pad.r} y1={sy(v)} y2={sy(v)} />
            <text className="axis-label" x={pad.l - 4} y={sy(v) + 4} textAnchor="end">
              {Number(v.toPrecision(3))}
            </text>
          </g>
        ))}
        <line className="axis" x1={pad.l} x2={W - pad.r} y1={bottom} y2={bottom} />
        <line className="zero" x1={sx(0)} x2={sx(0)} y1={pad.t} y2={bottom} />
        {estimate && (
          <line
            className="estimate"
            x1={sx(estimate.value)}
            x2={sx(estimate.value)}
            y1={pad.t}
            y2={bottom}
          />
        )}
        {lines.map((l, i) => (
          <path key={l.label} className={`curve s${i + 1} ${l.pattern}`} d={linePath(l)} />
        ))}
        {points.map((p, i) => (
          <circle
            key={i}
            className={p.imputed ? 'imputed' : undefined}
            cx={sx(p.yi)}
            cy={sy(p.se)}
            r={4}
          >
            <title>
              {p.imputed ? 'Imputed study: ' : ''}effect {fmt(p.yi, 2)}, SE {fmt(p.se, 3)}
            </title>
          </circle>
        ))}
        {rangeTicks(lo, hi).map((t) => (
          <text key={t} className="axis-label" x={sx(t)} y={bottom + 14} textAnchor="middle">
            {short(t)}
          </text>
        ))}
        <text className="axis-label" x={(pad.l + W - pad.r) / 2} y={H - 4} textAnchor="middle">
          Effect size (Hedges’ g)
        </text>
        <text
          className="axis-label"
          x={12}
          y={(pad.t + bottom) / 2}
          textAnchor="middle"
          transform={`rotate(-90 12 ${(pad.t + bottom) / 2})`}
        >
          Standard error
        </text>
      </svg>
      <div className="lesson-legend">
        <span>
          <svg width="14" height="10" aria-hidden="true">
            <rect className="nonsig-key" x="1" y="1" width="12" height="8" />
          </svg>
          Not significant
        </span>
        {estimate && (
          <span>
            <svg width="26" height="10" aria-hidden="true">
              <line className="estimate" x1="1" x2="25" y1="5" y2="5" />
            </svg>
            {estimate.label}
          </span>
        )}
        {lines.map((l, i) => (
          <span key={l.label}>
            <svg width="26" height="10" aria-hidden="true">
              <line className={`curve s${i + 1} ${l.pattern}`} x1="1" x2="25" y1="5" y2="5" />
            </svg>
            {l.label}
          </span>
        ))}
        {points.some((p) => p.imputed) && (
          <span>
            <svg width="12" height="12" aria-hidden="true">
              <circle className="imputed" cx="6" cy="6" r="4" />
            </svg>
            Imputed by trim-and-fill
          </span>
        )}
      </div>
      <figcaption>{title}</figcaption>
    </figure>
  );
}
