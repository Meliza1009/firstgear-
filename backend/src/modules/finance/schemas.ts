import { z } from 'zod';

const id = z.int().positive().max(2147483647);
const queryId = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(id);
export const invoiceId = z.object({ id: queryId });
export const invoiceFilter = z.strictObject({ learnerId: queryId.optional() });
export const newLine = z.strictObject({
  category: z.enum(['licence_service', 'government_fee']),
  description: z.string().trim().min(1),
  amountPaise: z.int().positive().max(2147483647),
});
export const payment = z.strictObject({
  invoiceId: id, amountPaise: z.int().positive().max(2147483647),
  clientRef: z.string().trim().min(1).max(255),
  method: z.enum(['cash', 'card', 'upi']), reference: z.string().trim().optional(),
});
export type NewLine = z.infer<typeof newLine>;
export type Payment = z.infer<typeof payment>;
