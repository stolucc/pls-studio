// The data of inference lesson 14 (research integrity): Lakens's survey table, checked against the vectors in his
// fig-qrp chunk, and Franco et al.'s file drawer.

import { describe, expect, it } from 'vitest';
import { FRANCO, QRP_PRACTICES, QRP_SURVEYS, fileDrawer, qrpRates } from './integrity';

describe('research integrity data', () => {
  it('has a rate (or a gap) for every practice in every survey', () => {
    expect(QRP_SURVEYS).toHaveLength(21);
    for (const [, rates] of QRP_SURVEYS) expect(rates).toHaveLength(QRP_PRACTICES.length);
  });

  it('matches John et al. (2012) as in Lakens’s figure', () => {
    const john = QRP_SURVEYS[0][1];
    expect(john[1]).toBe(63.4); // failing to report all dependent measures
    expect(john[4]).toBe(55.9); // collecting more data after looking
    expect(john[11]).toBe(15.6);
  });

  it('lists only the surveys that asked about a practice', () => {
    const covariates = qrpRates(6);
    expect(covariates.map((r) => r.survey)).toEqual([
      'Fraser 2018 (eco)',
      'Fraser 2018 (evo)',
      'Makel 2021',
      'Bakker 2021',
      'Chin 2021',
    ]);
    expect(Math.max(...qrpRates(0).map((r) => r.rate))).toBe(84);
  });

  it('computes the file drawer: 65% of null results never written up, 62% of strong ones published', () => {
    const nul = fileDrawer(FRANCO.null);
    expect(nul.n).toBe(48);
    expect(nul.unwritten).toBeCloseTo(64.583, 3);
    expect(nul.published).toBeCloseTo(20.833, 3);
    const strong = fileDrawer(FRANCO.strong);
    expect(strong.n).toBe(91);
    expect(strong.unwritten).toBeCloseTo(4.396, 3);
    expect(strong.published).toBeCloseTo(61.538, 3);
  });
});
