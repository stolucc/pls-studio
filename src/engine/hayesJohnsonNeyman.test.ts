// Hayes (2022), Introduction to Mediation, Moderation, and Conditional Process Analysis (3rd ed.), section 7.4 and
// Figure 7.6: PROCESS model 1 on Chapman & Lickel's (2016) disaster data (N = 211): the effect of framing (frame) on
// justifications for withholding aid (justify), moderated by climate change skepticism (skeptic). PROCESS prints the
// Johnson–Neyman boundaries 1.1713 and 3.9339 and the conditional effects at skeptic = 1.592, 2.8 and 5.2.
//
// The built-in engine fits the same model as a CB-SEM with single-indicator constructs and a latent interaction. Its
// coefficients are the regression's (the moderator centred), its standard errors ML's: the OLS ones times
// sqrt((n − 4) / n), and its regions use the normal critical value where PROCESS uses t on n − 4 = 207 df. With those
// two conventions undone (SE × sqrt(211/207), t(207)), its Johnson–Neyman boundaries and conditional effects must be
// PROCESS's; that checks the parameter covariances and the boundary equation it solves.
//
// Hayes's data (afhayes.com, hayes2022data.zip) carry no licence, so they are not in the repository: put
// disaster/disaster.csv in .cache/hayes2022/ to run this test (it is skipped otherwise).

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { cite, near } from '../validation/record';
import type { ModelSpec } from './types';
import { estimateCb } from './cbsem';
import { parseCsv } from './dataset';
import { johnsonNeyman } from './jn';

const FILE = join(__dirname, '..', '..', '.cache', 'hayes2022', 'disaster.csv');

describe.skipIf(!existsSync(FILE))(
  'Hayes (2022), Figure 7.6: Johnson–Neyman regions of PROCESS model 1',
  () => {
    beforeEach(() =>
      cite({
        label:
          'Hayes, A. F. (2022). Introduction to Mediation, Moderation, and Conditional Process Analysis (3rd ed.). Guilford: section 7.4, Figure 7.6 (PROCESS model 1, disaster data; Chapman & Lickel 2016)',
        url: 'https://www.afhayes.com/introduction-to-mediation-moderation-and-conditional-process-analysis.html',
      }),
    );

    const fit = () => {
      const data = parseCsv(readFileSync(FILE, 'utf8')).dataset;
      const one = (name: string, column: string) => ({
        name,
        type: 'factor' as const,
        mode: 'A' as const,
        indicators: [column],
      });
      const spec = {
        constructs: [one('FRAME', 'frame'), one('SKEPTIC', 'skeptic'), one('JUSTIFY', 'justify')],
        paths: [
          { from: 'FRAME', to: 'JUSTIFY' },
          { from: 'SKEPTIC', to: 'JUSTIFY' },
        ],
        moderations: [{ from: 'FRAME', moderator: 'SKEPTIC', to: 'JUSTIFY' }],
        covariances: [],
      } as unknown as ModelSpec;
      const cb = estimateCb(data, spec, 'casewise', 'ML');
      const skeptic = data.cols[data.names.indexOf('skeptic')];
      const mean = skeptic.reduce((a, b) => a + b, 0) / skeptic.length;
      return { cb, jn: johnsonNeyman(cb, cb.moderations[0]), mean, n: skeptic.length };
    };

    it('the interaction coefficient, and the boundaries 1.1713 and 3.9339 under PROCESS’s conventions', () => {
      const { cb, jn, mean, n } = fit();
      expect(n).toBe(211);
      const int = cb.estimates.find((e) => e.op === '~' && e.rhs === 'FRAME × SKEPTIC')!;
      near('frame × skeptic', int.est, 0.2012, 6e-5);
      const scale = Math.sqrt(n / (n - 4));
      near('its OLS standard error', int.se! * scale, 0.0553, 6e-5);
      const t = 1.97149; // qt(0.975, 207)
      const f = (m: number) => Math.abs(jn.effect(m)) / (jn.se(m) * scale) - t;
      const root = (lo: number, hi: number) => {
        for (let i = 0; i < 200; i++) {
          const mid = (lo + hi) / 2;
          if (Math.sign(f(mid)) === Math.sign(f(lo))) lo = mid;
          else hi = mid;
        }
        return (lo + hi) / 2;
      };
      // the engine's moderator is centred: boundaries in skeptic's own units are mean + m
      near('lower boundary', mean + root(-4, -1), 1.1713, 6e-5);
      near('upper boundary', mean + root(0, 2), 3.9339, 6e-5);
      // the engine's own regions (ML SEs, z) are slightly wider apart: the SEM convention
      expect(jn.boundaries).toHaveLength(2);
      expect(mean + jn.boundaries[0]).toBeGreaterThan(1.1713);
      expect(mean + jn.boundaries[1]).toBeLessThan(3.9339);
    });

    it('the conditional effects at skeptic = 1.592, 2.8 and 5.2', () => {
      const { jn, mean, n } = fit();
      const scale = Math.sqrt(n / (n - 4));
      const rows: [number, number, number][] = [
        [1.592, -0.2422, 0.1495],
        [2.8, 0.0008, 0.1166],
        [5.2, 0.4837, 0.1505],
      ];
      for (const [w, effect, se] of rows) {
        near(`effect at ${w}`, jn.effect(w - mean), effect, 6e-5);
        near(`SE at ${w}`, jn.se(w - mean) * scale, se, 6e-5);
      }
    });
  },
);
