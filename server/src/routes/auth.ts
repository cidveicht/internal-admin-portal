import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { query } from '../db/pool';
import { asyncHandler } from '../http/async';
import { signToken, requireAuth } from '../http/auth';
import { HttpError } from '../http/errors';
import { validateBody } from '../http/validate';
import { loginSchema } from '../schemas/auth';

export const authRouter = Router();

// 60-char bcrypt hash of a process-unique random string. We compare against
// this when the user lookup misses, so bcrypt cost runs in both branches and
// the missing-user case can't be inferred from response timing.
//
// (There used to be a literal-string placeholder here that was 62 chars long.
// bcryptjs short-circuits on length mismatch, so the missing-user branch was
// returning ~100ms faster than the wrong-password one. Caught in the 1.4.1
// review.)
const TIMING_SAFE_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), 10);

authRouter.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as { email: string; password: string };
    const result = await query<{
      id: number;
      email: string;
      full_name: string;
      password_hash: string;
      role: 'admin' | 'manager' | 'analyst' | 'viewer';
      is_active: boolean;
    }>(
      `SELECT id, email, full_name, password_hash, role, is_active
       FROM users WHERE email = $1`,
      [email.toLowerCase()],
    );

    const user = result.rows[0];
    // Same response shape and timing whether the user exists or the password
    // is wrong. See TIMING_SAFE_HASH above.
    const hash = user?.password_hash ?? TIMING_SAFE_HASH;
    const matched = await bcrypt.compare(password, hash);
    if (!user || !matched || !user.is_active) {
      throw HttpError.unauthenticated('Invalid email or password');
    }

    const token = signToken({ id: user.id, email: user.email, role: user.role });
    res.json({
      token,
      user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role },
    });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await query<{
      id: number;
      email: string;
      full_name: string;
      role: string;
    }>('SELECT id, email, full_name, role FROM users WHERE id = $1', [req.user!.id]);
    if (result.rowCount === 0) throw HttpError.unauthenticated();
    res.json({ user: result.rows[0] });
  }),
);
