// Learn SEM from scratch: short lessons from variance to maximum likelihood, each with a widget to play with and
// exercises to check, leading up to the results' Mathematics tab. Opened from the Help menu; a full-screen panel
// over the app, closed with Escape or the close button.

import { useEffect, useRef, type ComponentType } from 'react';
import { Lesson1 } from './lesson1';
import { Lesson2 } from './lesson2';
import { closeLessons, openLessons, useLessons } from './store';
import './lessons.css';

interface LessonDef {
  id: string;
  title: string;
  summary: string;
  /** null: announced, not written yet */
  Body: ComponentType | null;
}

export const LESSONS: LessonDef[] = [
  {
    id: 'variance',
    title: 'Variance and covariance',
    summary: 'The two numbers everything is built from, by hand',
    Body: Lesson1,
  },
  {
    id: 'implied',
    title: 'What a model implies',
    summary: 'Five rules, regression, and Σ(θ) in miniature',
    Body: Lesson2,
  },
  {
    id: 'factor',
    title: 'A factor',
    summary: 'What one factor implies for its indicators; fit it by hand',
    Body: null,
  },
  {
    id: 'identification',
    title: 'Identification',
    summary: 'Why a factor needs a marker; counting what can be known',
    Body: null,
  },
  {
    id: 'estimation',
    title: 'Estimation and χ²',
    summary: 'How far Σ(θ) is from S, the minimum, and the test',
    Body: null,
  },
];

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
  const next = LESSONS[index + 1];
  const prev = LESSONS[index - 1];
  const Body = lesson.Body;
  return (
    <div className="lessons" role="dialog" aria-modal="true" aria-label="Lessons">
      <nav className="lessons-nav" aria-label="Lessons">
        <div className="lessons-brand">Learn SEM from scratch</div>
        <ol>
          {LESSONS.map((l, i) => (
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
      </nav>
      <article className="lessons-body" ref={body}>
        <header>
          <span className="lessons-kicker">Lesson {index + 1}</span>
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
