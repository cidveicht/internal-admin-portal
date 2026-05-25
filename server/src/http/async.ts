import { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Wraps an async handler so thrown errors land in the central error middleware
 * rather than being silently swallowed. Express 4 doesn't await handlers itself.
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}
