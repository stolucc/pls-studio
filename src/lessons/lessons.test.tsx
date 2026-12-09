// @vitest-environment happy-dom
// The lessons (Lessons.tsx): opened from the Help menu, lesson 1's table recomputes as the reader edits it, the
// exercises check answers, lesson 2's sliders move what the model implies, and Escape closes the panel. The
// statistical-inference track: its own menu entry, the p-value computed by hand, the questions, the 200 studies and
// optional stopping with Pocock's correction, the likelihood lesson's ratios, the Bayes lesson's updates, the effect sizes, the confidence intervals, sample size justification (the
// numbers themselves:
// inference.test.ts).

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { HelpMenu } from '../components/tour/TourEntry';
import { LESSONS, Lessons, TRACKS } from './Lessons';
import { closeLessons, openLessons, useLessons } from './store';
import {
  Curves,
  Funnel,
  Histogram,
  Intervals,
  niceTicks,
  percentTicks,
  rangeTicks,
  towering,
} from './widgets';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mount(node: React.ReactNode) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    host,
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

const type = (el: HTMLInputElement, value: string) =>
  act(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
const click = (el: Element) => act(() => (el as HTMLElement).click());
/**
 * A button of the open lesson whose text contains `text`. The navigation is left out, so that a lesson title or
 * summary (one began "Testing…") cannot shadow a button of the lesson under test.
 */
const button = (host: HTMLElement, text: string) => {
  const scope = host.querySelector('.lessons-body') ?? host;
  return [...scope.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!;
};
/** An entry of the lesson navigation whose text contains `text`. */
const navButton = (host: HTMLElement, text: string) =>
  [...host.querySelectorAll('.lessons-nav button')].find((b) => b.textContent?.includes(text))!;

afterEach(() => {
  act(() => closeLessons());
  useLessons.setState({ lesson: 'variance' });
});

describe('the lessons', () => {
  it('open from the Help menu on lesson 1, and close with Escape', () => {
    const { host, unmount } = mount(
      <>
        <HelpMenu />
        <Lessons />
      </>,
    );
    click(host.querySelector('[aria-label="Help"]')!);
    click(button(host, 'Learn SEM from scratch'));
    expect(host.querySelector('[role="dialog"]')?.textContent).toContain('Variance and covariance');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    unmount();
  });

  it('lesson 1 recomputes the variances and covariance as the reader edits the data', () => {
    act(() => openLessons('variance'));
    const { host, unmount } = mount(<Lessons />);
    // X = 1, 2, 4, 5, 7, 9: mean 4.667, Var = 7.556
    expect(host.textContent).toContain('Var(X) = 7.56');
    // the distances' sums print as 0.00, never −0.00
    const sums = host.querySelector('.lesson-table tfoot tr')!.textContent!;
    expect(sums).not.toContain('-0.00');
    expect(sums).toContain('0.00');
    const x6 = host.querySelector<HTMLInputElement>('[aria-label="X of person 6"]')!;
    type(x6, '3');
    // X = 1, 2, 4, 5, 7, 3: mean 3.667, Var = 3.889
    expect(host.textContent).toContain('Var(X) = 3.89');
    unmount();
  });

  it('checks an exercise’s answer, and shows the hint and the worked answer', () => {
    act(() => openLessons('variance'));
    const { host, unmount } = mount(<Lessons />);
    const first = host.querySelector('.lesson-exercise')!;
    const input = first.querySelector('input')!;
    type(input, '4');
    click(button(first as HTMLElement, 'Check'));
    expect(first.textContent).toContain('Not yet');
    type(input, '2.667');
    click(button(first as HTMLElement, 'Check'));
    expect(first.textContent).toContain('Right.');
    click(button(first as HTMLElement, 'Hint'));
    expect(first.textContent).toContain('The mean is 4');
    click(button(first as HTMLElement, 'Show the answer'));
    expect(first.textContent).toContain('8 / 3 = 2.667');
    unmount();
  });

  it('lesson 2’s sliders change what the model implies', () => {
    act(() => openLessons('implied'));
    const { host, unmount } = mount(<Lessons />);
    // β = .6, Var(X) = 1: Cov = .6; Var(Y) = .36 + .6 = .96
    expect(host.textContent).toContain('β · Var(X) = 0.60 × 1.00 = 0.60');
    expect(host.textContent).toContain('= 0.36 + 0.60 = 0.96');
    const beta = host.querySelector<HTMLInputElement>('input[type="range"]')!;
    type(beta, '1');
    expect(host.textContent).toContain('β · Var(X) = 1.00 × 1.00 = 1.00');
    expect(host.textContent).toContain('= 1.00 + 0.60 = 1.60');
    expect(host.querySelectorAll('.lesson-scatter circle')).toHaveLength(300);
    unmount();
  });

  it('every exercise’s stated answer is the one its worked answer reaches', () => {
    // (the worked answer ends with the number the checker accepts)
    for (const id of ['variance', 'implied']) {
      act(() => openLessons(id));
      const { host, unmount } = mount(<Lessons />);
      for (const ex of host.querySelectorAll<HTMLElement>('.lesson-exercise')) {
        click(button(ex, 'Show the answer'));
        const worked = ex.querySelector('.lesson-worked')!.textContent!;
        const last = Number(worked.match(/(-?\d+(?:\.\d+)?)\.?\s*$/)![1]);
        const input = ex.querySelector('input')!;
        type(input, String(last));
        click(button(ex, 'Check'));
        expect(ex.textContent, worked).toContain('Right.');
      }
      unmount();
    }
  });

  it('lists the lessons, the unwritten ones announced', () => {
    act(() => openLessons('factor'));
    const { host, unmount } = mount(<Lessons />);
    expect(host.querySelectorAll('.lessons-nav li')).toHaveLength(LESSONS.length);
    expect(host.textContent).toContain('This lesson is being written');
    click(navButton(host, 'Variance and covariance'));
    expect(host.querySelector('h2')?.textContent).toBe('Variance and covariance');
    unmount();
  });

  it('lists the lessons by track, numbered within each, with previous and next inside the track', () => {
    act(() => openLessons('pvalues'));
    const { host, unmount } = mount(<Lessons />);
    const tracks = host.querySelectorAll('.lessons-nav section');
    expect([...tracks].map((t) => t.getAttribute('aria-label'))).toEqual(
      TRACKS.map((t) => t.title),
    );
    expect(host.querySelector('.lessons-kicker')?.textContent).toBe(
      'Statistical inference (after Lakens) · Lesson 1',
    );
    // (no way back into the SEM track from its first lesson)
    expect(button(host, '← ')).toBeUndefined();
    click(button(host, 'Next: Error control'));
    expect(host.querySelector('h2')?.textContent).toBe('Error control');
    unmount();
  });

  it('opens the inference track from the Help menu, on its first lesson', () => {
    const { host, unmount } = mount(
      <>
        <HelpMenu />
        <Lessons />
      </>,
    );
    click(host.querySelector('[aria-label="Help"]')!);
    click(button(host, 'Learn statistical inference'));
    expect(host.querySelector('h2')?.textContent).toBe('p-values');
    unmount();
  });

  it('p-values: the friends’ t-test by hand, recomputed as a rating changes; a question answered', () => {
    act(() => openLessons('pvalues'));
    const { host, unmount } = mount(<Lessons />);
    expect(host.textContent).toContain('p = 0.02151');
    type(host.querySelector<HTMLInputElement>('[aria-label="Kyra’s friend 2"]')!, '9');
    expect(host.textContent).not.toContain('p = 0.02151');
    const q = [...host.querySelectorAll('.lesson-exercise')].find((e) =>
      e.textContent?.includes('correct definition of a p-value'),
    )!;
    const options = q.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    click(options[0]);
    expect(q.textContent).toContain('Not quite.');
    click(options[3]);
    expect(q.textContent).toContain('Right.');
    unmount();
  });

  it('error control: Lakens’s 200 studies, and optional stopping with and without Pocock', () => {
    act(() => openLessons('errors'));
    const { host, unmount } = mount(<Lessons />);
    expect(host.textContent).toContain('80 true positives');
    expect(host.textContent).toContain('5 false positives');
    const share = () => host.querySelector('.lesson-hist figcaption')?.textContent ?? '';
    const before = share();
    const pocock = [...host.querySelectorAll('label.check')].find((l) =>
      l.textContent?.includes('Pocock'),
    )!;
    click(pocock.querySelector('input')!);
    expect(share()).not.toBe(before);
    unmount();
  });

  it('likelihoods: the coin examples, mixed results with honest and inflated alpha, and a t-value', () => {
    act(() => openLessons('likelihoods'));
    const { host, unmount } = mount(<Lessons />);
    const formulas = () => [...host.querySelectorAll('.lesson-formula')].map((f) => f.textContent);
    const slider = (label: string) => {
      const l = [...host.querySelectorAll('.lesson-slider label')].find(
        (e) => e.textContent === label,
      )!;
      return host.querySelector<HTMLInputElement>(`[id="${l.getAttribute('for')}"]`)!;
    };
    // 8 of 10: 6.87 for p = .8 over a fair coin
    expect(formulas().some((f) => f?.includes('= 6.87;'))).toBe(true);
    click(button(host, '4 of 10'));
    expect(formulas().some((f) => f?.includes('L(H0) / L(H1) = 37.3'))).toBe(true);
    click(button(host, '50 of 100'));
    expect(formulas().some((f) => f?.includes('L(H0) / L(H1) = 803,462'))).toBe(true);
    // two of three studies: 53.9; with alpha .20 at power .67, 4.63
    expect(formulas().some((f) => f?.includes('= 53.9 (strong evidence)'))).toBe(true);
    type(slider('Alpha'), '0.2');
    type(slider('Power'), '0.67');
    expect(formulas().some((f) => f?.includes('= 4.63 (weak evidence)'))).toBe(true);
    // t = 1.5 with 20 per group: d = .5 three times as likely as d = 0
    expect(formulas().some((f) => f?.includes('L(d = 0.50) / L(d = 0) = 3.02'))).toBe(true);
    unmount();
  });

  it('Bayesian statistics: the four buyers’ updates, the skeptic’s 90 heads, and prior times Bayes factor', () => {
    act(() => openLessons('bayes'));
    const { host, unmount } = mount(<Lessons />);
    const formulas = () => [...host.querySelectorAll('.lesson-formula')].map((f) => f.textContent);
    const has = (text: string) => formulas().some((f) => f?.includes(text));
    const caption = () => host.querySelector('.lesson-curves figcaption')?.textContent;
    // the newborn: Beta(11, 11), Savage–Dickey 3.70 at p = .5, credible interval as binom.bayes
    expect(has('= 3.7 (BF₀₁')).toBe(true);
    expect(caption()).toBe('Posterior mean 0.500, 95% credible interval [0.298, 0.702]');
    click(button(host, 'True believer'));
    expect(has('= 5.14 (BF₀₁')).toBe(true);
    click(button(host, 'Extreme skeptic, 90 of 100'));
    expect(caption()).toBe('Posterior mean 0.633, 95% credible interval [0.578, 0.687]');
    expect(has('BF₁₀ = 41,384, strong')).toBe(true);
    // telepathy: 1 in 1000, BF 14
    click(button(host, '0.001'));
    click(
      [...host.querySelectorAll('[aria-label="Bayes factor"] button')].find(
        (e) => e.textContent === '14',
      )!,
    );
    expect(has('posterior P(H1 | D) = 1.4%')).toBe(true);
    unmount();
  });

  it('effect sizes: superiority of the chapter’s examples, d from t, the r family, interactions, inflation', () => {
    act(() => openLessons('effectsizes'));
    const { host, unmount } = mount(<Lessons />);
    const has = (text: string) =>
      [...host.querySelectorAll('.lesson-formula, .lesson-outcomes td')].some((f) =>
        f.textContent?.includes(text),
      );
    // d = .43: 61.95%; Facebook's .001: 50.03%, 3,570 at CER 20%; Dutch heights 92.14%
    expect(has('61.95%')).toBe(true);
    click(button(host, 'Facebook, 0.001'));
    expect(has('50.03%')).toBe(true);
    expect(has('3,570')).toBe(true);
    click(button(host, 'Dutch heights, 2'));
    expect(has('92.14%')).toBe(true);
    // question 7's t(36) = 2.14: d = 0.694
    expect(has('= 0.694; J')).toBe(true);
    // r = .21: d = .430, 4.4%; F(2, 122) = 4.13: .063, .048, .048
    expect(has('d = 0.430, r² = 4.4%')).toBe(true);
    expect(has('ηp² = 0.063')).toBe(true);
    expect(has('εp² = 0.048')).toBe(true);
    expect(has('ωp² = 0.048')).toBe(true);
    // the cross-over interaction 0.25; the ordinal 0.125
    expect(has('interaction = 0.250')).toBe(true);
    click(button(host, 'Ordinal'));
    expect(has('interaction = 0.125')).toBe(true);
    // a cell edited
    type(host.querySelector<HTMLInputElement>('[aria-label="Mean A2 B2"]')!, '1');
    expect(has('interaction = 0.250')).toBe(true);
    // the significance filter: significant studies average more than all studies
    const means = [...host.querySelectorAll('.lesson-formula')]
      .map((f) => f.textContent ?? '')
      .find((f) => f.startsWith('mean observed d'))!;
    const [allMean, sigMean] = [...means.matchAll(/(\d+\.\d+)/g)].map((m) => Number(m[1]));
    expect(Math.abs(allMean - 0.504)).toBeLessThan(0.01);
    expect(Math.abs(sigMean - 0.606)).toBeLessThan(0.01);
    unmount();
  });

  it('confidence intervals: coverage, the calculator, overlap, capture, the SD and d intervals', () => {
    act(() => openLessons('cis'));
    const { host, unmount } = mount(<Lessons />);
    const formulas = () =>
      [...host.querySelectorAll('.lesson-formula')].map((f) => f.textContent ?? '');
    const has = (text: string) => formulas().some((f) => f.includes(text));
    const captions = () => [...host.querySelectorAll('figcaption')].map((f) => f.textContent ?? '');
    // the long run covers about 95%; new samples change the shown ones
    const cover = captions().find((c) => c.includes('intervals contain'))!;
    const share = Number(cover.match(/samples, (\d+\.\d)%/)![1]);
    expect(Math.abs(share - 95)).toBeLessThan(0.5);
    click(button(host, 'New samples'));
    // question 5: upper limit 10.45
    expect(has(', 10.45]; 95% prediction')).toBe(true);
    // Lakens's overlap example: difference 2.6, [0.49, 4.68], p = 0.016
    expect(
      captions().some((c) => c.includes('Difference 2.58, 95% CI [0.49, 4.68], p = 0.016')),
    ).toBe(true);
    // the set.seed(1000) sample captures 42.1%
    expect(has('[89.19, 99.34] captures 42.1%')).toBe(true);
    // the pilot SD table: 86, 123, 189 per group
    const table = [...host.querySelectorAll('.lesson-outcomes')].find((t) =>
      t.textContent?.includes('90% power'),
    )!;
    expect([...table.querySelectorAll('tbody tr td:last-child')].map((c) => c.textContent)).toEqual(
      ['86', '123', '189'],
    );
    // MOTE's d_s = -0.41 [-0.72, -0.09]
    expect(has('ds = -0.41, 95% CI [-0.72, -0.09]')).toBe(true);
    unmount();
  });

  it('sample size: power, precision, η² and BUCSS, the interval around d, compromise, within designs', () => {
    act(() => openLessons('samplesize'));
    const { host, unmount } = mount(<Lessons />);
    const formulas = () =>
      [...host.querySelectorAll('.lesson-formula')].map((f) => f.textContent ?? '');
    const has = (text: string) => formulas().some((f) => f.includes(text));
    const caption = (text: string) =>
      [...host.querySelectorAll('figcaption')].some((f) => f.textContent?.includes(text));
    // d = .5, 90% power: 86 per group
    expect(caption('86 per group give d = 0.50 at least 90% power')).toBe(true);
    // the IQ example: 216.1, so 217; 219 with t
    expect(has('N = 216.1 with z, so 217; with t: 219')).toBe(true);
    // r = .3, n = 50: [0.024, 0.534]; a width of 0.2 needs 320: [0.197, 0.397]
    expect(has('[0.024, 0.534]')).toBe(true);
    expect(has('needs n = 320: [0.197, 0.397]')).toBe(true);
    // three groups of 25, η²p = .0588: power 46.0%
    expect(caption('Power 46.0%')).toBe(true);
    // F(2, 42) = 4.5: 17 per group at face value, 73 corrected (BUCSS)
    expect(
      has('at face value 17 per group for 80% power; corrected for publication bias 73 per group'),
    ).toBe(true);
    // n = 15, d = 0: [-0.716, 0.716]; at the critical d the interval starts at 0
    expect(has('95% CI [-0.716, 0.716]')).toBe(true);
    click(button(host, 'Set d to the critical d'));
    expect(has('95% CI [0.000, 1.484]')).toBe(true);
    // sensitivity, n = 15: 90% power at d = 1.23
    expect(host.textContent).toContain('90%: d = 1.23');
    // compromise: n = 50, d = .5 → α = β = 0.149, 85.14% power; 2000 employees → 0.0179
    expect(has('α = 0.1486, β = 0.1486, power 85.14%')).toBe(true);
    click(button(host, '2000 employees'));
    expect(has('α = 0.0179, β = 0.0179')).toBe(true);
    // within: 128 between → 64 within at ρ = 0, SD of differences 21.21
    expect(has('N within = 64.0; with SD 15 per measure the difference scores have SD 21.21')).toBe(
      true,
    );
    // question 12 accepts both a one-sided test and a higher alpha
    const q12 = [...host.querySelectorAll('.lesson-exercise')].find((q) =>
      q.textContent?.includes('Question 12'),
    )!;
    click(q12.querySelectorAll('input')[0]);
    expect(q12.querySelector('.lesson-verdict')?.textContent).toContain('Right.');
    click(q12.querySelectorAll('input')[1]);
    expect(q12.querySelector('.lesson-verdict')?.textContent).toContain('Right.');
    click(q12.querySelectorAll('input')[3]);
    expect(q12.querySelector('.lesson-verdict')?.textContent).toContain('Not quite.');
    unmount();
  });

  it('sequential: inflation without correction, boundaries, spending updates, sample size, reporting', () => {
    act(() => openLessons('sequential'));
    const { host, unmount } = mount(<Lessons />);
    const formulas = () =>
      [...host.querySelectorAll('.lesson-formula')].map((f) => f.textContent ?? '');
    const has = (text: string) => formulas().some((f) => f.includes(text));
    // five uncorrected looks: 0.142 (Armitage et al.)
    expect(has('5 looks at an uncorrected .05: overall Type 1 error rate 0.142')).toBe(true);
    // three Pocock looks: critical z 2.2895, alpha 0.0221 each
    expect(host.textContent).toContain('2.2895');
    // the late first look (76 of 198) and the overshoot to 206 (rpact: 0.0253, 0.0204, 0.0216; 0.0210)
    expect(
      has(
        'alphas 0.0253, 0.0204, 0.0216; spent 0.0253 and 0.0382; last look at N = 206: alpha 0.0210',
      ),
    ).toBe(true);
    // two looks, Pocock-like, d = .5, 90%: 85.03 fixed, looks at 47.24 and 94.47, 190 at most, 132.1 expected
    expect(has('fixed design 85.03 per group (172 in total)')).toBe(true);
    expect(
      has('looks at 47.24, 94.47 per group, at most 190 in total; expected under H1 132.1'),
    ).toBe(true);
    // the reported example is not significant at look 2: p = .0477 against .0277
    expect(host.textContent).toContain('0.0477');
    expect(host.textContent).toContain('0.0277');
    unmount();
  });

  it('meta-analysis: the single study, a forest plot with weights, odds ratio, subgroups', () => {
    act(() => openLessons('meta'));
    const { host, unmount } = mount(<Lessons />);
    const formulas = () =>
      [...host.querySelectorAll('.lesson-formula')].map((f) => f.textContent ?? '');
    const has = (text: string) => formulas().some((f) => f.includes(text));
    // metafor: g = 0.5553, v = 0.0415, z = 2.724, p = .0064, [0.16, 0.95]; t-test 2.798
    expect(
      has(
        'g = 0.5553, variance 0.0415: z = 2.724, p = 0.0064, 95% CI [0.16, 0.95]; t-test t = 2.798',
      ),
    ).toBe(true);
    // 12 studies plus fixed and random summaries, with weighted squares
    const forest = host.querySelector('.lesson-intervals')!;
    expect(forest.querySelectorAll('rect.weight')).toHaveLength(12);
    expect(forest.querySelectorAll('.summary')).toHaveLength(2);
    // spaced learning: OR 1.714, log OR 0.539, variance 0.1101
    expect(has('= 1.714; log OR = 0.539, variance 0.1101')).toBe(true);
    // the 30-study set has a moderator test
    expect(has('manipulation as moderator: QM(1)')).toBe(true);
    unmount();
  });

  it('asking statistical questions: lucky forecasts, risky circles, one-sided n, t² = F, crud, Type S', () => {
    act(() => openLessons('questions'));
    // the lesson used to solve 90 sample sizes on mounting (over 2 s); its figure now comes from a table
    const started = performance.now();
    const { host, unmount } = mount(<Lessons />);
    expect(performance.now() - started).toBeLessThan(1500);
    const formulas = () =>
      [...host.querySelectorAll('.lesson-formula')].map((f) => f.textContent ?? '');
    const has = (text: string) => formulas().some((f) => f.includes(text));
    // R: 1 - (23/30)^30, dbinom(7, 30, 7/30), choose(30, 7)
    expect(host.textContent).toContain('0.9997');
    expect(host.textContent).toContain('0.170');
    expect(host.textContent).toContain('1 in 2,035,800');
    // the circles: switch to the range prediction
    expect(host.querySelector('.lesson-circles figcaption')!.textContent).toContain(
      'almost no outcomes forbidden',
    );
    // the ratio chart is zoomed in on 0.6 to 0.9, with ticks inside that range
    const ratioTicks = [...host.querySelectorAll('.lesson-curves .axis-label')].map(
      (t) => t.textContent,
    );
    expect(ratioTicks).toContain('0.6');
    expect(ratioTicks).toContain('0.7');
    expect(ratioTicks).toContain('0.8');
    click(button(host, 'Range prediction'));
    expect(host.querySelector('.lesson-circles figcaption')!.textContent).toContain(
      '95% of outcomes forbidden',
    );
    // pwr.t.test one-sample, d = 0.5, 80%: 33.37 two-sided, 26.14 one-sided
    expect(has('n two-sided = 33.37, one-sided = 26.14: ratio 0.783')).toBe(true);
    // qt(.975, 100)^2 = qf(.95, 1, 100) = 3.9361
    expect(has('squared 3.9361; Fcrit(1, 100) = 3.9361')).toBe(true);
    // pwr.r.test(n = 1000, r = .05): 0.352
    expect(has('with n = 1,000: 0.352')).toBe(true);
    // five studies at 60%: 0.6^5 = 0.078
    expect(has('P(all 5 significant) = 0.078')).toBe(true);
    // d = 0.1, 20 per group: power 0.061, 19.1% wrong sign
    expect(has('Power 0.061; of the significant results, 19.1% are in the wrong direction')).toBe(
      true,
    );
    unmount();
  });

  it('preregistration: Bonferroni for Bem, Bakan, the Pitt and Norton plan and its evaluation', () => {
    act(() => openLessons('prereg'));
    const { host, unmount } = mount(<Lessons />);
    const formulas = () =>
      [...host.querySelectorAll('.lesson-formula')].map((f) => f.textContent ?? '');
    const has = (text: string) => formulas().some((f) => f.includes(text));
    expect(has('α = 0.05 / 5 = 0.0100: p = .013 is not significant')).toBe(true);
    expect(
      has('direction chosen after seeing the data 0.100; only in the predicted direction 0.075'),
    ).toBe(true);
    // G*Power: d = 0.2947141, δ = 1.4420104, critical t = 1.4507883
    expect(has('d = 0.2947, δ = 1.4420, tcrit = 1.4508')).toBe(true);
    // power_t_TOST(n = c(62, 39), delta = 0.1, sd = 0.9, eqb = 0.5, alpha = 0.15) = 0.8579
    expect(has('Equivalence-test power 85.8%; combined error (1 − power) + α = 29.2%')).toBe(true);
    expect(has('the prediction is corroborated')).toBe(true);
    unmount();
  });

  it('computational reproducibility: the Stroop report follows the choices; file names', () => {
    act(() => openLessons('reproducibility'));
    const { host, unmount } = mount(<Lessons />);
    const report = () => host.querySelector('.lesson-report')!.textContent ?? '';
    // R on stroop.txt: M 15.10 (4.10), 23.00 (4.78), r .37, t(130) = 18.04, g_av 1.76
    expect(report()).toContain('M = 15.10, SD = 4.10');
    expect(report()).toContain('M = 23.00, SD = 4.78, r = 0.37');
    expect(report()).toContain('t(130) = 18.04, p < 0.001');
    expect(report()).toContain('= 1.76');
    expect(host.querySelectorAll('.lesson-scatter circle')).toHaveLength(131);
    // 2014 only: 48 students, t(47) = 13.68, g_av 1.83
    click(button(host, '2014'));
    expect(report()).toContain('t(47) = 13.68');
    expect(report()).toContain('= 1.83');
    expect(host.querySelectorAll('.lesson-scatter circle')).toHaveLength(48);
    // both years without the one difference beyond 3 SD: t(129) = 18.88
    click(button(host, 'Both years'));
    click(button(host, 'Exclude beyond 3 SD'));
    expect(report()).toContain('t(129) = 18.88');
    expect(host.textContent).toContain('1 excluded as outliers');
    // file names
    const input = host.querySelector('input[aria-label="File name"]') as HTMLInputElement;
    expect(host.querySelector('.lesson-advice')!.textContent).toContain('No spaces');
    type(input, '01_analysis.R');
    expect(host.querySelector('.lesson-advice')!.textContent).toBe('A good name.');
    unmount();
  });

  it('research integrity: survey rates per practice, the file drawer, suggested answers', () => {
    act(() => openLessons('integrity'));
    const { host, unmount } = mount(<Lessons />);
    const caption = () => host.querySelector('.lesson-intervals figcaption')!.textContent ?? '';
    // selectively reporting what worked: 19 surveys, 15.2% (Brachem) to 84% (Motyl)
    expect(caption()).toContain('19 surveys, from 15.2% to 84.0%');
    const select = host.querySelector('select[aria-label="Practice"]') as HTMLSelectElement;
    act(() => {
      select.value = '6';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(caption()).toContain('Selectively including covariates: 5 surveys, from 32.0% to 64.1%');
    // Franco et al.: 31 of 48 null results never written up (65%)
    expect(host.textContent).toContain('31 (65%)');
    expect(host.textContent).toContain('the other 82 with mixed results');
    expect(host.querySelectorAll('details')).toHaveLength(4);
    unmount();
  });

  it('confirmation bias: the Wason task and Kish’s shotgun', () => {
    act(() => openLessons('confirmation'));
    const { host, unmount } = mount(<Lessons />);
    // the lesson's Test button, not a navigation entry that mentions testing
    expect(button(host, 'Test').closest('.lessons-body')).not.toBeNull();
    // 3, 6, 12 follows the rule but cannot falsify doubling
    click(button(host, 'Test'));
    const n = (i: number) =>
      host.querySelector(`input[aria-label="Number ${i}"]`) as HTMLInputElement;
    type(n(1), '1');
    type(n(2), '2');
    type(n(3), '3');
    click(button(host, 'Test'));
    type(n(1), '9');
    click(button(host, 'Test'));
    const items = [...host.querySelectorAll('.lesson-advice li')].map((li) => li.textContent);
    expect(items).toEqual([
      '3, 6, 12: yes, follows the rule',
      '1, 2, 3: yes, follows the rule',
      '9, 2, 3: no',
    ]);
    click(button(host, 'Show the rule'));
    // only 1, 2, 3 contradicted doubling; 9, 2, 3 got the "no" doubling predicts
    expect(host.textContent).toContain('Of your 3 tests, 1 showed that doubling is not the rule');
    // 1000 tests at .05: 50 expected
    expect(host.textContent).toContain(
      'Expected significant at .05: 50.0; chance of at least one: 1.0000',
    );
    unmount();
  });

  it('replication studies: the difference test, small telescopes, correlations, one study or two', () => {
    act(() => openLessons('replication'));
    const { host, unmount } = mount(<Lessons />);
    // Lakens's example: g = 0.5922, p = .048 for the difference, d33 = 0.399 rejected
    expect(host.textContent).toContain('Zdiff = 1.979, p = 0.048');
    expect(host.textContent).toContain('Q = 3.915');
    expect(host.textContent).toContain(
      'not replicated: not significant, and smaller than the original',
    );
    expect(host.textContent).toContain('here 0.399 for 30 per group');
    expect(host.textContent).toContain('95% interval ends at 0.277 and its 90% interval at 0.233');
    expect(host.textContent).toContain('so d33 is rejected');
    // a replication estimate of 0.2 leaves both tests non-significant
    const sliders = [...host.querySelectorAll<HTMLInputElement>('input[type="range"]')];
    type(sliders[2], '0.2');
    expect(host.textContent).toContain('inconclusive: neither test is significant');
    // Fisher's correlations
    expect(host.textContent).toContain('z = -1.256, p = 0.209; 90% power needs 131 per group');
    type(host.querySelector('input[aria-label="n₂"]') as HTMLInputElement, '2');
    expect(host.textContent).toContain('more than 3 pairs each');
    // d = 0.5, 80% power: 244 against 2 × 128 two-sided, 218 against 2 × 102 one-sided
    expect(host.textContent).toContain(
      'One study at 0.0025: 244 in total; two at 0.05: 2 × 128 = 256',
    );
    expect(host.textContent).toContain('the single study saves 12');
    const oneSided = host.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1];
    click(oneSided);
    expect(host.textContent).toContain(
      'One study at 0.0025: 218 in total; two at 0.05: 2 × 102 = 204',
    );
    expect(host.textContent).toContain('two studies save 14');
    expect(host.querySelectorAll('.lesson-curves path.curve')).toHaveLength(4);
    unmount();
  });

  it('FAIR data: repository advice and the file and column checks', () => {
    act(() => openLessons('fair'));
    const { host, unmount } = mount(<Lessons />);
    expect(host.querySelectorAll('.lesson-compare tbody tr')).toHaveLength(5);
    const report = () => host.querySelector('.lesson-report')!.textContent;
    expect(report()).toContain('Zenodo with a GitHub release');
    const boxes = [...host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    click(boxes[2]); // pseudonymised
    expect(report()).toContain(
      'PsychArchives, or DataverseNL, or a local institutional repository',
    );
    click(boxes[2]);
    click(boxes[0]); // point and click, no R
    expect(report()).toContain('ResearchBox, or PsychArchives');
    const advice = () =>
      [...host.querySelectorAll('.lesson-advice li')].map((li) => li.textContent);
    expect(advice()[0]).toBe('study-01_data.csv: fine');
    expect(advice()[1]).toContain('export spreadsheets to .csv');
    const files = host.querySelector('textarea[aria-label="File names"]') as HTMLTextAreaElement;
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
      set.call(files, 'study-2_data.txt');
      files.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(advice()[0]).toBe(
      'study-2_data.txt: use leading zeroes for numbered files (study-02, not study-2); store data as .csv rather than .txt',
    );
    // the header row: participant_id and SE1 pass the rules, "Self Esteem 2" does not
    expect(advice()).toContain('participant_id: fine');
    expect(advice()).toContain('Self Esteem 2: use only letters, digits and underscores');
    type(host.querySelector('input[aria-label="Header row"]') as HTMLInputElement, 'a,,b');
    expect(advice()).toContain('(empty): no column should be empty');
    unmount();
  });

  it('bias detection: statcheck, GRIM, the biased literatures and their analyses', () => {
    act(() => openLessons('bias'));
    const { host, unmount } = mount(<Lessons />);
    const formulas = () =>
      [...host.querySelectorAll('.lesson-formula')].map((f) => f.textContent ?? '');
    const has = (text: string) => formulas().some((f) => f.includes(text));
    const caption = (text: string) =>
      [...host.querySelectorAll('figcaption')].some((f) => f.textContent?.includes(text));
    // t(28) = 2.20: R 2 * pt(-2.2, 28) = 0.03623, and t in [2.195, 2.205] gives 0.0358 to 0.0366, so .03 is inconsistent
    expect(has('recomputed p = 0.0362 (from 0.0358 to 0.0366')).toBe(true);
    expect(has('— inconsistent')).toBe(true);
    // Festinger and Carlsmith: 20 per condition, means must be multiples of 0.05
    expect(has('impossible with these whole-number answers')).toBe(true);
    // four studies at 80% power: .8^4 = .410
    expect(has('= 0.410')).toBe(true);
    // Lakens's seed-5 literature: 100 studies, metafor RE 0.2667, PET 0.0034 [-0.081, 0.088], PEESE 0.157
    expect(caption('100 studies, 96 significant')).toBe(true);
    expect(host.textContent).toContain('0.267 [');
    expect(host.textContent).toContain('0.003 [-0.081, 0.088]');
    expect(host.textContent).toContain('0.157');
    // trimfill: 37 on the left, 0.2295; ODR 0.96 [0.89, 0.99] as prop.test
    expect(host.textContent).toContain('0.230, 37 filled on the left');
    expect(host.textContent).toContain('0.96 [0.89, 0.99]');
    // filled studies appear only when asked
    const funnel = host.querySelector('.lesson-funnel')!;
    expect(funnel.querySelectorAll('circle.imputed')).toHaveLength(0);
    click(
      [...host.querySelectorAll('label.check')]
        .find((l) => l.textContent?.includes('Trim'))!
        .querySelector('input')!,
    );
    expect(host.querySelector('.lesson-funnel')!.querySelectorAll('circle.imputed').length).toBe(
      37 + 1,
    );
    // the test-yourself set: 10 significant studies, PET cannot reject 0
    click(button(host, 'Lakens: test-yourself set (10)'));
    expect(caption('10 studies, 10 significant')).toBe(true);
    expect(caption('PET 0.08 [-0.27, 0.43], PEESE 0.23')).toBe(true);
    // the p-curve app (Lakens's screenshot): right skew p = .713, flatness p = .0124
    expect(host.textContent).toContain('right skew p = 0.713; flatness p = 0.012');
    // an own literature with d = 0.8 and 5% significant cannot be drawn in full, and says so
    click(button(host, 'Simulate your own'));
    const sliders = [...host.querySelectorAll<HTMLInputElement>('input[type="range"]')];
    const effect = sliders.find((s) => s.max === '0.8')!;
    const share = sliders.find((s) => s.min === '0.05' && s.max === '1')!;
    type(effect, '0.8');
    type(share, '0.05');
    expect(host.textContent).toMatch(/\d+ of the 100 studies could not be drawn/);
    unmount();
  });

  it('equivalence: TOST of the mood example, the presets, power and the small telescopes', () => {
    act(() => openLessons('equivalence'));
    const { host, unmount } = mount(<Lessons />);
    const formulas = () =>
      [...host.querySelectorAll('.lesson-formula')].map((f) => f.textContent ?? '');
    const has = (text: string) => formulas().some((f) => f.includes(text));
    const caption = (text: string) =>
      [...host.querySelectorAll('figcaption')].some((f) => f.textContent?.includes(text));
    // mood, 15 per group: 90% CI [-0.99, 0.35], inconclusive; Welch t = -0.81, p = .424
    expect(caption('Difference -0.32, 90% CI [-0.99, 0.35]')).toBe(true);
    expect(has('Inconclusive')).toBe(true);
    expect(host.textContent).toContain('-0.81');
    // 200 per group: different from zero, too small to matter
    click(button(host, 'Mood, 200 per group'));
    expect(caption('90% CI [-0.50, -0.14]')).toBe(true);
    expect(has('Statistically different from zero, but too small to matter.')).toBe(true);
    click(button(host, 'Minimum effect test'));
    expect(has('Minimum effect test significant')).toBe(true);
    // power: bounds ±0.5, δ = 0, SD 1, 90%: 87.3, so 88
    expect(caption('n = 87.3 per group, so 88')).toBe(true);
    // small telescopes, one sample of 20 at power .33: d = 0.358; a replication of 50 has 80.2% power (R: pt(qt(.05, 49), 49, ncp = -0.35775 * sqrt(50)) = 0.80225)
    expect(has('= 0.358; a replication of 50 has 80.2% power')).toBe(true);
    // critical d for 50 per group: 0.3969; three groups of 50: critical η²p 0.040
    expect(has('critical d = 0.397; for three groups of 50, critical η²p = 0.040')).toBe(true);
    unmount();
  });
});

describe('histogram axis and label', () => {
  it('puts round percent gridlines on the y-axis', () => {
    expect(percentTicks(57.5)).toEqual([20, 40]);
    expect(percentTicks(5.75)).toEqual([2, 4]);
    expect(percentTicks(3)).toEqual([1, 2, 3]);
    expect(percentTicks(115)).toEqual([50, 100]);
  });

  it('labels a towering bar, and no bar of a flat histogram', () => {
    expect(towering([12000, 1800, 900, 5300])).toBe(0);
    expect(towering([1000, 980, 1020, 1000])).toBe(-1);
    expect(towering([0, 0, 0])).toBe(-1);
  });

  it('draws the label with the bar’s share of all studies', () => {
    const counts = [10000, ...new Array<number>(19).fill(10000 / 19)];
    const m = mount(<Histogram counts={counts} title="t" xLabel="p" />);
    const label = m.host.querySelector('.bar-label');
    expect(label?.textContent).toBe('50.0% of studies: p 0–0.05');
    const ticks = [...m.host.querySelectorAll('.axis-label')].map((t) => t.textContent);
    expect(ticks).toContain('20%');
    expect(ticks).toContain('40%');
    expect(ticks).not.toContain('60%');
    expect(ticks).toContain('0.5');
    m.unmount();
  });
});

describe('curve axes', () => {
  it('runs a power axis to 1 when asked, whatever the curve reaches', () => {
    const curve = { label: 'power', x: [0, 0.45, 0.9], y: [0.05, 0.4, 0.7] };
    const ticks = (yMax?: number) => {
      const m = mount(
        <Curves series={[curve]} lo={0} hi={0.9} xLabel="d" yLabel="power" title="t" yMax={yMax} />,
      );
      const out = [...m.host.querySelectorAll('.axis-label')].map((t) => t.textContent);
      m.unmount();
      return out;
    };
    expect(ticks(1)).toContain('1');
    expect(ticks()).not.toContain('1');
  });

  it('sizes forest-plot squares by weight', () => {
    const m = mount(
      <Intervals
        rows={[
          { est: 0.3, lo: 0, hi: 0.6, weight: 1 },
          { est: 0.4, lo: 0, hi: 0.8, weight: 0.25 },
        ]}
        lo={-1}
        hi={1}
        xLabel="g"
        title="t"
        rowHeight={20}
      />,
    );
    const sides = [...m.host.querySelectorAll('rect.weight')].map((r) =>
      Number(r.getAttribute('width')),
    );
    // area proportional to weight: a quarter of the weight, half the side
    expect(sides[0]).toBeCloseTo(15, 5);
    expect(sides[1]).toBeCloseTo(7.5, 5);
    m.unmount();
  });

  it('runs the y-axis below 0 when asked, with ticks on both sides', () => {
    const curve = { label: 'z', x: [0, 0.5, 1], y: [-1.26, 0.61, 1.69] };
    const m = mount(
      <Curves series={[curve]} lo={0} hi={1} xLabel="t" yLabel="z" title="t" yMin={-2} />,
    );
    const labels = [...m.host.querySelectorAll('.axis-label')].map((t) => t.textContent);
    expect(labels).toContain('-1');
    expect(labels).toContain('1');
    // the lowest point (-1.26) sits inside the plot, above the axis line
    const axisY = Number(m.host.querySelector('line.axis')!.getAttribute('y1'));
    const first = m.host.querySelector('path.curve')!.getAttribute('d')!;
    expect(Number(first.split(',')[1].split('L')[0])).toBeLessThan(axisY);
    m.unmount();
  });

  it('makes room for long row labels when asked', () => {
    const m = mount(
      <Intervals
        rows={[{ label: 'Schneider 2023 (Int)', est: 48, lo: 0, hi: 48 }]}
        lo={0}
        hi={100}
        labelWidth={130}
        xLabel="%"
        title="t"
      />,
    );
    // the row starts at the label margin
    expect(Number(m.host.querySelector('line:not(.axis)')!.getAttribute('x1'))).toBeCloseTo(130, 5);
    m.unmount();
  });

  it('draws equivalence bounds as two lines over a shaded band', () => {
    const m = mount(
      <Intervals
        rows={[{ est: -0.32, lo: -0.99, hi: 0.35 }]}
        bounds={[-0.5, 0.5]}
        lo={-1}
        hi={1}
        xLabel="difference"
        title="t"
      />,
    );
    expect(m.host.querySelectorAll('line.bound')).toHaveLength(2);
    const band = m.host.querySelector('rect.band')!;
    // the band runs from −0.5 to 0.5: half of the plotting width (420 − 16 − 16)
    expect(Number(band.getAttribute('width'))).toBeCloseTo(194, 5);
    m.unmount();
  });

  it('draws a funnel with the non-significant triangle, regression lines and hollow imputed studies', () => {
    const m = mount(
      <Funnel
        points={[
          { yi: 0.4, se: 0.2 },
          { yi: 0.1, se: 0.05 },
          { yi: -0.2, se: 0.2, imputed: true },
        ]}
        estimate={{ value: 0.2, label: 'RE' }}
        lines={[{ label: 'PET', b0: 0, b1: 2, power: 1, pattern: 'solid' }]}
        title="t"
      />,
    );
    expect(m.host.querySelectorAll('svg[role="img"] circle')).toHaveLength(3);
    expect(m.host.querySelectorAll('circle.imputed')).toHaveLength(2); // the point and its legend key
    // standard error 0 at the top: the precise study sits above the imprecise ones
    const cy = [...m.host.querySelectorAll('svg[role="img"] circle')].map((c) =>
      Number(c.getAttribute('cy')),
    );
    expect(cy[1]).toBeLessThan(cy[0]);
    // the triangle's apex is at effect 0, SE 0, on the zero line
    const apex = m.host.querySelector('polygon.nonsig')!.getAttribute('points')!.split(' ')[0];
    expect(Number(apex.split(',')[0])).toBeCloseTo(
      Number(m.host.querySelector('line.zero')!.getAttribute('x1')),
      5,
    );
    // PET: effect 0 at SE 0, so the line starts at the apex
    const d = m.host.querySelector('path.curve')!.getAttribute('d')!;
    expect(d.startsWith(`M${Number(apex.split(',')[0]).toFixed(1)}`)).toBe(true);
    expect(m.host.textContent).toContain('Imputed by trim-and-fill');
    m.unmount();
  });

  it('puts round ticks on both axes', () => {
    expect(rangeTicks(0, 1)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(rangeTicks(-0.891, 1.839)).toEqual([-0.5, 0, 0.5, 1, 1.5]);
    expect(niceTicks(0.302)).toEqual([0.1, 0.2, 0.3]);
    expect(niceTicks(1)).toEqual([0.5, 1]);
    expect(niceTicks(0)).toEqual([]);
  });
});
