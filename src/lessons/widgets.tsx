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
  /** Index of the right option. */
  correct: number;
  explanation: ReactNode;
}) {
  const name = useId();
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div className="lesson-exercise">
      <div className="lesson-exercise-q">
        <span className="lesson-exercise-n">Question {n}</span> {question}
      </div>
      <div className="lesson-options" role="radiogroup">
        {options.map((o, i) => (
          <label
            key={i}
            className={picked === null ? '' : i === correct ? 'right' : i === picked ? 'wrong' : ''}
          >
            <input type="radio" name={name} checked={picked === i} onChange={() => setPicked(i)} />
            <span>{o}</span>
          </label>
        ))}
      </div>
      {picked !== null && (
        <div className={`lesson-verdict ${picked === correct ? 'right' : 'wrong'}`}>
          {picked === correct ? 'Right. ' : 'Not quite. '}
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
  const peak = towering(counts);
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
            className={i < highlight ? 'bar hot' : 'bar'}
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
