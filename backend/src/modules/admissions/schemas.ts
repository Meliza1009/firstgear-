import { z } from 'zod';
import { clock } from '../../clock.js';
import { istDate } from '../../lib/time.js';
import { id, text, vehicleType } from '../../lib/validation.js';

const required = text.min(1);
const email = text.toLowerCase().pipe(z.email());
const dateOfBirth = z.iso.date().refine(value => value <= istDate(clock.now()),
  'The date of birth cannot be in the future.');
const contact = z.strictObject({
  fullName: required, phone: required, email: email.optional(),
  dateOfBirth: dateOfBirth.optional(), address: text.optional(),
});

export const editLearner = contact.partial().refine(
  value => Object.keys(value).length > 0, 'Choose a field to change.',
);
export const search = z.strictObject({ q: text.min(2) });

export const enquiry = z.strictObject({
  source: z.enum(['call', 'walk_in', 'whatsapp']),
  learnerId: id.optional(), learner: contact.optional(),
  vehicleType, courseId: id.optional(),
  hasLearnerLicence: z.boolean(), wantsTrial: z.boolean(),
  followUpOn: z.iso.date().optional(),
  pickupAddress: text.optional(), pickupTimeNote: text.optional(),
  enquirerName: text.optional(), enquirerPhone: text.optional(), notes: text.optional(),
}).refine(value => Boolean(value.learnerId) !== Boolean(value.learner), {
  path: ['learner'], message: 'Select an existing learner or enter a new one.',
});

export const enquiryFilter = z.strictObject({
  status: z.enum(['open', 'trial_booked', 'enrolled', 'closed']).optional(),
});
export const editEnquiry = z.strictObject({
  status: z.literal('closed').optional(), notes: text.optional(), followUpOn: z.iso.date().optional(),
}).refine(value => Object.keys(value).length > 0, 'Choose a field to change.');

export const enrol = z.strictObject({
  courseId: id, wantsPickup: z.boolean(), pickupAddress: text.optional(),
  wantsWomanInstructor: z.boolean(), learnerEmail: email,
  dateOfBirth: dateOfBirth.optional(),
  parent: z.strictObject({
    fullName: required, email, phone: text.optional(), paysForCourse: z.boolean().optional(),
  }).optional(),
  governmentFees: z.array(z.strictObject({
    description: required, amountPaise: z.int().min(0).max(2147483647),
  })).default([]),
  lessonsPurchased: z.int().positive().max(2147483647).optional(), vehicleType: vehicleType.optional(),
});

export const editEnrolment = z.strictObject({
  llTestOn: z.iso.date().optional(), wantsPickup: z.boolean().optional(),
  pickupAddress: text.optional(), wantsWomanInstructor: z.boolean().optional(),
}).refine(value => Object.keys(value).length > 0, 'Choose a field to change.');

export const upload = z.strictObject({
  kind: z.enum(['id_proof', 'address_proof', 'photo']),
  filename: required.max(255).regex(/^[^/\\\x00-\x1f\x7f]+$/, 'Use a file name without a path.'),
});
export const signature = z.strictObject({
  signaturePng: z.string().transform(value => value.replace(/^data:image\/png;base64,/, ''))
    .pipe(z.base64().min(1)).transform(value => Buffer.from(value, 'base64')),
});

export type EditEnquiry = z.output<typeof editEnquiry>;
export type Enquiry = z.output<typeof enquiry>;
export type Enrol = z.output<typeof enrol>;
export type EditLearner = z.output<typeof editLearner>;
export type EditEnrolment = z.output<typeof editEnrolment>;
export type Upload = z.output<typeof upload>;
