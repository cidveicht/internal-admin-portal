import { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { HttpError } from './errors';
import { log } from '../logger';

export const errorMiddleware: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'invalid_input',
        message: 'Request validation failed',
        details: err.flatten(),
      },
    });
    return;
  }

  log.error('unhandled error', {
    path: req.path,
    method: req.method,
    err: (err as Error).message,
    stack: (err as Error).stack,
  });
  res.status(500).json({
    error: { code: 'internal_error', message: 'Something went wrong' },
  });
};
