import { describe, it, expect } from 'vitest';
import { qrLayout, cellAt, validSize, A4, MIN_MM, MAX_MM } from '../qr-layout.js';

describe('qrLayout', () => {
  it('fits 12 codes of 5 cm on a page', () => {
    const l = qrLayout(50);
    expect([l.cols, l.rows, l.per]).toEqual([3, 4, 12]);
  });
  it('keeps every label on the page at every size', () => {
    for (let mm = MIN_MM; mm <= MAX_MM; mm++) {
      const l = qrLayout(mm), last = cellAt(l, l.per - 1);
      expect(last.x + l.cw).toBeLessThanOrEqual(A4.w);
      expect(last.y + l.ch).toBeLessThanOrEqual(A4.h);
    }
  });
  it('takes width and height separately', () => {
    const l = qrLayout(30, 60);
    expect([l.cw, l.ch]).toEqual([40, 78]);
  });
  it('refuses sizes outside the limits', () => {
    expect([validSize(19), validSize(20), validSize(180), validSize(181), validSize(NaN)]).toEqual([false, true, true, false, false]);
  });
});
