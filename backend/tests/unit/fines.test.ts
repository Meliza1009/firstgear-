import { expect, it } from 'vitest';
import { traceFine } from '../../src/modules/fleet/fines.js';

const at = (time: string) => new Date(`2026-12-21T${time}:00+05:30`);
const first = {
  lessonId: 1, instructorId: 4, instructorName: 'First instructor', learnerId: 6, learnerName: 'First learner',
  startsAt: at('07:00'), endsAt: at('07:45'),
};
const next = { ...first, lessonId: 2, startsAt: at('08:00'), endsAt: at('08:45') };

it('U6 traces both people during a lesson and switches at the exact boundary', () => {
  expect(traceFine(at('07:05'), [first], [])).toMatchObject({ lessonId: 1, instructorId: 4, learnerId: 6 });
  const adjacent = { ...next, startsAt: first.endsAt };
  expect(traceFine(first.endsAt, [first, adjacent], []).lessonId).toBe(2);
});

it('U6 leaves an ending instant and a gap unassigned and gives the neighbouring lessons', () => {
  for (const offence of [at('07:45'), at('07:52')]) {
    expect(traceFine(offence, [next, first], [])).toEqual({
      instructorId: null, learnerId: null, lessonId: null, drivingTestId: null, before: first, after: next,
    });
  }
  expect(traceFine(at('10:00'), [], [])).toMatchObject({ before: null, after: null, learnerId: null });
});

it('U6 links only the learner on a driving test', () => {
  const test = { drivingTestId: 3, learnerId: 7, startsAt: at('09:00'), endsAt: at('11:00') };
  expect(traceFine(test.startsAt, [first], [test])).toMatchObject({
    drivingTestId: 3, instructorId: null, learnerId: 7, lessonId: null,
  });
  expect(traceFine(test.endsAt, [], [test]).learnerId).toBeNull();
});
