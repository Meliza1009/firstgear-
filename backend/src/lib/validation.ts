import { z } from 'zod';

export const id = z.int().positive().max(2147483647);
export const idParams = z.object({ id: z.string().regex(/^\d+$/).transform(Number).pipe(id) });
export const vehicleType = z.enum(['car', 'scooter']);
