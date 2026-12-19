import { z } from 'zod';
import { id, idParams, text } from '../../lib/validation.js';

export const completionBody = z.strictObject({
  actualMinutes: z.int().min(0).max(240),
  note: text,
  ratings: z.array(z.strictObject({
    skillId: id,
    rating: z.int().min(1).max(3),
  })).refine(items => new Set(items.map(item => item.skillId)).size === items.length,
    'Rate each skill only once.'),
});

export const sessionBody = z.strictObject({
  kind: z.enum(['simulator', 'theory', 'road_signs']),
  attendedOn: z.iso.date(),
});

export const attemptBody = z.strictObject({
  answers: z.array(z.strictObject({
    questionId: id,
    option: z.int().nonnegative(),
  })).min(1).max(32767).refine(items => new Set(items.map(item => item.questionId)).size === items.length,
    'Answer each question only once.'),
});

export const attemptsQuery = z.strictObject({ learnerId: idParams.shape.id.optional() });

export const readinessQuery = z.strictObject({
  from: z.iso.date(),
  to: z.iso.date(),
}).refine(range => range.from <= range.to, { path: ['to'], message: 'Choose an end date on or after the start date.' });

export type Completion = z.infer<typeof completionBody>;
export type Session = z.infer<typeof sessionBody>;
export type Attempt = z.infer<typeof attemptBody>;
export type ReadinessRange = z.infer<typeof readinessQuery>;
