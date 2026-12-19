import { describe, expect, it } from 'vitest';
import { lessonPayPaise, splitInclusive } from '../../src/lib/money.js';

describe('U3 inclusive GST in whole paise', () => {
  it.each([
    [350000, 296610, 53390],
    [750000, 635593, 114407],
    [1050000, 889831, 160169],
    [70000, 59322, 10678],
    [45000, 38136, 6864],
  ])('splits %i paise into the documented school fee and GST', (gross, taxable, gst) => {
    const result = splitInclusive(gross, 1800);
    expect(result).toEqual({ taxablePaise: taxable, gstPaise: gst });
    expect(result.taxablePaise + result.gstPaise).toBe(gross);
  });
});

describe('U4 instructor pay', () => {
  it('rounds each completed lesson separately', () => {
    const oneMinutePay = lessonPayPaise(1, 100);
    expect(oneMinutePay).toBe(2);
    expect(oneMinutePay + oneMinutePay).toBe(4);
    expect(lessonPayPaise(2, 100)).toBe(3);
  });

  it('pays zero when no minutes were taught', () => {
    expect(lessonPayPaise(0, 30000)).toBe(0);
  });
});
