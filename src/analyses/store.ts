// The analysis log: the cards on the Analyses tab (analyses, headings, notes),
// in the user's order. Cards and their packed results are saved with the
// project; unpacked results live here for the session.

import { create } from 'zustand';
import { cancelGroup, isCancelled, type CancelGroup } from '../cancellable';
import { resultsKey, useStore } from '../store';
import { packResult, unpackResult } from './codec';
import { analysisType } from './registry';
import { runHash } from './runHash';
import type { AnalysisCard, AnalysisCtx, Card } from './types';

export const MAX_CARDS = 200;
export const MAX_TEXT = 5000;
export const MAX_TITLE = 80;

interface AnalysesState {
  cards: Card[];
  selected: string | null;
  /** Unpacked results by card id (this session). */
  results: Record<string, unknown>;
  running: Record<string, true>;
  /** Why the last run of a card failed (its previous result, if any, stays). */
  errors: Record<string, string>;
  /** Cards whose stored result is being unpacked. */
  unpacking: Record<string, true>;
  /** Progress of running cards that report it. */
  progress: Record<string, { done: number; total: number }>;
}

export const useAnalyses = create<AnalysesState>(() => ({
  cards: [],
  selected: null,
  results: {},
  running: {},
  errors: {},
  unpacking: {},
  progress: {},
}));

const groups = new Map<string, CancelGroup>();
const newCardId = () => `card-${crypto.randomUUID()}`;
const readOnly = () => useStore.getState().cloud?.role === 'viewer';

/** The project as an analysis sees it. */
export function currentCtx(): AnalysisCtx {
  const s = useStore.getState();
  const fresh = s.results && s.results.key === resultsKey(s) ? s.results : null;
  return {
    data: s.data,
    info: s.dataInfo,
    settings: s.settings,
    pls: s.settings.method === 'pls' ? (fresh?.pls ?? null) : null,
    cb: s.settings.method === 'cbsem' ? (fresh?.cb ?? null) : null,
    projectName: s.projectName,
    model: s.model,
    boot: fresh?.boot ?? null,
    process: s.settings.method === 'process' ? (fresh?.process ?? null) : null,
    invariance: fresh?.invariance ?? null,
    miiv: fresh?.miiv ?? null,
    resultsKey: fresh?.key ?? null,
  };
}

function edit(fn: (cards: Card[]) => Card[]) {
  if (readOnly()) return;
  useAnalyses.setState((s) => ({ cards: fn(s.cards) }));
}
const without = <T>(o: Record<string, T>, id: string) => {
  const { [id]: _drop, ...rest } = o;
  return rest;
};

/** Add a frozen card (a model snapshot or a model run) with its result, at the end of the log; selects it. */
export async function addFrozenCard(
  type: string,
  options: unknown,
  result: unknown,
): Promise<string | null> {
  const t = analysisType(type);
  if (!t?.frozen || readOnly() || useAnalyses.getState().cards.length >= MAX_CARDS) return null;
  const packed = await packResult(result);
  if (packed === null)
    useStore
      .getState()
      .toast(
        'info',
        'The snapshot is too large to save with the project; it is kept until you close it.',
      );
  const id = newCardId();
  const card: Card = {
    id,
    kind: 'analysis',
    type,
    options,
    run: {
      at: Date.now(),
      fingerprint: t.fingerprint(options, currentCtx()) ?? '',
      options: JSON.stringify(options),
      ...(packed ? { packed } : {}),
    },
  };
  useAnalyses.setState((s) => ({
    cards: [...s.cards, card],
    results: { ...s.results, [id]: result },
    selected: id,
  }));
  return id;
}

/** Replace a frozen card's result (a model run that gained a bootstrap, or was calculated again). */
export async function updateFrozenCard(id: string, result: unknown): Promise<boolean> {
  const card = useAnalyses
    .getState()
    .cards.find((c): c is AnalysisCard => c.id === id && c.kind === 'analysis');
  const t = card && analysisType(card.type);
  if (!card || !t?.frozen || readOnly()) return false;
  const packed = await packResult(result);
  const now = useAnalyses.getState().cards.find((c) => c.id === id);
  if (!now) return false;
  useAnalyses.setState((s) => ({
    cards: s.cards.map((c) =>
      c.id === id && c.kind === 'analysis'
        ? {
            ...c,
            run: {
              at: Date.now(),
              fingerprint: t.fingerprint(c.options, currentCtx()) ?? '',
              options: JSON.stringify(c.options),
              ...(packed ? { packed } : {}),
            },
          }
        : c,
    ),
    results: { ...s.results, [id]: result },
    errors: without(s.errors, id),
  }));
  return true;
}

/** Add an analysis card (options: all or some of its options) and select it. */
export function addAnalysis(type: string, options?: unknown): string | null {
  const t = analysisType(type);
  if (!t || readOnly() || useAnalyses.getState().cards.length >= MAX_CARDS) return null;
  const id = newCardId();
  // Given options (an example's preset) may be partial: fill in the defaults, and validate.
  const defaults = t.defaults(currentCtx());
  const opts =
    options === undefined
      ? defaults
      : (t.parseOptions({ ...defaults, ...(options as object) }) ?? defaults);
  edit((cs) => [...cs, { id, kind: 'analysis', type, options: opts }]);
  useAnalyses.setState({ selected: id });
  return id;
}

export function addText(kind: 'heading' | 'note', text = ''): string | null {
  if (readOnly() || useAnalyses.getState().cards.length >= MAX_CARDS) return null;
  const id = newCardId();
  edit((cs) => [...cs, { id, kind, text: text.slice(0, MAX_TEXT) }]);
  useAnalyses.setState({ selected: id });
  return id;
}

export function setOptions(id: string, options: unknown) {
  edit((cs) => cs.map((c) => (c.id === id && c.kind === 'analysis' ? { ...c, options } : c)));
}

export function setText(id: string, text: string) {
  edit((cs) =>
    cs.map((c) =>
      c.id === id && c.kind !== 'analysis' ? { ...c, text: text.slice(0, MAX_TEXT) } : c,
    ),
  );
}

/** Rename an analysis card: one line, trimmed; empty restores the analysis name. */
export function setTitle(id: string, title: string) {
  const t = title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE);
  edit((cs) =>
    cs.map((c) => {
      if (c.id !== id || c.kind !== 'analysis') return c;
      const { title: _old, ...rest } = c;
      return t ? { ...rest, title: t } : rest;
    }),
  );
}

export function duplicateCard(id: string): string | null {
  const s = useAnalyses.getState();
  const i = s.cards.findIndex((c) => c.id === id);
  if (i < 0 || readOnly() || s.cards.length >= MAX_CARDS) return null;
  const src = s.cards[i];
  const copy: Card =
    src.kind === 'analysis'
      ? {
          id: newCardId(),
          kind: 'analysis',
          type: src.type,
          options: src.options,
          ...(src.title ? { title: src.title } : {}),
        }
      : { ...src, id: newCardId() };
  edit((cs) => [...cs.slice(0, i + 1), copy, ...cs.slice(i + 1)]);
  useAnalyses.setState({ selected: copy.id });
  return copy.id;
}

export function removeCard(id: string) {
  if (readOnly()) return;
  groups.get(id)?.cancel();
  useAnalyses.setState((s) => ({
    cards: s.cards.filter((c) => c.id !== id),
    selected: s.selected === id ? null : s.selected,
    results: without(s.results, id),
    running: without(s.running, id),
    errors: without(s.errors, id),
  }));
}

/** Move a card before another (null: to the end). */
export function moveCard(id: string, before: string | null) {
  if (id === before) return;
  edit((cs) => {
    const card = cs.find((c) => c.id === id);
    if (!card) return cs;
    const rest = cs.filter((c) => c.id !== id);
    const at = before === null ? rest.length : rest.findIndex((c) => c.id === before);
    return at < 0 ? cs : [...rest.slice(0, at), card, ...rest.slice(at)];
  });
}

/** Move a card next to another: before it, or after it (dropping on its lower half). */
export function moveCardNextTo(id: string, target: string, after: boolean) {
  if (id === target) return;
  const ids = useAnalyses
    .getState()
    .cards.map((c) => c.id)
    .filter((x) => x !== id);
  const at = ids.indexOf(target);
  if (at < 0) return;
  moveCard(id, after ? (ids[at + 1] ?? null) : target);
}

/** Move a card one place up or down (keyboard). */
export function nudgeCard(id: string, delta: -1 | 1) {
  edit((cs) => {
    const i = cs.findIndex((c) => c.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= cs.length) return cs;
    const next = [...cs];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
}

export const selectCard = (id: string | null) => useAnalyses.setState({ selected: id });

/** Resolves when no job runs on the Model tab (at once when none does). */
function jobEnded(): Promise<void> {
  return new Promise<void>((resolve) => {
    if (!useStore.getState().job) {
      resolve();
      return;
    }
    const unsub = useStore.subscribe((s) => {
      if (!s.job) {
        unsub();
        resolve();
      }
    });
  });
}

/**
 * Calculate the model on the Model tab when its results are not current (a card that works on the model is about
 * to run): the estimation job of the Model tab's Calculate, awaited. A job already running (e.g. an estimation
 * started by auto-recalculate) is awaited first, then the results are looked at again. Returns when the job has
 * ended, whether or not it produced results (an error is shown on the Model tab; the card's own check then says
 * what is missing).
 */
export async function ensureModelCalculated(): Promise<void> {
  await jobEnded();
  const st = useStore.getState();
  if (!st.data || (st.results && st.results.key === resultsKey(st))) return;
  const { run } = await import('../runner');
  run('estimate');
  // (the job is set synchronously by run(); when validation refuses, it is not set and there is nothing to await)
  await jobEnded();
}

export async function runCard(id: string) {
  const card = useAnalyses
    .getState()
    .cards.find((c): c is AnalysisCard => c.id === id && c.kind === 'analysis');
  const t = card && analysisType(card.type);
  if (!card || !t || readOnly() || useAnalyses.getState().running[id]) return;
  if (t.fitsModel && (typeof t.fitsModel === 'function' ? t.fitsModel(card.options) : true))
    await ensureModelCalculated();
  const ctx = currentCtx();
  const blocked = t.blocked(card.options, ctx);
  if (blocked) {
    useAnalyses.setState((s) => ({ errors: { ...s.errors, [id]: blocked } }));
    return;
  }
  // The inputs as they are now: if the data change during the run, the card shows stale.
  const fp = t.fingerprint(card.options, ctx) ?? '';
  const options = card.options;
  const group = cancelGroup();
  groups.set(id, group);
  useAnalyses.setState((s) => ({
    running: { ...s.running, [id]: true },
    errors: without(s.errors, id),
  }));
  try {
    const result = await group.guard(
      t.run(options, ctx, (done, total) =>
        useAnalyses.setState((s) => ({ progress: { ...s.progress, [id]: { done, total } } })),
      ),
    );
    const packed = await packResult(result);
    if (packed === null)
      useStore
        .getState()
        .toast(
          'info',
          `${t.title}: the result is too large to save with the project; it is kept until you close it.`,
        );
    useAnalyses.setState((s) => ({
      cards: s.cards.map((c) =>
        c.id === id && c.kind === 'analysis'
          ? {
              ...c,
              run: {
                at: Date.now(),
                fingerprint: fp,
                options: JSON.stringify(options),
                ...(packed ? { packed } : {}),
              },
            }
          : c,
      ),
      results: { ...s.results, [id]: result },
    }));
  } catch (e) {
    if (!isCancelled(e)) {
      const { rMessage } = await import('../rengine/bridge');
      useAnalyses.setState((s) => ({ errors: { ...s.errors, [id]: rMessage(e) } }));
    }
  } finally {
    groups.delete(id);
    useAnalyses.setState((s) => ({
      running: without(s.running, id),
      progress: without(s.progress, id),
    }));
  }
}

export function cancelCard(id: string) {
  const card = useAnalyses.getState().cards.find((c) => c.id === id);
  if (!groups.get(id)?.cancel()) return;
  if (card?.kind === 'analysis') analysisType(card.type)?.cancel?.();
  // (the group's cancel has stopped the card's own R calls: rengine/jobs.ts)
  useStore.getState().toast('info', 'Calculation cancelled.');
}

/** Unpack a card's stored result into memory (once). */
export async function unpackCard(id: string) {
  const s = useAnalyses.getState();
  const card = s.cards.find((c): c is AnalysisCard => c.id === id && c.kind === 'analysis');
  const packed = card?.run?.packed;
  if (!packed || id in s.results || s.unpacking[id]) return;
  useAnalyses.setState((st) => ({ unpacking: { ...st.unpacking, [id]: true } }));
  try {
    const result = await unpackResult(packed);
    // Only if the card still holds that run.
    const now = useAnalyses.getState().cards.find((c) => c.id === id);
    if (now?.kind === 'analysis' && now.run?.packed === packed)
      useAnalyses.setState((st) => ({ results: { ...st.results, [id]: result } }));
  } catch (e) {
    const why = (e instanceof Error ? e.message : String(e)) || 'the stored data are corrupt';
    useAnalyses.setState((st) => ({
      errors: { ...st.errors, [id]: `The stored result could not be read (${why}). Run it again.` },
    }));
  } finally {
    useAnalyses.setState((st) => ({ unpacking: without(st.unpacking, id) }));
  }
}

/** Replace the log (opening a project, or a collaborator's change). Keeps results of runs that are unchanged. */
export function loadCards(cards: Card[]) {
  for (const [id, g] of groups)
    if (!cards.some((c) => c.id === id)) {
      g.cancel();
      groups.delete(id);
    }
  useAnalyses.setState((s) => {
    const keep = (id: string) => {
      const before = s.cards.find((c) => c.id === id);
      const after = cards.find((c) => c.id === id);
      return (
        before?.kind === 'analysis' &&
        after?.kind === 'analysis' &&
        !!before.run &&
        before.run.at === after.run?.at
      );
    };
    const results: Record<string, unknown> = {};
    for (const [id, r] of Object.entries(s.results)) if (keep(id)) results[id] = r;
    return {
      cards: cards.map((c) => {
        // A collaborator's copy of a run arrives without its result; keep ours.
        const before = s.cards.find((b) => b.id === c.id);
        return c.kind === 'analysis' &&
          c.run &&
          !c.run.packed &&
          before?.kind === 'analysis' &&
          before.run?.at === c.run.at &&
          before.run.packed
          ? { ...c, run: { ...c.run, packed: before.run.packed } }
          : c;
      }),
      selected: cards.some((c) => c.id === s.selected) ? s.selected : null,
      results,
      errors: Object.fromEntries(
        Object.entries(s.errors).filter(([id]) => cards.some((c) => c.id === id)),
      ),
      running: Object.fromEntries(
        Object.entries(s.running).filter(([id]) => cards.some((c) => c.id === id)),
      ),
    };
  });
}

/** JSON with every object's keys sorted, so equal values give equal strings whatever order keys were set in. */
function sortedJson(v: unknown): string {
  return JSON.stringify(v, (_, x: unknown) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : x,
  );
}

/**
 * Whether options equal those of a run, ignoring options that only change the display. Both sides pass through
 * parseOptions first: a reopened project holds the parsed options (persist.ts), the run the form's raw object, and
 * the two may differ in key order or in defaults the parser leaves out, with the same meaning.
 */
export function sameOptions(
  t: { display?: string[]; parseOptions: (raw: unknown) => unknown },
  options: unknown,
  ran: string,
): boolean {
  try {
    const canonical = (o: unknown) => {
      const parsed = t.parseOptions(o) ?? o;
      if (!t.display?.length || !parsed || typeof parsed !== 'object') return sortedJson(parsed);
      return sortedJson(
        Object.fromEntries(Object.entries(parsed).filter(([k]) => !t.display!.includes(k))),
      );
    };
    return canonical(options) === canonical(JSON.parse(ran));
  } catch {
    return false;
  }
}

export type CardStatus =
  | { state: 'empty' }
  | { state: 'running' }
  | { state: 'current' }
  /** A model run of a version that is not the model on the Model tab now. */
  | { state: 'earlier' }
  | { state: 'stale'; why: string }
  | { state: 'missing'; why: string };

/** Whether a card's result still matches its options and inputs. */
export function cardStatus(
  card: AnalysisCard,
  ctx: AnalysisCtx,
  running: boolean,
  hasResult: boolean,
): CardStatus {
  if (running) return { state: 'running' };
  if (!card.run) return { state: 'empty' };
  const t = analysisType(card.type);
  if (!t) return { state: 'stale', why: 'This kind of analysis is not available in this version.' };
  if (t.frozen) {
    if (!card.run.packed && !hasResult)
      return {
        state: 'missing',
        why: 'The results are not stored here (shared projects keep results on each computer).',
      };
    const o = card.options as { hash?: string; model?: unknown };
    if (
      t.id === 'run' &&
      typeof o.hash === 'string' &&
      ctx.model &&
      o.hash !== runHash(ctx.model, ctx.settings, ctx.data)
    )
      return { state: 'earlier' };
    return { state: 'current' };
  }
  if (!hasResult && !card.run.packed)
    return {
      state: 'missing',
      why: 'The result is not stored here (shared projects keep results on each computer, and very large results are not saved). Run it again to see it.',
    };
  if (!sameOptions(t, card.options, card.run.options))
    return { state: 'stale', why: 'The options changed since this ran.' };
  const fp = t.fingerprint(card.options, ctx);
  if (fp === null)
    return {
      state: 'stale',
      why: t.blocked(card.options, ctx) ?? 'Its inputs are not available now.',
    };
  if (fp !== card.run.fingerprint)
    return { state: 'stale', why: 'The data it used changed since this ran.' };
  return { state: 'current' };
}
