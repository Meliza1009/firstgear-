import { expect, it } from 'vitest';
import { traceFine } from '../../src/modules/fleet/fines.js';

const at = (time: string) => new Date(`2026-12-21T${time}:00+05:30`);
const first = {
  lessonId: 1, instructorId: 4, instructorName: 'First instructor', learnerId: 6, learnerName: 'First learner',
  startsAt: at('07:00'), endsAt: at('07:45'),
};
const next = { ...first, lessonId: 2, instructorId: 5, instructorName: 'Second instructor', startsAt: at('08:00'), endsAt: at('08:45') };

it('U6 traces both people during a lesson and switches at the exact boundary', () => {
  expect(traceFine(at('07:05'), [first], [])).toMatchObject({ basis: 'lesson', lessonId: 1, instructorId: 4, learnerId: 6 });
  const adjacent = { ...next, startsAt: first.endsAt };
  expect(traceFine(first.endsAt, [first, adjacent], [])).toMatchObject({
    basis: 'lesson', lessonId: 2, instructorId: 5, before: null, after: null,
  });
});

it('U6 assigns a gap to the previous instructor and keeps both neighbouring lessons', () => {
  for (const offence of [at('07:45'), at('07:52')]) {
    expect(traceFine(offence, [next, first], [])).toEqual({
      basis: 'between_lessons', instructorId: 4, learnerId: null, lessonId: null, drivingTestId: null,
      before: first, after: next,
    });
  }
  expect(traceFine(at('06:00'), [next, first], [])).toMatchObject({
    basis: 'between_lessons', instructorId: 4, learnerId: null, before: null, after: first,
  });
  expect(traceFine(at('10:00'), [next, first], [])).toMatchObject({
    basis: 'between_lessons', instructorId: 5, learnerId: null, before: next, after: null,
  });
});

it('U6 leaves a fine unassigned when the vehicle has no lessons that Pune day', () => {
  const yesterday = {
    ...first, startsAt: new Date('2026-12-20T17:30:00Z'), endsAt: new Date('2026-12-20T18:15:00Z'),
  };
  const tomorrow = {
    ...next, startsAt: new Date('2026-12-21T18:30:00Z'), endsAt: new Date('2026-12-21T19:15:00Z'),
  };
  for (const time of ['00:01', '23:59']) {
    const result = traceFine(at(time), [yesterday, tomorrow], []);
    expect(result.basis).toBeUndefined();
    expect(result).toMatchObject({ before: null, after: null, learnerId: null, instructorId: null });
  }
});

it('U6 links only the learner on a driving test', () => {
  const test = { drivingTestId: 3, learnerId: 7, startsAt: at('09:00'), endsAt: at('11:00') };
  expect(traceFine(test.startsAt, [first], [test])).toMatchObject({
    basis: 'test', drivingTestId: 3, instructorId: null, learnerId: 7, lessonId: null, before: null, after: null,
  });
  expect(traceFine(test.endsAt, [], [test]).learnerId).toBeNull();
});
