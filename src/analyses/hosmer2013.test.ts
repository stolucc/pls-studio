// Hosmer, Lemeshow & Sturdivant (2013), Applied Logistic Regression (3rd ed.), Table 1.2: the CHDAGE data's age groups
// and coronary heart disease, counted by the chart card's bar chart (scripts/validation/chdage.R; aplore3's data).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { DEFAULT_SETTINGS } from '../model/project';
import { same } from '../validation/record';
import { chartAnalysis, chartResult, type ChartOptions } from './charts';

const d = parseCsv(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'charts', 'chdage.csv'), 'utf8'),
).dataset;
const o = (p: Partial<ChartOptions>): ChartOptions => ({
  ...chartAnalysis.defaults({
    data: d,
    info: null,
    settings: DEFAULT_SETTINGS,
    pls: null,
    projectName: 'p',
  }),
  ...p,
});

describe('bar chart against Hosmer, Lemeshow & Sturdivant (2013), Table 1.2 (CHDAGE, 100 subjects)', () => {
  it('the count of each age group and of CHD absent and present, as printed', () => {
    const printed: Record<string, number> = {
      '20-29': 10,
      '30-34': 15,
      '35-39': 12,
      '40-44': 15,
      '45-49': 13,
      '50-54': 8,
      '55-59': 17,
      '60-69': 10,
    };
    const bars = chartResult(o({ kind: 'bar', x: 'agegrp' }), d);
    expect(bars.kind).toBe('bar');
    if (bars.kind !== 'bar') return;
    same('age groups', bars.bars.map((b) => b.label).join(', '), Object.keys(printed).join(', '));
    for (const b of bars.bars) same(`age group ${b.label}`, b.count, printed[b.label]);
    same('total', bars.n, 100);
    const chd = chartResult(o({ kind: 'bar', x: 'chd' }), d);
    if (chd.kind !== 'bar') throw new Error('not a bar chart');
    same('CHD absent', chd.bars.find((b) => b.label === 'No')!.count, 57);
    same('CHD present', chd.bars.find((b) => b.label === 'Yes')!.count, 43);
  });
});
