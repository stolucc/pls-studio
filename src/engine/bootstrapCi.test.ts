// Bootstrap intervals against boot::boot.ci (scripts/validation/boot_ci.R):
// the percentile interval and BCa, on the very draws boot made (a skewed
// variance, a lognormal mean, a correlation; 80–99% confidence). summarise()
// is the code every built-in bootstrap uses, and mergeBootstrap() the path
// from a worker's range to the reported interval.
//
// The acceleration centres the jackknife estimates at their mean (Efron &
// Tibshirani 1993, eq. 14.15), as cSEM and the R bridge do; boot's
// empinf(type = "jack") centres them at t0. Where the two agree (a mean, the
// unbiased variance) the engine matches boot.ci with boot's own L; for the
// correlation it matches boot.ci given the mean-centred L.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mergeBootstrap, summarise, type RangePart } from './bootstrap';

interface BootCase {
  name: string;
  t0: number;
  t: number[];
  jack: number[];
  ci: {
    conf: number;
    perc: [number, number];
    bca: [number, number];
    bcaJackMean: [number, number];
  }[];
}
const ref = JSON.parse(
  readFileSync(join(__dirname, '__fixtures__', 'bootci', 'boot_ci.json'), 'utf8'),
) as { cases: BootCase[] };

describe.each(ref.cases.map((c) => [c.name, c] as const))('boot.ci: %s', (_name, c) => {
  it('percentile interval', () => {
    for (const { conf, perc } of c.ci) {
      const s = summarise(c.t, c.t0, conf);
      expect(s.ciLow, `${conf} low`).toBeCloseTo(perc[0], 12);
      expect(s.ciHigh, `${conf} high`).toBeCloseTo(perc[1], 12);
    }
  });

  it('BCa interval (jackknife acceleration, mean-centred)', () => {
    for (const { conf, bcaJackMean } of c.ci) {
      const s = summarise(c.t, c.t0, conf, 2, c.jack);
      expect(s.ciLow, `${conf} low`).toBeCloseTo(bcaJackMean[0], 12);
      expect(s.ciHigh, `${conf} high`).toBeCloseTo(bcaJackMean[1], 12);
    }
  });

  it('BCa equals boot.ci with empinf(type = "jack") where the jackknife mean is t0', () => {
    const jm = c.jack.reduce((a, b) => a + b, 0) / c.jack.length;
    if (Math.abs(jm - c.t0) > 1e-12 * Math.max(1, Math.abs(c.t0))) return;
    for (const { conf, bca } of c.ci) {
      const s = summarise(c.t, c.t0, conf, 2, c.jack);
      expect(s.ciLow, `${conf} low`).toBeCloseTo(bca[0], 12);
      expect(s.ciHigh, `${conf} high`).toBeCloseTo(bca[1], 12);
    }
  });

  it('one-tailed at 1 − α: the bounds of the two-tailed interval at 1 − 2α', () => {
    const at80 = c.ci.find((x) => x.conf === 0.8)!;
    const s = summarise(c.t, c.t0, 0.9, 1, c.jack);
    expect(s.ciLow).toBeCloseTo(at80.bcaJackMean[0], 12);
    expect(s.ciHigh).toBeCloseTo(at80.bcaJackMean[1], 12);
  });

  it('mergeBootstrap: draws split over two ranges, with the jackknife, give boot’s BCa', () => {
    const half = Math.floor(c.t.length / 2);
    const part = (start: number, end: number, jack: boolean): RangePart => ({
      start,
      params: [{ key: 'x', group: 'path', label: 'x' }],
      originals: [c.t0],
      draws: [Float64Array.from(c.t.slice(start, end))],
      ...(jack ? { jack: [Float64Array.from(c.jack)] } : {}),
    });
    const at95 = c.ci.find((x) => x.conf === 0.95)!;
    const res = mergeBootstrap([part(half, c.t.length, false), part(0, half, true)], 0.95);
    expect(res.interval).toBe('bca');
    expect(res.stats[0].ciLow).toBeCloseTo(at95.bcaJackMean[0], 12);
    expect(res.stats[0].ciHigh).toBeCloseTo(at95.bcaJackMean[1], 12);
  });
});
