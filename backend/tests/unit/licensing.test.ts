import { describe, expect, it } from 'vitest';
import { istDate } from '../../src/lib/time.js';
import { checkTestDate, flags, rankCars, retestDates, selectCar, stage } from '../../src/modules/licensing/policy.js';
import { bookingSchema } from '../../src/modules/licensing/schemas.js';

const licence = { earliestTestOn: '2026-09-30', expiresOn: '2027-02-28' };
const documents = ['id_proof', 'address_proof', 'photo'];
const pending = { documents: [], llTestOn: null, earliestTestOn: null, expiresOn: null, outcome: null };
const issued = { ...pending, ...licence };

describe('Driving test rules', () => {
  it('uses the Pune date and includes the first eligible and last valid days', () => {
    const testDate = (startsAt: string) => {
      const input = bookingSchema.parse({ enrolmentId: 1, startsAt });
      checkTestDate(licence, istDate(input.startsAt));
    };
    expect(() => testDate('2026-09-29T18:29:59Z')).toThrowError(expect.objectContaining({
      status: 409, code: 'TEST_TOO_EARLY', details: { earliestTestOn: '2026-09-30' },
    }));
    testDate('2026-09-29T18:30:00Z');
    testDate('2027-02-28T23:59:59+05:30');
    expect(() => testDate('2027-03-01T00:00:00+05:30')).toThrowError(expect.objectContaining({
      status: 409, code: 'LICENCE_EXPIRED', details: { expiresOn: '2027-02-28' },
    }));
    expect(() => checkTestDate(undefined, '2026-09-30')).toThrowError(expect.objectContaining({ code: 'NO_LICENCE' }));
    expect(bookingSchema.safeParse({ enrolmentId: 1, startsAt: '2026-09-30T00:00:00' }).success).toBe(false);
  });

  it('prioritises outcomes and open bookings over dates and documents', () => {
    const today = '2026-09-01';
    expect(stage(pending, today)).toBe('Documents pending');
    expect(stage({ ...pending, documents }, today)).toBe('Documents collected');
    expect(stage({ ...pending, documents, llTestOn: today }, today)).toBe("Learner's licence test scheduled");
    expect(stage(issued, today)).toBe('Waiting (30 days)');
    expect(stage(issued, licence.earliestTestOn)).toBe('Eligible for test');
    expect(stage(issued, licence.expiresOn)).toBe('Eligible for test');
    expect(stage(issued, '2027-03-01')).toBe('Licence expired');
    expect(stage({ ...issued, outcome: 'scheduled' }, today)).toBe('Test booked');
    expect(stage({ ...issued, outcome: 'failed' }, '2027-03-01')).toBe('Failed, needs new test date');
    expect(stage({ ...issued, outcome: 'passed' }, '2027-03-01')).toBe('Passed');
  });

  it('flags only unpassed licences within the reminder window', () => {
    expect(flags(null, 30, false)).toEqual([]);
    expect(flags(-1, 30, false)).toEqual([]);
    expect(flags(0, 30, false)).toEqual(['LICENCE_EXPIRING']);
    expect(flags(30, 30, false)).toEqual(['LICENCE_EXPIRING']);
    expect(flags(31, 30, false)).toEqual([]);
    expect(flags(0, 30, true)).toEqual([]);
  });

  it('shows both retest dates even when no valid day remains', () => {
    expect(retestDates(licence, '2026-09-01').earliestRetestOn).toBe(licence.earliestTestOn);
    expect(retestDates(licence, licence.expiresOn)).toEqual({
      earliestRetestOn: '2027-03-01', licenceExpiresOn: '2027-02-28',
    });
  });

  it('preserves the practice ranking on a conflict and accepts an explicit available alternative', () => {
    const favourite = { vehicleId: 4, label: 'Car 4', practiceMinutes: 90, free: true };
    const spare = { vehicleId: 3, label: 'Car 3', practiceMinutes: 45, free: true };
    const tied = { vehicleId: 7, label: 'Car 7', practiceMinutes: 90, free: true };
    const candidates = rankCars([spare, tied, favourite]);
    expect(candidates).toEqual([favourite, tied, spare]);
    expect(selectCar(candidates)).toBe(4);
    const ranked = rankCars([spare, { ...favourite, free: false }]);
    expect(() => selectCar(ranked)).toThrowError(expect.objectContaining({
      status: 409, code: 'VEHICLE_UNAVAILABLE', details: { alternatives: ranked },
    }));
    expect(selectCar(ranked, 3)).toBe(3);
    expect(() => selectCar(ranked, 9)).toThrowError(expect.objectContaining({ code: 'VEHICLE_UNAVAILABLE' }));
  });
});
