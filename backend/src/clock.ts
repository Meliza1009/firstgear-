import { config } from './config.js';

let offsetMs = 0;
let fixedMs: number | undefined;

export const clock = {
  now(): Date {
    return new Date(fixedMs ?? Date.now() + offsetMs);
  },
  setOffsetSeconds(seconds: number) {
    if (!Number.isSafeInteger(seconds)) throw new RangeError('Invalid clock offset.');
    offsetMs = seconds * 1000;
  },
  setTestNow(date: Date | null) {
    if (!config.isTest) throw new Error('Only tests may freeze the clock.');
    fixedMs = date?.getTime();
  },
};
