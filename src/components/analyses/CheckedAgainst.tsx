// "Checked against": the textbooks and published results an analysis card reproduces (the independent verification
// ledger, validation/verified.ts), with links, and where textbooks differ the approaches the card offers. The ledger
// is loaded when the list is opened.

import { useState } from 'react';
import type { CheckedEntry } from '../../validation/checkedAgainst';

export function CheckedAgainst({ cardId }: { cardId: string }) {
  const [entries, setEntries] = useState<CheckedEntry[] | null>(null);
  const [link, setLink] = useState<((s: CheckedEntry['sources'][number]) => string | null) | null>(
    null,
  );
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
          <div key={e.key} className="checked-entry">
            {e.title && <div className="checked-title">{e.title}</div>}
            <ul>
              {e.sources.map((s, i) => {
                const url = link?.(s) ?? null;
                return (
                  <li key={i}>
                    {s.citation}
                    {url && (
                      <>
                        {' '}
                        <a href={url} target="_blank" rel="noopener noreferrer">
                          {s.doi ? `doi:${s.doi}` : 'link'}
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
