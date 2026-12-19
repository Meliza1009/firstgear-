import { expect, it } from 'vitest';
import { attemptBody, completionBody, readinessQuery } from '../../src/modules/training/schemas.js';
import { gradeAnswers, readinessStatus } from '../../src/modules/training/service.js';

it('U7 compares the latest result with the configured pass mark and keeps missing scores separate', () => {
  expect(readinessStatus(80, 80)).toBe('ready');
  expect(readinessStatus(79.99, 80)).toBe('not_ready');
  expect(readinessStatus(0, 80)).toBe('not_ready');
  expect(readinessStatus(null, 80)).toBe('not_assessed');
  expect(readinessStatus(80, 85)).toBe('not_ready');
});

it('accepts only whole minutes from 0 to 240 and unique skill ratings from 1 to 3', () => {
  const rating = { skillId: 1, rating: 3 };
  const valid = (actualMinutes: number, ratings = [rating]) =>
    completionBody.safeParse({ actualMinutes, note: '', ratings }).success;
  expect(valid(0, [])).toBe(true);
  expect(valid(240)).toBe(true);
  for (const minutes of [-1, 241, 1.5]) expect(valid(minutes)).toBe(false);
  expect(valid(45, [rating, rating])).toBe(false);
  expect(valid(45, [{ ...rating, rating: 4 }])).toBe(false);
});

it('rejects repeated questions, client-supplied scores and reversed readiness dates', () => {
  const answer = { questionId: 1, option: 0 };
  expect(attemptBody.safeParse({ answers: [answer, answer] }).success).toBe(false);
  expect(attemptBody.safeParse({ answers: [answer], score: 1 }).success).toBe(false);
  expect(readinessQuery.safeParse({ from: '2026-12-23', to: '2026-12-22' }).success).toBe(false);
});

it('grades by question id, preserves answer order and rejects incomplete or invalid answers', () => {
  const keys = [
    { id: 1, correct_option: 0, option_count: 2 },
    { id: 2, correct_option: 1, option_count: 3 },
  ];
  const answers = [{ questionId: 2, option: 1 }, { questionId: 1, option: 1 }];
  expect(gradeAnswers(answers, keys, 2)).toEqual({
    score: 1, total: 2, results: [
      { questionId: 2, chosen: 1, correctOption: 1 },
      { questionId: 1, chosen: 1, correctOption: 0 },
    ],
  });
  expect(() => gradeAnswers(answers, keys, 3)).toThrow();
  expect(() => gradeAnswers([answers[0], { questionId: 1, option: 2 }], keys, 2)).toThrow();
  expect(() => gradeAnswers([answers[0], { questionId: 8, option: 0 }], keys, 2)).toThrow();
});
