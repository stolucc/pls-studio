// Confirmation bias (after Lakens, Improving Your Statistical Inferences, chapter 16): Wason's 2-4-8 task, where the
// hidden rule is any increasing triple, and Kish's shotgun: how many "significant" results many tests of nothing give.

/** Wason's hidden rule: three numbers in increasing order. */
export const followsRule = (a: number, b: number, c: number) => a < b && b < c;

/** The rule most people form from 2, 4, 8: each number doubles the one before. */
export const fitsDoubling = (a: number, b: number, c: number) => b === 2 * a && c === 2 * b;

export interface WasonTest {
  triple: [number, number, number];
  follows: boolean;
  /** Could this test have shown the doubling idea wrong? Only a triple that does not double can. */
  couldFalsify: boolean;
}

export function wasonTest(a: number, b: number, c: number): WasonTest {
  return { triple: [a, b, c], follows: followsRule(a, b, c), couldFalsify: !fitsDoubling(a, b, c) };
}

/** Kish's coin tosses: k tests of true null hypotheses at level alpha. */
export function shotgun(k: number, alpha = 0.05): { expected: number; atLeastOne: number } {
  return { expected: k * alpha, atLeastOne: 1 - (1 - alpha) ** k };
}
