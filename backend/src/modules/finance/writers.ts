import type { PoolClient } from 'pg';
import { HttpError } from '../../lib/errors.js';

interface Writers {
  createExtraLessonInvoice(client: PoolClient, input: {
    learnerId: number; enrolmentId: number; courseId: number; pricePaise: number; createdBy: number; issuedOn: string;
  }): Promise<unknown>;
  addLicenceServiceLine(client: PoolClient, input: {
    invoiceId: number; description: string; amountPaise: number;
  }): Promise<unknown>;
}

// Resolve the shared writer at request time. Loading app.ts during router
// initialization would create a cycle with the app's asynchronous route loader.
export async function invoiceWriters() {
  const { loadModule } = await import('../../app.js');
  const writers = await loadModule<Writers>('./modules/finance/invoice', ['createExtraLessonInvoice', 'addLicenceServiceLine']);
  if (!writers) throw new HttpError(501, 'NOT_IMPLEMENTED', 'Invoice creation is unavailable.');
  return writers;
}
