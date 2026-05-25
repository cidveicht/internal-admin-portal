import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db/pool';
import { asyncHandler } from '../http/async';
import { requireAuth, requireRole } from '../http/auth';
import { HttpError } from '../http/errors';
import { validateBody, validateQuery } from '../http/validate';
import { createUserSchema, updateUserSchema } from '../schemas/users';
import { paginationQuery, idParam } from '../schemas/common';

export const usersRouter = Router();

usersRouter.use(requireAuth);

// Listing and reading users is restricted: only admins and managers (who need
// it to assign engagements) see the directory. Lower roles only know about
// themselves via /auth/me.
usersRouter.get(
  '/',
  requireRole('admin', 'manager'),
  validateQuery(paginationQuery),
  asyncHandler(async (req, res) => {
    const { page, pageSize } = req.query as unknown as { page: number; pageSize: number };
    const offset = (page - 1) * pageSize;

    const [rowsResult, countResult] = await Promise.all([
      query(
        `SELECT id, email, full_name, role, is_active, created_at
         FROM users
         ORDER BY full_name ASC
         LIMIT $1 OFFSET $2`,
        [pageSize, offset],
      ),
      query<{ count: string }>('SELECT COUNT(*)::text AS count FROM users'),
    ]);

    res.json({
      items: rowsResult.rows,
      page,
      pageSize,
      total: parseInt(countResult.rows[0]!.count, 10),
    });
  }),
);

usersRouter.get(
  '/:id',
  requireRole('admin', 'manager'),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    const result = await query(
      `SELECT id, email, full_name, role, is_active, created_at, updated_at
       FROM users WHERE id = $1`,
      [id],
    );
    if (result.rowCount === 0) throw HttpError.notFound();
    res.json(result.rows[0]);
  }),
);

usersRouter.post(
  '/',
  requireRole('admin'),
  validateBody(createUserSchema),
  asyncHandler(async (req, res) => {
    const { email, full_name, role, password } = req.body as {
      email: string; full_name: string; role: string; password: string;
    };
    const exists = await query('SELECT 1 FROM users WHERE email = $1', [email.toLowerCase()]);
    if (exists.rowCount && exists.rowCount > 0) {
      throw HttpError.conflict('A user with that email already exists');
    }
    const hash = await bcrypt.hash(password, 10);
    const result = await query(
      `INSERT INTO users (email, full_name, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, full_name, role, is_active, created_at`,
      [email.toLowerCase(), full_name, hash, role],
    );
    res.status(201).json(result.rows[0]);
  }),
);

usersRouter.patch(
  '/:id',
  requireRole('admin'),
  validateBody(updateUserSchema),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    const body = req.body as Record<string, unknown>;

    // Block an admin from demoting or deactivating themselves. If they're the
    // only admin we'd be locked out of the user-management UI; even when they
    // aren't, this prevents accidental self-foot-shooting.
    if (id === req.user!.id) {
      if (body.role !== undefined && body.role !== 'admin') {
        throw HttpError.invalid('You cannot change your own role');
      }
      if (body.is_active === false) {
        throw HttpError.invalid('You cannot deactivate your own account');
      }
    }

    const sets: string[] = [];
    const values: unknown[] = [];
    let i = 1;
    for (const key of ['full_name', 'role', 'is_active'] as const) {
      if (body[key] !== undefined) {
        sets.push(`${key} = $${i++}`);
        values.push(body[key]);
      }
    }
    if (typeof body.password === 'string') {
      sets.push(`password_hash = $${i++}`);
      values.push(await bcrypt.hash(body.password, 10));
    }
    if (sets.length === 0) throw HttpError.invalid('No fields to update');
    sets.push(`updated_at = NOW()`);
    values.push(id);

    const result = await query(
      `UPDATE users SET ${sets.join(', ')}
       WHERE id = $${i}
       RETURNING id, email, full_name, role, is_active, created_at, updated_at`,
      values,
    );
    if (result.rowCount === 0) throw HttpError.notFound();
    res.json(result.rows[0]);
  }),
);

usersRouter.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    if (id === req.user!.id) {
      throw HttpError.invalid('You cannot deactivate your own account');
    }
    const result = await query(
      `UPDATE users SET is_active = FALSE, updated_at = NOW()
       WHERE id = $1 RETURNING id`,
      [id],
    );
    if (result.rowCount === 0) throw HttpError.notFound();
    res.status(204).send();
  }),
);
