import { z } from 'zod';
import { text } from '../../lib/validation.js';

const id = z.int().positive().max(2147483647);
const queryId = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(id);
export const invoiceId = z.object({ id: queryId });
export const invoiceFilter = z.strictObject({ learnerId: queryId.optional() });
export const newLine = z.strictObject({
  category: z.enum(['licence_service', 'government_fee']),
  description: text.min(1),
  amountPaise: z.int().positive().max(2147483647),
});
export const payment = z.strictObject({
  invoiceId: id, amountPaise: z.int().positive().max(2147483647),
  clientRef: text.min(1).max(255),
  method: z.enum(['cash', 'card', 'upi']), reference: text.optional(),
});
export type NewLine = z.infer<typeof newLine>;
export type Payment = z.infer<typeof payment>;
