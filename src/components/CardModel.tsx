// The Model tab for a model defined in an analysis card (e.g. the mixture model card): when the canvas has no model
// of its own, the tab draws the card's model and describes it, with the way back to the card that defines it.

import { analysisType } from '../analyses/registry';
import { selectCard, useAnalyses } from '../analyses/store';
import type { AnalysisCard } from '../analyses/types';
import { useStore } from '../store';
import { useAnalysisCtx } from './analyses/AnalysesWorkspace';

/** The card whose model the Model tab shows: the selected card if it defines one, else the first that does. */
export function cardWithModel(cards: AnalysisCard[], selected: string | null): AnalysisCard | null {
  const own = (c: AnalysisCard) => !!analysisType(c.type)?.ModelView;
  return cards.find((c) => c.id === selected && own(c)) ?? cards.find(own) ?? null;
}

export function CardModel() {
  const cards = useAnalyses((s) => s.cards);
  const selected = useAnalyses((s) => s.selected);
  const setWorkspace = useStore((s) => s.setWorkspace);
  const ctx = useAnalysisCtx();
  const card = cardWithModel(
    cards.filter((c): c is AnalysisCard => c.kind === 'analysis'),
    selected,
  );
  const type = card ? analysisType(card.type) : undefined;
  if (!card || !type?.ModelView) return null;
  const options = type.parseOptions(card.options) ?? type.defaults(ctx);
  const View = type.ModelView;
  return (
    <div className="card-model" aria-label="The model of an analysis card">
      <div className="card-model-head">
        <div>
          <div className="card-model-title">{card.title ?? type.title}</div>
          <div className="hint">
            This model is defined in an analysis card, not drawn on the canvas: change it there.
          </div>
        </div>
        <button
          className="btn"
          onClick={() => {
            selectCard(card.id);
            setWorkspace('analyses');
          }}
        >
          Edit in the card
        </button>
      </div>
      <View options={options} ctx={ctx} />
    </div>
  );
}
