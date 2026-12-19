import { z } from 'zod';

export const credentials = z.strictObject({
  email: z.string().trim().pipe(z.email()),
  password: z.string().min(1),
});

export const changePassword = z.strictObject({
  currentPassword: z.string().min(1, 'Enter your current password.'),
  newPassword: z.string().min(8, 'Use at least 8 characters.')
    .refine(value => Buffer.byteLength(value, 'utf8') <= 72, 'Use at most 72 bytes.'),
}).refine(value => value.currentPassword !== value.newPassword, {
  path: ['newPassword'], message: 'Choose a different password.',
});
