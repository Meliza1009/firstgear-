import { afterEach, expect, it, vi } from 'vitest';
import { clock } from '../../src/clock.js';
import { addDays, clockToMinutes, instantFromIst, isoIst, istDate, istMinutes, overlaps } from '../../src/lib/time.js';

afterEach(() => {
  clock.setTestNow(null);
  clock.setOffsetSeconds(0);
  vi.useRealTimers();
});

it('U5 uses the Pune date at 00:30 even when UTC is still yesterday', () => {
  const moment = new Date('2026-12-20T19:00:00Z');
  expect(istDate(moment)).toBe('2026-12-21');
  expect(istMinutes(moment)).toBe(30);
  expect(instantFromIst('2026-12-21', 30)).toEqual(moment);
  expect(isoIst(moment)).toBe('2026-12-21T00:30:00+05:30');
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  expect(clockToMinutes('06:00')).toBe(360);
});

it('keeps touching appointments separate', () => {
  const at = (minutes: number) => instantFromIst('2026-12-21', minutes);
  expect(overlaps(at(420), at(465), at(465), at(510))).toBe(false);
  expect(overlaps(at(420), at(465), at(464), at(510))).toBe(true);
});

it('applies the demo offset once and allows a frozen test clock', () => {
  vi.useFakeTimers().setSystemTime(0);
  clock.setOffsetSeconds(60);
  expect(clock.now().getTime()).toBe(60_000);
  clock.setTestNow(new Date(0));
  expect(clock.now().getTime()).toBe(0);
});
