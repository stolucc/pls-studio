import { describe, expect, it } from 'vitest';
import { clampPaneWidth, PANE_MAX, PANE_MIN } from './paneWidth';

describe('the options pane width', () => {
  it('stays between its minimum and maximum, and below 60% of the window', () => {
    expect(clampPaneWidth(100)).toBe(PANE_MIN);
    expect(clampPaneWidth(5000)).toBe(PANE_MAX);
    expect(clampPaneWidth(333.4)).toBe(333);
    expect(clampPaneWidth(700, 1000)).toBe(600);
    // (a narrow window still allows the minimum)
    expect(clampPaneWidth(400, 300)).toBe(PANE_MIN);
  });
});
