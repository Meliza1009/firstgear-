import { z } from 'zod';
import { text as trimmedText } from '../../lib/validation.js';

const amount = z.int().nonnegative().max(2147483647);
const id = amount.positive();
const text = trimmedText.min(1);
const instant = z.iso.datetime({ offset: true }).transform(value => new Date(value));

export const byId = z.object({ id: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(id) });
export const vehicle = z.strictObject({
  label: text,
  plate: text.toUpperCase(),
  vehicleType: z.enum(['car', 'scooter']),
  nextServiceDueOn: z.iso.date().nullable().optional(),
  insuranceExpiresOn: z.iso.date().nullable().optional(),
  isActive: z.boolean().optional(),
});
export const vehicleChange = vehicle.partial().refine(data => Object.keys(data).length > 0, 'Choose a field to change.');
export type Vehicle = z.infer<typeof vehicle>;

export const paper = z.strictObject({ title: text, expiresOn: z.iso.date().optional() });
export const upload = z.strictObject({ filename: text.regex(/^[^/\\\x00-\x1f]+$/) });
export const service = z.strictObject({
  serviceDate: z.iso.date(), description: text, costPaise: amount, nextServiceDueOn: z.iso.date().optional(),
});
export const fuel = z.strictObject({ fuelDate: z.iso.date(), costPaise: amount.positive(), note: trimmedText.optional() });
export const breakdown = z.strictObject({ note: trimmedText.optional() });
export const garage = breakdown.extend({ startsAt: instant, endsAt: instant })
  .refine(value => value.startsAt < value.endsAt, { path: ['endsAt'], message: 'Choose a later end time.' });
export const fine = z.strictObject({
  vehicleId: id, offenceAt: instant, description: text, amountPaise: amount.positive(),
});
export const assignment = z.strictObject({ instructorId: id.optional(), learnerId: id.optional() })
  .refine(value => value.instructorId || value.learnerId,
    { path: ['instructorId'], message: 'Choose an instructor or a learner.' });

export type Paper = z.infer<typeof paper>;
export type Service = z.infer<typeof service>;
export type Fuel = z.infer<typeof fuel>;
export type Fine = z.infer<typeof fine>;
export type Assignment = z.infer<typeof assignment>;
