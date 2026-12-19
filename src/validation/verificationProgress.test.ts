// Progress of the independent verification (verified.ts): how many of the evidence manifest's entries that compute
// statistics are verified, per card and in all, and the entries still to do. Prints the table:
//   npx vitest run src/validation/verificationProgress.test.ts --silent=false

import { expect, it } from 'vitest';
import { CARD_EVIDENCE } from './cards';

it('reports the independent verification', () => {
  const byCard = new Map<string, { done: number; all: number; pending: string[] }>();
  for (const [key, e] of Object.entries(CARD_EVIDENCE)) {
    // (entries that compute no statistics are not counted)
    if (e.none) continue;
    const card = key.split(':')[0];
    const row = byCard.get(card) ?? { done: 0, all: 0, pending: [] };
    row.all++;
    if (e.verified?.length) row.done++;
    else row.pending.push(key);
    byCard.set(card, row);
  }
  const rows = [...byCard];
  const all = rows.reduce((s, [, r]) => s + r.all, 0);
  const done = rows.reduce((s, [, r]) => s + r.done, 0);
  const lines = [`Independently verified: ${done} of ${all} entries`, ''];
  for (const [card, r] of rows)
    lines.push(`${r.done === r.all ? '✓' : ' '} ${card.padEnd(22)} ${r.done}/${r.all}`);
  lines.push('', 'Pending:', ...rows.flatMap(([, r]) => r.pending.map((k) => `  ${k}`)));
  console.log(lines.join('\n'));
  expect(done).toBeLessThanOrEqual(all);
});
