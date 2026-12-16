// The request ps_ggplot reads: coordinates rounded so the script stays readable, but never so far
// that points the chart tells apart are merged.

import { describe, expect, it } from 'vitest';
import { DEFAULT_CHART_STYLE } from './chartStyle';
import { ggplotRequest, type FigureSpec, type GgLayer } from './ggplot';

const spec = (layers: GgLayer[], log = false): FigureSpec => ({
  title: 't',
  x: { title: 'x', ...(log ? { log: true } : {}) },
  y: { title: 'y' },
  layers,
  width: 600,
  height: 400,
});
const coords = (s: FigureSpec, k: 'x' | 'y' | 'ymin' | 'ymax') =>
  (ggplotRequest(s, DEFAULT_CHART_STYLE, 'pdf').layers[0] as Record<string, unknown>)[k];

describe('ggplot coordinates', () => {
  it('keep apart values of large magnitude and small range (rounded to the axis range)', () => {
    // Unix times a minute apart: six digits of the value would put all at 1.70000e9
    const x = [1700000000, 1700000060, 1700000120];
    const s = spec([{ geom: 'point', color: '#000', x, y: [0.123456789, 0.5, 0.987654321] }]);
    expect(coords(s, 'x')).toEqual(x);
    // y spans 0.86: six digits of that range (units of 1e-6)
    expect(coords(s, 'y')).toEqual([0.123457, 0.5, 0.987654]);
  });

  it('share one range per axis across layers and their x/y keys', () => {
    // a ribbon (ymin, ymax) beside a line (y): one y range, 999999.25 to 1000002.75
    const s = spec([
      {
        geom: 'ribbon',
        color: '#000',
        x: [1, 2],
        ymin: [999999.25, 1000000],
        ymax: [1000002, 1000002.75],
      },
      { geom: 'line', color: '#000', x: [1, 2], y: [1000000.5, 1000001] },
    ]);
    const [ribbon, line] = ggplotRequest(s, DEFAULT_CHART_STYLE, 'pdf').layers as Record<
      string,
      unknown
    >[];
    expect(ribbon.ymin).toEqual([999999.25, 1000000]);
    expect(ribbon.ymax).toEqual([1000002, 1000002.75]);
    expect(line.y).toEqual([1000000.5, 1000001]);
  });

  it('keep six digits of each value on a log axis, and leave missing values missing', () => {
    const s = spec(
      [{ geom: 'point', color: '#000', x: [0.0512345678, 100000], y: [1, null] }],
      true,
    );
    expect(coords(s, 'x')).toEqual([0.0512346, 100000]);
    expect(coords(s, 'y')).toEqual([1, null]);
  });
});
