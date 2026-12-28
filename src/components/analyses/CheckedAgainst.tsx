// "Checked against": the textbooks and published results an analysis card reproduces (the independent verification
// ledger, validation/verified.ts), with links, and where textbooks differ the approaches the card offers. The ledger
// is loaded when the list is opened.

import { useState } from 'react';
import type { CheckedEntry } from '../../validation/checkedAgainst';

export function CheckedAgainst({ cardId }: { cardId: string }) {
  const [entries, setEntries] = useState<CheckedEntry[] | null>(null);
  const [link, setLink] = useState<
    ((s: CheckedEntry['sources'][number]) => { href: string; label: string } | null) | null
  >(null);
  const load = () => {
    if (entries) return;
    void import('../../validation/checkedAgainst').then((m) => {
      setLink(() => m.sourceLink);
      setEntries(m.checkedAgainst(cardId));
    });
  };
  return (
    <details
      className="checked-against"
      onToggle={(e) => {
        if ((e.currentTarget as HTMLDetailsElement).open) load();
      }}
    >
      <summary>Checked against</summary>
      {!entries ? (
        <div className="hint">Loading…</div>
      ) : entries.length === 0 ? (
        <div className="hint">
          Not yet checked against a textbook or other independently published result. Its tests
          compare it with the R packages it calls (see the Validation page).
        </div>
      ) : (
        entries.map((e) => (
          <div
            key={e.key}
            className={e.kind === 'package' ? 'checked-entry checked-package' : 'checked-entry'}
          >
            {e.title && <div className="checked-title">{e.title}</div>}
            {e.kind === 'package' && (
              <div className="checked-kind">
                Package example only: no textbook or published result covers this, so it is checked
                against the R package’s own documented example. That repeats the package’s
                conventions; it is not an independent check.
              </div>
            )}
            <ul>
              {e.sources.map((s, i) => {
                const l = link?.(s) ?? null;
                return (
                  <li key={i}>
                    {s.citation}
                    {l && (
                      <>
                        {' '}
                        <a href={l.href} target="_blank" rel="noopener noreferrer">
                          {l.label}
                        </a>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            {e.alternatives && <div className="hint">Where sources differ: {e.alternatives}</div>}
          </div>
        ))
      )}
    </details>
  );
}
