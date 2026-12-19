import { z } from 'zod';

export const credentials = z.strictObject({
  email: z.string().trim().pipe(z.email()),
  password: z.string().min(1),
});
