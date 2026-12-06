// The lessons, in two tracks: learn SEM from scratch (from variance to maximum likelihood, leading up to the
// results' Mathematics tab) and statistical inference after Lakens's Improving Your Statistical Inferences (p-values,
// error control, ...). Each lesson has widgets to play with and exercises to check. Opened from the home screen; a
// full-screen panel over the app, closed with Escape or the close button.

import { useEffect, useRef, type ComponentType } from 'react';
import { Lesson1 } from './lesson1';
import { Lesson2 } from './lesson2';
import { Inference1 } from './inference1';
import { Inference2 } from './inference2';
import { Inference3 } from './inference3';
import { Inference4 } from './inference4';
import { InferenceQuestions } from './inferenceQuestions';
import { Inference5 } from './inference5';
import { Inference6 } from './inference6';
import { Inference7 } from './inference7';
import { Inference8 } from './inference8';
import { Inference9 } from './inference9';
import { Inference10 } from './inference10';
import { Inference11 } from './inference11';
import { Inference12 } from './inference12';
import { Inference13 } from './inference13';
import { Inference14 } from './inference14';
import { Inference15 } from './inference15';
import { Inference16 } from './inference16';
import { Inference17 } from './inference17';
import { closeLessons, openLessons, useLessons } from './store';
import './lessons.css';

interface LessonDef {
  id: string;
  /** The track it belongs to (TRACKS). */
  track: string;
  title: string;
  summary: string;
  /** null: announced, not written yet */
  Body: ComponentType | null;
}

export const LESSONS: LessonDef[] = [
  {
    id: 'variance',
    track: 'sem',
    title: 'Variance and covariance',
    summary: 'The two numbers everything is built from, by hand',
    Body: Lesson1,
  },
  {
    id: 'implied',
    track: 'sem',
    title: 'What a model implies',
    summary: 'Five rules, regression, and Σ(θ) in miniature',
    Body: Lesson2,
  },
  {
    id: 'factor',
    track: 'sem',
    title: 'A factor',
    summary: 'What one factor implies for its indicators; fit it by hand',
    Body: null,
  },
  {
    id: 'identification',
    track: 'sem',
    title: 'Identification',
    summary: 'Why a factor needs a marker; counting what can be known',
    Body: null,
  },
  {
    id: 'estimation',
    track: 'sem',
    title: 'Estimation and χ²',
    summary: 'How far Σ(θ) is from S, the minimum, and the test',
    Body: null,
  },
  {
    id: 'pvalues',
    track: 'inference',
    title: 'p-values',
    summary: 'What a p-value is, which ones to expect, five misconceptions',
    Body: Inference1,
  },
  {
    id: 'errors',
    track: 'inference',
    title: 'Error control',
    summary: 'What 200 studies give, many tests, optional stopping',
    Body: Inference2,
  },
  {
    id: 'likelihoods',
    track: 'inference',
    title: 'Likelihoods',
    summary: 'How much more likely the data are under one hypothesis than another',
    Body: Inference3,
  },
  {
    id: 'bayes',
    track: 'inference',
    title: 'Bayesian statistics',
    summary: 'Priors, Bayes factors and updating beliefs',
    Body: Inference4,
  },
  {
    id: 'questions',
    track: 'inference',
    title: 'Asking statistical questions',
    summary: 'Description, prediction, explanation; risky predictions, one-sided tests, crud',
    Body: InferenceQuestions,
  },
  {
    id: 'effectsizes',
    track: 'inference',
    title: 'Effect sizes',
    summary: 'Cohen’s d, r and η², and what they mean',
    Body: Inference5,
  },
  {
    id: 'cis',
    track: 'inference',
    title: 'Confidence intervals',
    summary: 'What 95% means, and the dance of the intervals',
    Body: Inference6,
  },
  {
    id: 'samplesize',
    track: 'inference',
    title: 'Sample size justification',
    summary: 'Power analysis and the other five ways to justify N',
    Body: Inference7,
  },
  {
    id: 'equivalence',
    track: 'inference',
    title: 'Equivalence tests',
    summary: 'Showing that an effect is too small to matter (TOST)',
    Body: Inference8,
  },
  {
    id: 'sequential',
    track: 'inference',
    title: 'Sequential analysis',
    summary: 'Planned looks at the data with alpha spending',
    Body: Inference9,
  },
  {
    id: 'meta',
    track: 'inference',
    title: 'Meta-analysis',
    summary: 'Pooling studies: forest plots, random effects, heterogeneity',
    Body: Inference10,
  },
  {
    id: 'bias',
    track: 'inference',
    title: 'Bias detection',
    summary: 'GRIM, funnel plots, trim-and-fill, PET-PEESE, p-curve and z-curve',
    Body: Inference11,
  },
  {
    id: 'prereg',
    track: 'inference',
    title: 'Preregistration',
    summary: 'Severity, JARS, deviations, and a worked preregistration',
    Body: Inference12,
  },
  {
    id: 'reproducibility',
    track: 'inference',
    title: 'Computational reproducibility',
    summary: 'Same data, same code, same results: a report computed from raw data',
    Body: Inference13,
  },
  {
    id: 'integrity',
    track: 'inference',
    title: 'Research integrity',
    summary: 'Codes of conduct, questionable practices, fabrication, consent and ethics',
    Body: Inference14,
  },
  {
    id: 'confirmation',
    track: 'inference',
    title: 'Confirmation bias',
    summary: 'Wason’s task, pathological science, and organised scepticism',
    Body: Inference15,
  },
  {
    id: 'replication',
    track: 'inference',
    title: 'Replication studies',
    summary: 'Original versus replication, small telescopes, and one study or two',
    Body: Inference16,
  },
  {
    id: 'fair',
    track: 'inference',
    title: 'FAIR data and code',
    summary: 'Repositories after the OSF, the GDPR, and machine-readable files',
    Body: Inference17,
  },
];

/** The tracks, in the order the navigation lists them; lessons are numbered within their track. */
export const TRACKS = [
  { id: 'sem', title: 'Learn SEM from scratch' },
  { id: 'inference', title: 'Statistical inference (after Lakens)' },
];

const inTrack = (track: string) => LESSONS.filter((l) => l.track === track);

/** Open a track: on the lesson last read if it is in that track, else on the track's first lesson. */
export function openTrack(track: string) {
  const current = LESSONS.find((l) => l.id === useLessons.getState().lesson);
  openLessons(current?.track === track ? current.id : inTrack(track)[0].id);
}

export function Lessons() {
  const open = useLessons((s) => s.open);
  const current = useLessons((s) => s.lesson);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLessons();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);
  useEffect(() => {
    body.current?.scrollTo?.({ top: 0 });
  }, [current]);
  if (!open) return null;
  const index = Math.max(
    0,
    LESSONS.findIndex((l) => l.id === current),
  );
  const lesson = LESSONS[index];
  // (previous and next stay within the lesson's track; the number is its place in the track)
  const track = inTrack(lesson.track);
  const at = track.indexOf(lesson);
  const next = track[at + 1];
  const prev = track[at - 1];
  const trackTitle = TRACKS.find((t) => t.id === lesson.track)?.title ?? '';
  const Body = lesson.Body;
  return (
    <div className="lessons" role="dialog" aria-modal="true" aria-label="Lessons">
      <nav className="lessons-nav" aria-label="Lessons">
        <div className="lessons-brand">Lessons</div>
        {TRACKS.map((t) => (
          <section key={t.id} aria-label={t.title}>
            <div className="lessons-track">{t.title}</div>
            <ol>
              {inTrack(t.id).map((l, i) => (
                <li key={l.id}>
                  <button
                    className={l.id === lesson.id ? 'active' : ''}
                    aria-current={l.id === lesson.id ? 'page' : undefined}
                    onClick={() => openLessons(l.id)}
                  >
                    <span className="lessons-n">{i + 1}</span>
                    <span>
                      {l.title}
                      <span className="sub">{l.Body ? l.summary : 'Coming next'}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </nav>
      <article className="lessons-body" ref={body}>
        <header>
          <span className="lessons-kicker">
            {trackTitle} · Lesson {at + 1}
          </span>
          <h2>{lesson.title}</h2>
          <button
            className="btn ghost lessons-close"
            onClick={closeLessons}
            aria-label="Close the lessons"
          >
            Close
          </button>
        </header>
        {Body ? (
          <Body />
        ) : (
          <p className="lessons-soon">
            This lesson is being written: {lesson.summary.toLowerCase()}.
          </p>
        )}
        <footer>
          {prev && (
            <button className="btn ghost" onClick={() => openLessons(prev.id)}>
              ← {prev.title}
            </button>
          )}
          {next && (
            <button className="btn" onClick={() => openLessons(next.id)}>
              Next: {next.title} →
            </button>
          )}
        </footer>
      </article>
    </div>
  );
}
