// @vitest-environment happy-dom
// The DiD card's staggered-adoption results: the overall effects side by side (Callaway & Sant'Anna 2021, Table 3)
// and the tables of each aggregation.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import type { DidResult } from '../rengine/did';
import { didAnalysis, didInput } from './did';

vi.mock('../figure/ggplot', () => ({
  ggplotFile: vi.fn(async () => new Blob(['%PDF-'])),
  ggplotScript: vi.fn(async () => ''),
}));

const eff = (est: number) => ({
  est,
  se: 0.01,
  t: est / 0.01,
  p: 0.001,
  ciLow: est - 0.02,
  ciHigh: est + 0.02,
});
const row = (est: number) => ({ est, se: 0.01, ciLow: est - 0.03, ciHigh: est + 0.03 });

describe('the DiD card’s staggered results', () => {
  it('shows each aggregation, its overall, and the TWFE row with its caveat', () => {
    const o = {
      ...didAnalysis.defaults({} as never),
      design: 'staggered' as const,
      outcome: 'lemp',
      unit: 'id',
      time: 'year',
      treated: 'g',
      byGroup: true,
      byCalendar: true,
      balanceE: 1,
      twfeCompare: true,
    };
    const input = didInput(o, { settings: DEFAULT_SETTINGS });
    const r: DidResult = {
      design: 'staggered',
      att: eff(-0.052),
      event: [
        { time: null, rel: -1, ...row(0.01) },
        { time: null, rel: 0, ...row(-0.027) },
      ],
      eventOverall: eff(-0.09),
      byGroup: { rows: [{ group: 2004, ...row(-0.091) }], overall: eff(-0.039) },
      byCalendar: { rows: [{ time: 2005, ...row(-0.071) }], overall: eff(-0.0521) },
      balanced: { rows: [{ rel: 1, ...row(-0.071) }], overall: eff(-0.049), length: 1 },
      twfe: eff(-0.037),
      estMethod: 'ipw',
      basePeriod: 'universal',
      groupTime: [],
      preTrend: null,
      n: 10,
      units: 5,
      periods: 2,
      treatedUnits: 2,
      control: 'nevertreated',
      warnings: [],
      engine: { package: 'did', version: '2.5.1' },
    };
    const html = renderToStaticMarkup(
      <didAnalysis.View result={{ ...r, input }} options={o} current />,
    );
    expect(html).toContain('Overall effects');
    for (const k of [
      'Simple (all post-treatment cells, by group size)',
      'By group',
      'Event study (average over lengths)',
      'By calendar period',
      'Balanced event study (e ≤ 1)',
      'Two-way fixed effects (one post dummy)',
    ])
      expect(html).toContain(k);
    expect(html).toContain('inverse probability weighting, universal base period');
    expect(html).toContain('mixes in comparisons of later- with earlier-treated units');
    expect(html).toContain('Effect by group');
    expect(html).toContain('2004');
    expect(html).toContain('Effect by calendar period');
    expect(html).toContain('Balanced event study (groups observed 1 period after treatment)');
    expect(html).toContain('-0.091');
  });

  it('shows no overall table when only the simple ATT is there', () => {
    const o = {
      ...didAnalysis.defaults({} as never),
      design: 'staggered' as const,
      eventStudy: false,
    };
    const input = didInput(o, { settings: DEFAULT_SETTINGS });
    const html = renderToStaticMarkup(
      <didAnalysis.View
        result={{
          design: 'staggered',
          att: eff(-0.05),
          event: [],
          preTrend: null,
          n: 1,
          units: 1,
          periods: 1,
          treatedUnits: 1,
          warnings: [],
          engine: { package: 'did', version: '2.5.1' },
          input,
        }}
        options={o}
        current
      />,
    );
    expect(html).not.toContain('Overall effects');
  });
});
