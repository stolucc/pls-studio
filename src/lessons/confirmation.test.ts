// Wason's task and Kish's shotgun of inference lesson 15 (confirmation bias); the probabilities checked in R.

import { describe, expect, it } from 'vitest';
import { fitsDoubling, followsRule, shotgun, wasonTest } from './confirmation';

describe('confirmation bias', () => {
  it('Wason’s rule accepts any increasing triple', () => {
    expect(followsRule(2, 4, 8)).toBe(true);
    expect(followsRule(2, 3, 9)).toBe(true);
    expect(followsRule(1, 2, 3)).toBe(true);
    expect(followsRule(8, 4, 2)).toBe(false);
    expect(followsRule(3, 3, 3)).toBe(false);
  });

  it('only a triple that does not double can falsify the doubling idea', () => {
    expect(fitsDoubling(5, 10, 20)).toBe(true);
    expect(wasonTest(5, 10, 20)).toEqual({
      triple: [5, 10, 20],
      follows: true,
      couldFalsify: false,
    });
    // 1, 2, 3 follows the rule but does not double: the doubling idea is wrong
    expect(wasonTest(1, 2, 3).couldFalsify).toBe(true);
    expect(wasonTest(1, 2, 3).follows).toBe(true);
  });

  it('a thousand tests of nothing give about fifty significant results', () => {
    // R: 1000 * .05; 1 - .95^20 = 0.6415140776
    expect(shotgun(1000).expected).toBeCloseTo(50, 10);
    expect(shotgun(20).atLeastOne).toBeCloseTo(0.6415140776, 9);
  });
});
