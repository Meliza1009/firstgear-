import { z } from 'zod';
import { id, text, vehicleType } from '../../lib/validation.js';

export const licenceSchema = z.strictObject({
  vehicleType,
  licenceNumber: text.optional(),
  issuedOn: z.iso.date(),
});

export const testTimeSchema = z.strictObject({
  startsAt: z.iso.datetime({ offset: true }).transform(value => new Date(value)),
});

export const moveSchema = testTimeSchema.extend({ vehicleId: id.optional() });
export const bookingSchema = moveSchema.extend({ enrolmentId: id });
export const outcomeSchema = z.strictObject({ outcome: z.enum(['passed', 'failed']) });

export const reviewSchema = z.strictObject({
  enrolmentId: id,
  rating: z.int().min(1).max(5),
  comment: text.optional(),
});

export type Licence = z.infer<typeof licenceSchema>;
export type Booking = z.infer<typeof bookingSchema>;
export type Move = z.infer<typeof moveSchema> & { testId: number };
export type Outcome = z.infer<typeof outcomeSchema>['outcome'];
export type Review = z.infer<typeof reviewSchema>;
