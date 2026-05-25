import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { HttpError } from './errors';

export type Role = 'admin' | 'manager' | 'analyst' | 'viewer';

export interface AuthedUser {
  id: number;
  email: string;
  role: Role;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthedUser;
  }
}

export function signToken(user: AuthedUser): string {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn as jwt.SignOptions['expiresIn'] },
  );
}

function readBearer(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return undefined;
  return token;
}

const VALID_ROLES: ReadonlySet<Role> = new Set(['admin', 'manager', 'analyst', 'viewer']);

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = readBearer(req.headers.authorization);
  if (!token) return next(HttpError.unauthenticated());
  try {
    // Pin the algorithm. Defence-in-depth against a future config that
    // swaps the secret for a key (jsonwebtoken would otherwise pick by
    // header).
    const payload = jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] }) as jwt.JwtPayload & {
      email: string;
      role: Role;
    };
    if (typeof payload.sub !== 'string' && typeof payload.sub !== 'number') {
      return next(HttpError.unauthenticated('Invalid token'));
    }
    if (!VALID_ROLES.has(payload.role)) {
      return next(HttpError.unauthenticated('Invalid token'));
    }
    req.user = {
      id: typeof payload.sub === 'string' ? parseInt(payload.sub, 10) : payload.sub,
      email: payload.email,
      role: payload.role,
    };
    next();
  } catch {
    next(HttpError.unauthenticated('Invalid or expired token'));
  }
}

/**
 * Allow-list of roles. Order doesn't matter; presence does.
 *
 *   router.post('/users', requireAuth, requireRole('admin'), handler)
 */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(HttpError.unauthenticated());
    if (!roles.includes(req.user.role)) {
      return next(HttpError.forbidden());
    }
    next();
  };
}
