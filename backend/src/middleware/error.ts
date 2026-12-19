import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { HttpError, badRequest, notFound } from '../lib/errors.js';

export const notFoundHandler: RequestHandler = (_req, _res, next) => next(notFound());

function normalize(error: unknown, json: boolean): HttpError {
  if (error instanceof HttpError) return error;
  if (error instanceof ZodError) {
    return badRequest('VALIDATION_ERROR', 'Check the highlighted fields.',
      error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
  }
  if (error && typeof error === 'object' && 'type' in error) {
    switch (error.type) {
      case 'entity.too.large':
        return json ? new HttpError(413, 'BODY_TOO_LARGE', 'The request is too large.')
          : new HttpError(413, 'FILE_TOO_LARGE', 'Choose a file of at most 2 MB.');
      case 'entity.parse.failed':
      case 'request.size.invalid':
      case 'encoding.unsupported':
      case 'charset.unsupported':
        return badRequest('INVALID_BODY', 'Check the request format.');
    }
  }
  return new HttpError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
}

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const error = normalize(err, Boolean(req.is('application/json')));
  res.status(error.status).json({ error: error.message, code: error.code, details: error.details ?? null });
};
