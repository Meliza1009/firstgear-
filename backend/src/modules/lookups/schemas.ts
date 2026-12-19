import { z } from 'zod';
import { badRequest } from '../../lib/errors.js';
import { text } from '../../lib/validation.js';

const price = z.int().min(1).max(2147483647);
export const coursePrice = z.strictObject({ pricePaise: price });
const instructorFields = z.strictObject({
  fullName: text.min(1).max(200),
  email: text.toLowerCase().pipe(z.email()),
  phone: text.max(32).refine(value => !value || /^\+?\d{10,15}$/.test(value.replace(/\s/g, '')),
    'Enter 10 to 15 digits.').optional(),
  isWoman: z.boolean(),
  worksMorning: z.boolean(),
  worksEvening: z.boolean(),
  hourlyRatePaise: z.int().min(0).max(2147483647),
  isActive: z.boolean().optional(),
});
export const instructor = instructorFields.refine(
  row => row.worksMorning || row.worksEvening,
  { path: ['worksMorning'], message: 'Choose at least one shift.' },
);
export const instructorChanges = instructorFields.partial()
  .refine(row => Object.keys(row).length > 0, 'Choose a field to change.');
export type InstructorInput = z.output<typeof instructor>;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time in HH:mm format.');
const shift = z.strictObject({ start: time, end: time }).refine(
  value => value.start < value.end, 'The shift must end after it starts.',
);
const editable = {
  opening_time: time, closing_time: time,
  morning_shift: shift, evening_shift: shift,
  extra_lesson_price_paise: price,
  gst_rate_bp: z.int().min(0).max(10000),
  slot_step_minutes: z.int().min(1).max(120),
  pickup_gap_minutes: z.int().min(0).max(240),
  late_cancel_hours: z.int().min(0).max(168),
  test_block_minutes: z.int().min(1).max(1440),
  quiz_question_count: z.int().min(1).max(100),
  quiz_ready_percent: z.int().min(1).max(100),
  licence_reminder_days: z.int().min(0).max(365),
  vehicle_reminder_days: z.int().min(0).max(365),
};

export function setting(key: string, body: unknown) {
  if (!Object.hasOwn(editable, key)) throw badRequest('BAD_SETTING', 'This setting cannot be edited.');
  const name = key as keyof typeof editable;
  const parsed = z.strictObject({ value: editable[name] }).safeParse(body);
  if (!parsed.success) {
    throw badRequest('BAD_SETTING', 'Check the setting value.',
      parsed.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
  }
  return { key: name, value: parsed.data.value };
}
