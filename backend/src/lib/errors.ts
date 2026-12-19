export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (code: string, message: string, details?: unknown) =>
  new HttpError(400, code, message, details);
export const unauthorized = () => new HttpError(401, 'UNAUTHORIZED', 'Please sign in.');
export const forbidden = () => new HttpError(403, 'FORBIDDEN', 'You do not have access to this record.');
export const notFound = () => new HttpError(404, 'NOT_FOUND', 'The requested record was not found.');
export const conflict = (code: string, message: string, details?: unknown) =>
  new HttpError(409, code, message, details);
