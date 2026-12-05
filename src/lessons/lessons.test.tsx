// @vitest-environment happy-dom
// The lessons (Lessons.tsx): opened from the Help menu, lesson 1's table recomputes as the reader edits it, the
// exercises check answers, lesson 2's sliders move what the model implies, and Escape closes the panel. The
// statistical-inference track: its own menu entry, the p-value computed by hand, the questions, the 200 studies and
// optional stopping with Pocock's correction (the numbers themselves: inference.test.ts).

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { HelpMenu } from '../components/tour/TourEntry';
import { LESSONS, Lessons, TRACKS } from './Lessons';
import { closeLessons, openLessons, useLessons } from './store';
import { Histogram, percentTicks, towering } from './widgets';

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
const button = (host: HTMLElement, text: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!;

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
    click(button(host, 'Variance and covariance'));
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
