// The width of the Analyses tab's options pane (the selected card's options, on the left), set by dragging its
// edge and remembered in the browser. null: the default width (the Inspector's, --inspector-w).

import { create } from 'zustand';

const KEY = 'pls-studio:card-pane-width';
export const PANE_MIN = 250;
export const PANE_MAX = 760;

/** A width kept between PANE_MIN and PANE_MAX, and below 60% of the window when the window is known. */
export function clampPaneWidth(px: number, windowWidth?: number): number {
  const max = windowWidth ? Math.max(PANE_MIN, Math.min(PANE_MAX, windowWidth * 0.6)) : PANE_MAX;
  return Math.round(Math.min(max, Math.max(PANE_MIN, px)));
}

function stored(): number | null {
  try {
    const x = Number(localStorage.getItem(KEY));
    return Number.isFinite(x) && x > 0 ? clampPaneWidth(x) : null;
  } catch {
    return null;
  }
}

export const usePaneWidth = create<{ width: number | null; set: (px: number | null) => void }>(
  (set) => ({
    width: stored(),
    set: (px) => {
      const width = px === null ? null : clampPaneWidth(px, globalThis.innerWidth);
      try {
        if (width === null) localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, String(width));
      } catch {
        // (private window or blocked storage: the width still holds for this session)
      }
      set({ width });
    },
  }),
);
