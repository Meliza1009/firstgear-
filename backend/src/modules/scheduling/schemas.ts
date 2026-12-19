import { z } from 'zod';
import { text } from '../../lib/validation.js';

const id = z.int().positive().max(2147483647);
const queryId = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(id);
const date = z.iso.date();
const queryBoolean = z.enum(['true', 'false']).transform(value => value === 'true');
const instant = z.iso.datetime({ offset: true }).transform(value => new Date(value));
export const byId = z.object({ id: queryId });
export const availabilityQuery = z.strictObject({
  date, enrolmentId: queryId.optional(), lessonId: queryId.optional(), vehicleType: z.enum(['car', 'scooter']).optional(),
  enquiryId: queryId.optional(), womanInstructor: queryBoolean.optional(), pickup: queryBoolean.optional(),
}).refine(input => [input.lessonId, input.enrolmentId, input.vehicleType].filter(Boolean).length === 1
  && (!!input.vehicleType || (input.womanInstructor === undefined && input.enquiryId === undefined)),
  { path: ['enrolmentId'], message: 'Choose a lesson, an enrolment or a vehicle type.' });
export const booking = z.strictObject({
  enrolmentId: id, startsAt: instant, pickup: z.boolean().optional(), confirmExtra: z.boolean().optional(),
});
export const trial = z.strictObject({
  startsAt: instant, womanInstructor: z.boolean().optional(), pickup: z.boolean().optional(),
  pickupAddress: text.optional(),
});
export const move = z.strictObject({ startsAt: instant });
export const listQuery = z.strictObject({
  from: date.optional(), to: date.optional(), learnerId: queryId.optional(), instructorId: queryId.optional(),
}).refine(v => !v.from || !v.to || v.from <= v.to, { path: ['to'], message: 'Choose a date on or after the start.' });
export const calendarQuery = z.strictObject({ date });
export const absence = z.strictObject({ startsAt: instant, endsAt: instant, reason: text.optional() })
  .refine(v => v.startsAt < v.endsAt, { path: ['endsAt'], message: 'Choose a later end time.' });
export const absenceIds = z.object({ id: queryId, absenceId: queryId });
