// A module of its own: simulation.ts needs it, and project.ts imports simulation.ts.

import type { ModelState } from './project';

/**
 * The moderators' main effects on their outcomes that the diagram does not
 * draw (one per moderator and outcome); a quadratic term's main effect is the
 * moderated path itself.
 */
export function impliedMainEffects(model: ModelState): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (const mo of model.moderations ?? []) {
    const p = model.paths.find((q) => q.id === mo.path);
    if (!p || mo.moderator === p.from) continue;
    if (
      model.paths.some((q) => q.from === mo.moderator && q.to === p.to) ||
      out.some((e) => e.from === mo.moderator && e.to === p.to)
    )
      continue;
    out.push({ from: mo.moderator, to: p.to });
  }
  return out;
}
