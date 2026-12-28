// What an analysis card has been checked against: the independent verification ledger (verified.ts, merged into
// cards.ts) for the card and each of its modes, shown on the card ("Checked against"). Loaded on demand: the ledger is
// large and only needed when the list is opened.

import { CARD_EVIDENCE, type VerifiedBy } from './cards';
import { linkOfCitation } from './sources';

export interface CheckedEntry {
  /** The ledger key: the card's id, or `<card>:<mode>`. */
  key: string;
  /** The mode's title; absent for the card itself. */
  title?: string;
  sources: VerifiedBy[];
  /**
   * `verified`: a textbook or other published result (verified.ts). `package`: no published source exists, and the
   * R package's own documented example is reproduced instead (packageChecked.ts), a weaker check.
   */
  kind: 'verified' | 'package';
  /** Where textbooks differ, and which approaches the card offers. */
  alternatives?: string;
}

/** The card's verified entries, the card itself first, then its modes in ledger order. */
export function checkedAgainst(cardId: string): CheckedEntry[] {
  const out: CheckedEntry[] = [];
  for (const [key, e] of Object.entries(CARD_EVIDENCE)) {
    if (key !== cardId && !key.startsWith(`${cardId}:`)) continue;
    const sources = e.verified?.length ? e.verified : e.packageChecked;
    if (!sources?.length) continue;
    const alternatives = e.alternatives;
    out.push({
      key,
      ...(key === cardId ? {} : { title: e.title ?? key.slice(cardId.length + 1) }),
      sources,
      kind: e.verified?.length ? 'verified' : 'package',
      ...(alternatives ? { alternatives } : {}),
    });
  }
  // (the card itself first; the verified entries before the package-checked ones)
  const rank = (e: CheckedEntry) => (e.key === cardId ? 0 : e.kind === 'verified' ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b));
}

/** The link of a source: its own DOI or web address, else the source table's (sources.ts); its label. */
export function sourceLink(s: VerifiedBy): { href: string; label: string } | null {
  const own = s.doi ? { doi: s.doi } : s.url ? { url: s.url } : null;
  const l = own ?? linkOfCitation(s.citation);
  if (l?.doi) return { href: `https://doi.org/${l.doi}`, label: `doi:${l.doi}` };
  if (l?.url) return { href: l.url, label: 'link' };
  return null;
}
