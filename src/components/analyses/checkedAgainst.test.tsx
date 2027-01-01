// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { ANALYSIS_TYPES } from '../../analyses/registry';
import { CARD_EVIDENCE } from '../../validation/cards';
import { checkedAgainst, sourceLink } from '../../validation/checkedAgainst';
import { SOURCE_LINKS } from '../../validation/sources';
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

  it('links a DOI, else a web address, from the citation or the source table', () => {
    expect(sourceLink({ citation: 'x', test: 't', doi: '10.1002/9780470743386' })).toEqual({
      href: 'https://doi.org/10.1002/9780470743386',
      label: 'doi:10.1002/9780470743386',
    });
    expect(sourceLink({ citation: 'x', test: 't', url: 'https://example.org/a' })).toEqual({
      href: 'https://example.org/a',
      label: 'link',
    });
    expect(sourceLink({ citation: 'Unknown (1900): x', test: 't' })).toBeNull();
    expect(sourceLink({ citation: 'Bollen (1989), Table 8.2', test: 't' })?.href).toBe(
      'https://doi.org/10.1002/9781118619179',
    );
    expect(
      sourceLink({
        citation: 'Mplus User’s Guide, example 5.5part2: the printed output',
        test: 't',
      })?.href,
    ).toBe('https://www.statmodel.com/usersguide/chap5/ex5.5.html');
    expect(sourceLink({ citation: 'Rigdon (2013), in Hancock & Mueller', test: 't' })?.label).toBe(
      'link',
    );
  });

  it('every source-table entry matches some citation in the ledger', () => {
    const cites = Object.values(CARD_EVIDENCE).flatMap((e) =>
      (e.verified ?? []).map((v) => v.citation),
    );
    for (const s of SOURCE_LINKS)
      expect(
        cites.some((c) => s.match.test(c)),
        String(s.match),
      ).toBe(true);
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

  it('shows the package-example status apart from the verified entries, after them', async () => {
    const chart = checkedAgainst('chart');
    const kind = (k: string) => chart.find((e) => e.key === k)?.kind;
    expect(kind('chart:scatter')).toBe('verified');
    expect(kind('chart:histogram')).toBe('package');
    // (verified against Hosmer, Lemeshow & Sturdivant 2013, Table 1.2)
    expect(kind('chart:bar')).toBe('verified');
    // (verified against Kline 2011, Figure 3.2: no longer package-only)
    expect(kind('chart:box')).toBe('verified');
    const firstPackage = chart.findIndex((e) => e.kind === 'package');
    expect(chart.slice(firstPackage).every((e) => e.kind === 'package')).toBe(true);
    // (no entry has both statuses)
    for (const e of Object.values(CARD_EVIDENCE))
      expect(!!e.verified?.length && !!e.packageChecked?.length).toBe(false);
    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => root.render(<CheckedAgainst cardId="chart" />));
    const details = host.querySelector('details')!;
    details.open = true;
    await act(async () => {
      details.dispatchEvent(new Event('toggle'));
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(host.querySelectorAll('.checked-package').length).toBe(1);
    expect(host.textContent).toContain('Package example only');
    expect(host.textContent).toContain('Anscombe');
    act(() => root.unmount());
  });
});
