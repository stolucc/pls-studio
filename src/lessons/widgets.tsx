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
  const top = Math.max(...counts, reference ?? 0) * 1.08 || 1;
  const bw = (W - pad.l - pad.r) / counts.length;
  const sy = (v: number) => H - pad.b - (v / top) * (H - pad.t - pad.b);
  const ticks = [lo, (lo + hi) / 2, hi];
  return (
    <figure className="lesson-scatter lesson-hist">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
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
            {fmt(t, 3)}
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

/** Where a lesson comes from: the chapter it adapts, with the licence. */
export const Source = ({ children }: { children: ReactNode }) => (
  <p className="lesson-source">{children}</p>
);
