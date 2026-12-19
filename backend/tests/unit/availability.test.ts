import { describe, expect, it } from 'vitest';
import {
  defaultHours, freeSlots, isLateCancellation, slotError, type SlotData,
} from '../../src/modules/scheduling/availability.js';

const at = (time: string) => new Date(`2026-12-21T${time}+05:30`);
const day = at('00:00');

function schedule(): SlotData {
  return {
    hours: defaultHours,
    instructors: [{
      id: 1, isActive: true, isWoman: true, worksMorning: true, worksEvening: true, blocks: [],
    }],
    vehicles: [{ id: 7, isActive: true, vehicleType: 'car', blocks: [] }],
  };
}

describe('U1 · Pune lesson slots', () => {
  it.each([[30, '19:30'], [45, '19:15'], [60, '19:00']] as const)(
    'fits a %i-minute lesson entirely within school hours', (minutes, last) => {
      const slots = freeSlots(day, minutes, 'car', false, schedule(), day);
      expect(slots[0]).toEqual(at('06:00'));
      expect(slots.at(-1)).toEqual(at(last));
      expect(slots.every(start => slotError(day, start, minutes, defaultHours, day) === null)).toBe(true);
    },
  );

  it('rejects past, current, off-grid and overrun starts when booking directly', () => {
    for (const time of ['05:45', '06:01', '06:15:01', '19:30', '23:45']) {
      expect(slotError(day, at(time), 45, defaultHours, day)).toBe('OUTSIDE_HOURS');
    }
    const now = at('07:15');
    expect(slotError(day, at('07:00'), 45, defaultHours, now)).toBe('IN_THE_PAST');
    expect(slotError(day, now, 45, defaultHours, now)).toBe('IN_THE_PAST');
    expect(freeSlots(day, 45, 'car', false, schedule(), now)[0]).toEqual(at('07:30'));
  });

  it('requires one instructor who can teach the full lesson across a shift change', () => {
    const data = schedule();
    const slots = () => freeSlots(day, 45, 'car', false, data, day);
    expect(slots()).toContainEqual(at('12:30'));
    data.instructors[0].worksEvening = false;
    expect(slots().at(-1)).toEqual(at('12:15'));
    data.instructors.push({ ...data.instructors[0], id: 2, worksMorning: false, worksEvening: true });
    expect(slots()).not.toContainEqual(at('12:30'));
    expect(slots()).toContainEqual(at('13:00'));
  });

  it('checks woman preference, activity, vehicle type and half-open absence boundaries', () => {
    const data = schedule();
    data.instructors.push({ ...data.instructors[0], id: 2, isWoman: false });
    data.instructors[0].blocks = [{ startsAt: at('07:00'), endsAt: at('08:00') }];
    const slots = () => freeSlots(day, 45, 'car', true, data, day);
    expect(slots()).toContainEqual(at('06:15'));
    expect(slots()).not.toContainEqual(at('06:30'));
    expect(slots()).toContainEqual(at('08:00'));
    expect(freeSlots(day, 45, 'car', false, data, day)).toContainEqual(at('07:00'));
    expect(freeSlots(day, 30, 'scooter', false, data, day)).toEqual([]);
    data.vehicles[0].isActive = false;
    expect(slots()).toEqual([]);
    data.vehicles[0].isActive = true;
    data.instructors[0].isActive = false;
    expect(slots()).toEqual([]);
  });

  it('offers a car for the whole final insured day and excludes it on the next Pune day', () => {
    const data = schedule();
    data.vehicles[0].insuranceExpiresOn = '2026-12-21';
    expect(freeSlots(day, 45, 'car', false, data, day)).toContainEqual(at('19:15'));
    data.vehicles[0].insuranceExpiresOn = '2026-12-20';
    expect(freeSlots(day, 45, 'car', false, data, day)).toEqual([]);
  });

  it('applies travel margins to both resource reservations but not to the learner', () => {
    const data = schedule();
    data.instructors[0].blocks = [{ startsAt: at('06:45'), endsAt: at('08:00'), reservation: true }];
    data.vehicles[0].blocks = [{ startsAt: at('09:00'), endsAt: at('09:45'), reservation: true }];
    const pickup = () => freeSlots(day, 45, 'car', false, data, day, 15);
    expect(pickup()).not.toContainEqual(at('08:00'));
    expect(pickup()).not.toContainEqual(at('08:15'));
    expect(pickup()).not.toContainEqual(at('09:45'));
    expect(pickup()).toContainEqual(at('10:00'));
    data.learnerBlocks = [{ startsAt: at('09:30'), endsAt: at('10:15') }];
    expect(pickup()).not.toContainEqual(at('10:00'));
    expect(pickup()).toContainEqual(at('10:15'));
  });

  it('honours a finite vehicle reservation and an open breakdown', () => {
    const data = schedule();
    data.vehicles[0].blocks = [
      { startsAt: at('07:00'), endsAt: at('07:45') },
      { startsAt: at('09:00'), endsAt: null },
    ];
    const slots = freeSlots(day, 45, 'car', false, data, day);
    expect(slots).toEqual(['06:00', '06:15', '07:45', '08:00', '08:15'].map(at));
  });
});

it('U2 · only a learner cancellation strictly inside three hours counts', () => {
  const lesson = at('10:00');
  expect(isLateCancellation('learner', lesson, at('07:00'))).toBe(false);
  expect(isLateCancellation('learner', lesson, at('07:01'))).toBe(true);
  expect(isLateCancellation('office', lesson, at('09:59'))).toBe(false);
  expect(isLateCancellation('owner', lesson, at('09:59'))).toBe(false);
  expect(isLateCancellation('learner', lesson, at('09:59'), 3, true)).toBe(false);
});
