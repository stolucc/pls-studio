// Which card's model the Model tab draws when the canvas has none: the selected card if it defines its own model,
// else the first card that does; cards that work on the canvas's model are never chosen.
import { describe, expect, it } from 'vitest';
import type { AnalysisCard } from '../analyses/types';
import { cardWithModel } from './CardModel';

const card = (id: string, type: string): AnalysisCard => ({
  id,
  kind: 'analysis',
  type,
  options: {},
});

describe('the Model tab for a model defined in a card', () => {
  it('prefers the selected card with its own model, else the first one', () => {
    const cards = [card('a', 'descriptives'), card('b', 'mixture'), card('c', 'mixture')];
    expect(cardWithModel(cards, 'c')?.id).toBe('c');
    expect(cardWithModel(cards, 'a')?.id).toBe('b');
    expect(cardWithModel(cards, null)?.id).toBe('b');
  });

  it('chooses none when no card defines its own model', () => {
    expect(cardWithModel([card('a', 'descriptives')], 'a')).toBeNull();
    expect(cardWithModel([], null)).toBeNull();
  });
});
