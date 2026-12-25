// Pfadt, van den Bergh, Sijtsma, Moshagen & Wagenmakers (2022), "Bayesian estimation of single-test reliability
// coefficients", Multivariate Behavioral Research 57(4), 620–641: Appendix D, Table D1 and the printed output of
// strel(cavalini) with set.seed(1234), the eight coping items of Cavalini (1992), n = 828.
// The paper's glb is exact (Bayesrel 0.7, its own semidefinite solver); Bayesrel 0.8 computes psych::glb.fa's
// factor-analytic estimate instead (.8656 for these data), so the card's exact glb is what reproduces the paper.
// Run with WEBR_TESTS=1 (add PS_NATIVE_R=1 for desktop R).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import { rCall } from './bridge';
import { reliabilityR } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const SOURCE = {
  label: 'Pfadt et al. (2022), Appendix D',
  url: 'https://doi.org/10.1080/00273171.2021.1891855',
};

async function cavalini(): Promise<Dataset> {
  const raw = await rCall<{ names: string[]; cols: number[][] }>(
    'ps_dataset',
    { package: 'Bayesrel', name: 'cavalini', na: [] },
    'Bayesrel',
  );
  return { names: raw.names, cols: raw.cols.map((c) => Float64Array.from(c)) };
}

describe.skipIf(!process.env.WEBR_TESTS)(
  'Pfadt et al. (2022): reliability of the Cavalini data',
  () => {
    it('the exact glb is the paper’s frequentist glb; psych’s estimate exceeds it', async () => {
      cite(SOURCE);
      const d = await cavalini();
      expect(d.cols[0].length).toBe(828);
      const exact = await reliabilityR(d, {
        type: 'scale',
        vars: d.names,
        confidence: 0.95,
        glbMethod: 'exact',
      });
      expect(exact.glbMethod).toBe('exact');
      // printed: freq_glb 0.8448238 (and Table D1 .845); alpha .778 is the raw alpha
      near('glb, exact', exact.glb!, 0.8448238, 6e-8);
      near('alpha', exact.alpha!, 0.7783201, 6e-8);
      const fa = await reliabilityR(d, { type: 'scale', vars: d.names, confidence: 0.95 });
      expect(fa.glbMethod).toBe('fa');
      expect(fa.glb!).toBeGreaterThan(exact.glb! + 0.01);
    }, 600_000);

    it('Bayesian: posterior means and credible intervals, with the exact glb of each draw', async () => {
      cite(SOURCE);
      const d = await cavalini();
      const r = await reliabilityR(d, {
        type: 'scale',
        vars: d.names,
        confidence: 0.95,
        glbMethod: 'exact',
        bayes: true,
        bayesGlb: true,
        iterations: 1000,
        seed: 1234,
      });
      const b = r.bayes!;
      // the paper's output (Bayesrel 0.7.x): estimate, interval.low, interval.up
      const want: Record<string, [number, number, number]> = {
        alpha: [0.777417, 0.7529134, 0.7984593],
        lambda2: [0.7842601, 0.7611358, 0.8055368],
        glb: [0.8473377, 0.8292795, 0.8648511],
        omega: [0.780281, 0.757462, 0.7997919],
      };
      expect(b.estimates.map((x) => x.estimate)).toEqual(['alpha', 'lambda2', 'glb', 'omega']);
      // Same seed, but the paper ran Bayesrel 0.7 and the card runs 0.8: the posterior means agree to 5e-4, the
      // highest-density limits (the noisiest summaries) of alpha, lambda-2 and the glb to 1e-3. Omega comes from
      // Bayesrel's Gibbs sampler of the one-factor model, which changed between the versions: its limits to 2e-3
      // (upper .8015 against the paper's .7998).
      for (const x of b.estimates) {
        const [m, lo, hi] = want[x.estimate];
        near(`${x.estimate} posterior mean`, x.mean, m, 5e-4);
        const tol = x.estimate === 'omega' ? 2e-3 : 1e-3;
        near(`${x.estimate} credible interval lower`, x.low, lo, tol);
        near(`${x.estimate} credible interval upper`, x.high, hi, tol);
      }
    }, 1_800_000);
  },
);
