import { expect, it } from 'vitest';
import { bottleneckText } from './nca';

it('writes bottleneck values as NCA does', () => {
  expect(bottleneckText(0)).toBe('NN');
  expect(bottleneckText(-12.3)).toBe('NN');
  expect(bottleneckText(38.356)).toBe('38.4');
  expect(bottleneckText(100)).toBe('100.0');
  expect(bottleneckText(101)).toBe('NA');
  expect(bottleneckText(null)).toBe('NA');
});

it('writes numbers as R’s sprintf: exact halves to the even digit', async () => {
  const { printfFixed, bottleneckText: text } = await import('./nca');
  expect(printfFixed(31.25, 1)).toBe('31.2');
  expect(printfFixed(31.35, 1)).toBe((31.35).toFixed(1));
  expect(printfFixed(81.25, 1)).toBe('81.2');
  expect(printfFixed(0.15, 1)).toBe('0.1');
  expect(printfFixed(2.5, 0)).toBe('2');
  expect(printfFixed(3.5, 0)).toBe('4');
  expect(printfFixed(-31.25, 1)).toBe('-31.2');
  expect(printfFixed(18.53, 3)).toBe('18.530');
  expect(text(31.25, 'percentile')).toBe('31.2');
  expect(text('NN', 'actual')).toBe('NN');
  expect(text(0.0004, 'actual')).toBe('0.000');
  expect(text(-12.5, 'actual')).toBe('-12.500');
});
