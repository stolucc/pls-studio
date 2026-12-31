import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  catalog,
  chooserStart,
  GOALS,
  suggestionsFor,
  TAGS,
  type CatalogEntry,
  type DataTag,
  type Pick,
  type Step,
} from '../../analyses/catalog';
import { ANALYSIS_TYPES } from '../../analyses/registry';
import { matchesSearch } from '../../analyses/search';
import type { AnalysisCtx } from '../../analyses/types';
import { IconX } from '../icons';
import { useEscape } from '../useEscape';
import { useModal } from '../useModal';

const TEXTS = [
  { kind: 'heading' as const, title: 'Heading', sub: 'a section title for the cards below it' },
  { kind: 'note' as const, title: 'Note', sub: 'your own text between results' },
];

const TAG_LABEL = Object.fromEntries(TAGS.map((t) => [t.id, t.label])) as Record<DataTag, string>;

/** One analysis to add: its name, its one-line description, and what it needs. */
function EntryButton({
  e,
  why,
  onAdd,
}: {
  e: CatalogEntry;
  why?: string;
  onAdd: (e: CatalogEntry) => void;
}) {
  return (
    <button className="add-item" onClick={() => onAdd(e)}>
      <span className="add-item-title">{e.title}</span>
      <span className="add-item-sub">{why ?? e.sub}</span>
      <span className="add-item-tags">
        <span className="chip">{e.t.group}</span>
        {e.tags.map((t) => (
          <span key={t} className={t === 'canvas' ? 'chip accent' : 'chip'}>
            {TAG_LABEL[t]}
          </span>
        ))}
      </span>
    </button>
  );
}

/** "Help me choose": one question at a time, the answers so far above it, and at the end two or three analyses. */
function Chooser({
  start,
  byKey,
  onAdd,
  onBrowse,
}: {
  start: Step;
  byKey: Map<string, CatalogEntry>;
  onAdd: (e: CatalogEntry) => void;
  onBrowse: () => void;
}) {
  // (the steps taken: each with the answer chosen there)
  const [trail, setTrail] = useState<{ step: Step; answer: number }[]>([]);
  const here = trail.length ? trail[trail.length - 1] : null;
  const chosen = here ? here.step.options[here.answer] : null;
  const step: Step | null = here ? (chosen!.next ?? null) : start;
  const picks: Pick[] | null = chosen && !chosen.next ? (chosen.picks ?? []) : null;
  const answer = (i: number) => setTrail([...trail, { step: step!, answer: i }]);
  return (
    <div className="add-chooser">
      <ol className="add-trail" aria-label="Your answers">
        {trail.map((t, i) => (
          <li key={i}>
            <button className="btn ghost small" onClick={() => setTrail(trail.slice(0, i))}>
              {t.step.options[t.answer].label}
            </button>
          </li>
        ))}
      </ol>
      {step && (
        <>
          <h4 className="add-question">{step.question}</h4>
          {step.help && <p className="hint">{step.help}</p>}
          <div className="add-answers">
            {step.options.map((o, i) => (
              <button key={o.label} className="add-answer" onClick={() => answer(i)}>
                <span className="add-item-title">{o.label}</span>
                {o.help && <span className="add-item-sub">{o.help}</span>}
              </button>
            ))}
          </div>
        </>
      )}
      {picks && (
        <>
          <h4 className="add-question">
            {picks.length === 1 ? 'This analysis fits' : 'These analyses fit'}
          </h4>
          {chosen?.help && <p className="hint">{chosen.help}</p>}
          <div className="add-items">
            {picks.map((p) => {
              const e = byKey.get(p.key);
              return e ? <EntryButton key={p.key} e={e} why={p.why} onAdd={onAdd} /> : null;
            })}
          </div>
        </>
      )}
      <div className="add-chooser-foot">
        {trail.length > 0 && (
          <button className="btn ghost" onClick={() => setTrail(trail.slice(0, -1))}>
            ‹ Back
          </button>
        )}
        <button className="btn ghost" onClick={onBrowse}>
          Browse all analyses
        </button>
      </div>
    </div>
  );
}

/**
 * Add an analysis: the analyses grouped by what they find out, a search that knows other names for them, filters
 * by the data they need, suggestions for the open data and model, and a question flow for those who do not know
 * which analysis they need.
 */
export function AddAnalysisDialog({
  ctx,
  cards,
  onAdd,
  onText,
  onClose,
}: {
  ctx: AnalysisCtx;
  /** How many cards the log has (the first look is suggested only for an empty one). */
  cards: number;
  onAdd: (e: CatalogEntry) => void;
  onText: (kind: 'heading' | 'note') => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [tags, setTags] = useState<DataTag[]>([]);
  const [choosing, setChoosing] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const modalRef = useModal();
  useEscape(() => {
    if (query) setQuery('');
    else onClose();
  });
  const entries = useMemo(() => catalog(ANALYSIS_TYPES), []);
  const byKey = useMemo(() => new Map(entries.map((e) => [e.key, e])), [entries]);
  const start = useMemo(() => chooserStart(entries), [entries]);
  const suggestions = useMemo(() => suggestionsFor(ctx, cards), [ctx, cards]);
  const goalTitle = (id: string) => GOALS.find((g) => g.id === id)!.title;
  const shown = entries.filter(
    (e) =>
      tags.every((t) => e.tags.includes(t)) &&
      matchesSearch(query, e.title, e.sub, e.keywords, e.t.group, goalTitle(e.goal)),
  );
  const filtering = query.trim() !== '' || tags.length > 0;
  const goals = GOALS.filter((g) => shown.some((e) => e.goal === g.id));
  const texts = TEXTS.filter((x) => tags.length === 0 && matchesSearch(query, x.title, x.sub));
  const items = () => [
    ...(listRef.current?.querySelectorAll<HTMLButtonElement>('.add-item') ?? []),
  ];
  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      items()[0]?.click();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items()[0]?.focus();
    }
  };
  const onListKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = items();
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
  };
  const toggle = (t: DataTag) =>
    setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t]);
  const jump = (id: string) =>
    listRef.current
      ?.querySelector(`[data-goal="${id}"]`)
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  const suggested = suggestions.filter((s) => byKey.has(s.key));
  return (
    <div className="modal-backdrop" ref={modalRef} onMouseDown={onClose}>
      <div
        className="modal add-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="add-head">
          <h3 id="add-title">Add an analysis</h3>
          {!choosing && (
            <input
              className="input add-search"
              type="search"
              placeholder="Search: a name, a test, a term (e.g. Cronbach, heritability)…"
              aria-label="Search analyses"
              value={query}
              autoFocus
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKey}
            />
          )}
          <button
            className={choosing ? 'btn' : 'btn primary'}
            aria-pressed={choosing}
            onClick={() => setChoosing(!choosing)}
          >
            {choosing ? 'Browse all' : 'Help me choose…'}
          </button>
          <button className="btn icon ghost" onClick={onClose} aria-label="Close">
            <IconX />
          </button>
        </div>
        {choosing ? (
          <Chooser start={start} byKey={byKey} onAdd={onAdd} onBrowse={() => setChoosing(false)} />
        ) : (
          <>
            <div className="add-chips" role="group" aria-label="Show only analyses for">
              {TAGS.map((t) => (
                <button
                  key={t.id}
                  className={tags.includes(t.id) ? 'add-chip on' : 'add-chip'}
                  aria-pressed={tags.includes(t.id)}
                  title={t.help}
                  onClick={() => toggle(t.id)}
                >
                  {t.label}
                </button>
              ))}
              {tags.length > 0 && (
                <button className="btn ghost small" onClick={() => setTags([])}>
                  Clear filters
                </button>
              )}
            </div>
            <div className="add-body">
              <nav className="add-goals" aria-label="Goals">
                {!filtering && suggested.length > 0 && (
                  <button className="add-goal" onClick={() => jump('suggested')}>
                    Suggested for your data
                  </button>
                )}
                {goals.map((g) => (
                  <button key={g.id} className="add-goal" onClick={() => jump(g.id)}>
                    {g.title}
                    <span className="add-count">{shown.filter((e) => e.goal === g.id).length}</span>
                  </button>
                ))}
              </nav>
              <div className="add-list" ref={listRef} onKeyDown={onListKey}>
                {!filtering && suggested.length > 0 && (
                  <section data-goal="suggested" className="add-section suggested">
                    <h4>Suggested for your data</h4>
                    <div className="add-items">
                      {suggested.map((s) => (
                        <EntryButton key={s.key} e={byKey.get(s.key)!} why={s.why} onAdd={onAdd} />
                      ))}
                    </div>
                  </section>
                )}
                {goals.map((g) => (
                  <section key={g.id} data-goal={g.id} className="add-section">
                    <h4>{g.title}</h4>
                    <p className="hint">{g.question}</p>
                    <div className="add-items">
                      {shown
                        .filter((e) => e.goal === g.id)
                        .map((e) => (
                          <EntryButton key={e.key} e={e} onAdd={onAdd} />
                        ))}
                    </div>
                  </section>
                ))}
                {goals.length === 0 && (
                  <div className="add-empty">
                    No analysis matches{query.trim() ? ` “${query.trim()}”` : ''}
                    {tags.length ? ' with these filters' : ''}.{' '}
                    <button className="btn ghost small" onClick={() => setChoosing(true)}>
                      Help me choose…
                    </button>
                  </div>
                )}
                {texts.length > 0 && (
                  <section className="add-section">
                    <h4>Text</h4>
                    <div className="add-items">
                      {texts.map((x) => (
                        <button key={x.kind} className="add-item" onClick={() => onText(x.kind)}>
                          <span className="add-item-title">{x.title}</span>
                          <span className="add-item-sub">{x.sub}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
