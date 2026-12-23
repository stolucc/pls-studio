// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { ANALYSIS_TYPES } from '../../analyses/registry';
import { checkedAgainst, sourceLink } from '../../validation/checkedAgainst';
import { CheckedAgainst } from './CheckedAgainst';

describe('what a card has been checked against', () => {
  it('collects the card’s own entry and its modes’ ticks, with where sources differ', () => {
    const meta = checkedAgainst('meta');
    const keys = meta.map((e) => e.key);
    expect(keys).toContain('meta:measure:SMD');
    expect(keys).toContain('meta:smdvariance:LS2');
    expect(keys.every((k) => k === 'meta' || k.startsWith('meta:'))).toBe(true);
    const smd = meta.find((e) => e.key === 'meta:measure:SMD')!;
    expect(smd.title).toBe('Standardised mean differences (Hedges’ g)');
    expect(smd.sources.some((s) => /Borenstein/.test(s.citation))).toBe(true);
    expect(smd.alternatives).toMatch(/J²·V_d/);
    // a card id that is a prefix of another (e.g. "reg" of "regression") takes only its own entries
    expect(checkedAgainst('reg').every((e) => e.key === 'reg' || e.key.startsWith('reg:'))).toBe(
      true,
    );
  });

  it('a model run lists the Model tab’s checks', () => {
    const model = checkedAgainst('model');
    expect(model.length).toBeGreaterThan(10);
    expect(model.map((e) => e.key)).toContain('model:cbsem:survey');
  });

  it('links a DOI, else a web address, else nothing', () => {
    expect(sourceLink({ citation: 'x', test: 't', doi: '10.1002/9780470743386' })).toBe(
      'https://doi.org/10.1002/9780470743386',
    );
    expect(sourceLink({ citation: 'x', test: 't', url: 'https://example.org/a' })).toBe(
      'https://example.org/a',
    );
    expect(sourceLink({ citation: 'x', test: 't' })).toBeNull();
  });

  it('every registered card resolves (an empty list says so on the card)', () => {
    for (const t of ANALYSIS_TYPES) expect(Array.isArray(checkedAgainst(t.id))).toBe(true);
  });

  it('shows the list when opened', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => root.render(<CheckedAgainst cardId="meta" />));
    const details = host.querySelector('details')!;
    expect(host.textContent).toContain('Checked against');
    details.open = true;
    await act(async () => {
      details.dispatchEvent(new Event('toggle'));
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(host.textContent).toContain('Borenstein');
    expect(host.textContent).toContain('Where sources differ');
    act(() => root.unmount());
  });
});
