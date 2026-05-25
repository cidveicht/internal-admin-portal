import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { asyncHandler } from '../http/async';
import { requireAuth, requireRole } from '../http/auth';
import { HttpError } from '../http/errors';
import { validateBody, validateQuery } from '../http/validate';
import { createTimeEntrySchema, updateTimeEntrySchema } from '../schemas/timeEntries';
import { idParam, paginationQuery, isoDate } from '../schemas/common';

export const timeEntriesRouter = Router();

const listQuery = paginationQuery.extend({
  engagement_id: z.coerce.number().int().positive().optional(),
  user_id: z.coerce.number().int().positive().optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

timeEntriesRouter.use(requireAuth);

timeEntriesRouter.get(
  '/',
  validateQuery(listQuery),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as {
      page: number; pageSize: number;
      engagement_id?: number; user_id?: number;
      from?: string; to?: string;
    };
    const where: string[] = [];
    const params: unknown[] = [];

    // Viewers and analysts see only their own entries. Managers/admins see all.
    if (req.user!.role === 'viewer' || req.user!.role === 'analyst') {
      params.push(req.user!.id);
      where.push(`te.user_id = $${params.length}`);
      // If they explicitly asked for someone else's entries, that's a 403.
      // We don't silently override the filter (that confused users in 1.2.x).
      if (q.user_id && q.user_id !== req.user!.id) {
        throw HttpError.forbidden();
      }
    } else if (q.user_id) {
      params.push(q.user_id);
      where.push(`te.user_id = $${params.length}`);
    }

    if (q.engagement_id) {
      params.push(q.engagement_id);
      where.push(`te.engagement_id = $${params.length}`);
    }
    if (q.from) {
      params.push(q.from);
      where.push(`te.worked_on >= $${params.length}`);
    }
    if (q.to) {
      params.push(q.to);
      where.push(`te.worked_on <= $${params.length}`);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const offset = (q.page - 1) * q.pageSize;
    params.push(q.pageSize, offset);

    const [items, total] = await Promise.all([
      query(
        `SELECT te.id, te.worked_on, te.hours, te.description, te.billable,
                te.created_at,
                u.id AS user_id, u.full_name AS user_name,
                e.id AS engagement_id, e.title AS engagement_title,
                c.id AS client_id, c.name AS client_name
         FROM time_entries te
         JOIN users u       ON u.id = te.user_id
         JOIN engagements e ON e.id = te.engagement_id
         JOIN clients c     ON c.id = e.client_id
         ${whereSql}
         ORDER BY te.worked_on DESC, te.id DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      ),
      query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM time_entries te ${whereSql}`,
        params.slice(0, params.length - 2),
      ),
    ]);

    res.json({
      items: items.rows,
      page: q.page,
      pageSize: q.pageSize,
      total: parseInt(total.rows[0]!.count, 10),
    });
  }),
);

timeEntriesRouter.post(
  '/',
  // Viewers are read-only.
  requireRole('admin', 'manager', 'analyst'),
  validateBody(createTimeEntrySchema),
  asyncHandler(async (req, res) => {
    const b = req.body as {
      engagement_id: number; worked_on: string; hours: number; description: string; billable: boolean;
    };
    const result = await query(
      `INSERT INTO time_entries (engagement_id, user_id, worked_on, hours, description, billable)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [b.engagement_id, req.user!.id, b.worked_on, b.hours, b.description, b.billable],
    );
    res.status(201).json({ id: (result.rows[0] as { id: number }).id });
  }),
);

timeEntriesRouter.patch(
  '/:id',
  requireRole('admin', 'manager', 'analyst'),
  validateBody(updateTimeEntrySchema),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    const owner = await query<{ user_id: number }>('SELECT user_id FROM time_entries WHERE id = $1', [id]);
    if (owner.rowCount === 0) throw HttpError.notFound();

    // Users can edit their own entries. Admins and managers can edit anyone's.
    const isOwner = owner.rows[0]!.user_id === req.user!.id;
    const isPrivileged = req.user!.role === 'admin' || req.user!.role === 'manager';
    if (!isOwner && !isPrivileged) throw HttpError.forbidden();

    const b = req.body as Record<string, unknown>;
    const sets: string[] = [];
    const values: unknown[] = [];
    let i = 1;
    for (const key of ['engagement_id', 'worked_on', 'hours', 'description', 'billable'] as const) {
      if (b[key] !== undefined) {
        sets.push(`${key} = $${i++}`);
        values.push(b[key]);
      }
    }
    if (sets.length === 0) throw HttpError.invalid('No fields to update');
    sets.push('updated_at = NOW()');
    values.push(id);
    await query(`UPDATE time_entries SET ${sets.join(', ')} WHERE id = $${i}`, values);
    res.json({ id });
  }),
);

timeEntriesRouter.delete(
  '/:id',
  requireRole('admin', 'manager'),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    const result = await query('DELETE FROM time_entries WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) throw HttpError.notFound();
    res.status(204).send();
  }),
);
