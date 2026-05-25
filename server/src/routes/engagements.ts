import { Router } from 'express';
import { query } from '../db/pool';
import { asyncHandler } from '../http/async';
import { requireAuth, requireRole } from '../http/auth';
import { HttpError } from '../http/errors';
import { validateBody, validateQuery } from '../http/validate';
import { createEngagementSchema, updateEngagementSchema } from '../schemas/engagements';
import { idParam, paginationQuery } from '../schemas/common';
import { z } from 'zod';

export const engagementsRouter = Router();

const listQuery = paginationQuery.extend({
  client_id: z.coerce.number().int().positive().optional(),
  status: z.enum(['active', 'on_hold', 'closed']).optional(),
  include_archived: z.enum(['true', 'false']).default('false'),
});

engagementsRouter.use(requireAuth);

engagementsRouter.get(
  '/',
  validateQuery(listQuery),
  asyncHandler(async (req, res) => {
    const { page, pageSize, client_id, status, include_archived } =
      req.query as unknown as {
        page: number; pageSize: number; client_id?: number; status?: string; include_archived: string;
      };

    const where: string[] = [];
    const params: unknown[] = [];
    if (client_id) {
      params.push(client_id);
      where.push(`e.client_id = $${params.length}`);
    }
    if (status) {
      params.push(status);
      where.push(`e.status = $${params.length}`);
    }
    if (include_archived !== 'true') {
      where.push(`e.status <> 'closed'`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const offset = (page - 1) * pageSize;
    params.push(pageSize, offset);

    const [items, total] = await Promise.all([
      query(
        `SELECT e.id, e.title, e.status, e.starts_on, e.ends_on, e.budget_hours,
                e.created_at,
                c.id   AS client_id,   c.name      AS client_name,
                u.id   AS manager_id,  u.full_name AS manager_name,
                COALESCE((SELECT SUM(hours) FROM time_entries WHERE engagement_id = e.id), 0)::float AS hours_logged
         FROM engagements e
         JOIN clients c ON c.id = e.client_id
         JOIN users u   ON u.id = e.manager_id
         ${whereSql}
         ORDER BY e.starts_on DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      ),
      query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM engagements e ${whereSql}`,
        params.slice(0, params.length - 2),
      ),
    ]);

    res.json({
      items: items.rows,
      page,
      pageSize,
      total: parseInt(total.rows[0]!.count, 10),
    });
  }),
);

engagementsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    const result = await query(
      `SELECT e.id, e.title, e.status, e.starts_on, e.ends_on, e.budget_hours,
              e.created_at, e.updated_at,
              c.id AS client_id,  c.name      AS client_name,
              u.id AS manager_id, u.full_name AS manager_name,
              COALESCE((SELECT SUM(hours) FROM time_entries WHERE engagement_id = e.id), 0)::float AS hours_logged
       FROM engagements e
       JOIN clients c ON c.id = e.client_id
       JOIN users u   ON u.id = e.manager_id
       WHERE e.id = $1`,
      [id],
    );
    if (result.rowCount === 0) throw HttpError.notFound();
    res.json(result.rows[0]);
  }),
);

engagementsRouter.post(
  '/',
  requireRole('admin', 'manager'),
  validateBody(createEngagementSchema),
  asyncHandler(async (req, res) => {
    const b = req.body as {
      client_id: number; manager_id: number; title: string; status: string;
      starts_on: string; ends_on?: string | null; budget_hours?: number | null;
    };
    if (b.ends_on && b.ends_on < b.starts_on) {
      throw HttpError.invalid('End date cannot be before start date');
    }
    const result = await query(
      `INSERT INTO engagements (client_id, manager_id, title, status, starts_on, ends_on, budget_hours)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [b.client_id, b.manager_id, b.title, b.status, b.starts_on, b.ends_on ?? null, b.budget_hours ?? null],
    );
    res.status(201).json({ id: (result.rows[0] as { id: number }).id });
  }),
);

engagementsRouter.patch(
  '/:id',
  requireRole('admin', 'manager'),
  validateBody(updateEngagementSchema),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    const b = req.body as Record<string, unknown>;

    // Validate ends_on >= starts_on against the resulting state, not just
    // the body. POST validates this; PATCH didn't, until an analyst caught it
    // by patching ends_on alone to a date earlier than the existing starts_on.
    if (b.starts_on !== undefined || b.ends_on !== undefined) {
      const existing = await query<{ starts_on: string; ends_on: string | null }>(
        'SELECT starts_on, ends_on FROM engagements WHERE id = $1',
        [id],
      );
      if (existing.rowCount === 0) throw HttpError.notFound();
      const startsOn = (b.starts_on as string | undefined) ?? existing.rows[0]!.starts_on;
      const endsOn = b.ends_on === undefined ? existing.rows[0]!.ends_on : (b.ends_on as string | null);
      if (endsOn && endsOn < startsOn) {
        throw HttpError.invalid('End date cannot be before start date');
      }
    }

    const sets: string[] = [];
    const values: unknown[] = [];
    let i = 1;
    for (const key of ['client_id', 'manager_id', 'title', 'status', 'starts_on', 'ends_on', 'budget_hours'] as const) {
      if (b[key] !== undefined) {
        sets.push(`${key} = $${i++}`);
        values.push(b[key]);
      }
    }
    if (sets.length === 0) throw HttpError.invalid('No fields to update');
    sets.push('updated_at = NOW()');
    values.push(id);
    const result = await query(
      `UPDATE engagements SET ${sets.join(', ')} WHERE id = $${i} RETURNING id`,
      values,
    );
    if (result.rowCount === 0) throw HttpError.notFound();
    res.json({ id });
  }),
);

engagementsRouter.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    // Time entries cascade-delete with the engagement (the FK is ON DELETE
    // CASCADE for the convenience of test cleanup), but in production we never
    // want to silently destroy hours an analyst logged. Surface a 409 if
    // there's anything attached and let the user archive instead.
    const linked = await query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM time_entries WHERE engagement_id = $1',
      [id],
    );
    if (parseInt(linked.rows[0]!.count, 10) > 0) {
      throw HttpError.conflict(
        'This engagement has logged time. Set its status to closed to archive it instead.',
      );
    }
    const result = await query('DELETE FROM engagements WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) throw HttpError.notFound();
    res.status(204).send();
  }),
);
