import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { asyncHandler } from '../http/async';
import { requireAuth, requireRole } from '../http/auth';
import { validateQuery } from '../http/validate';
import { paginationQuery, isoDate } from '../schemas/common';

export const auditRouter = Router();

const listQuery = paginationQuery.extend({
  actor_id: z.coerce.number().int().positive().optional(),
  action: z.string().min(1).max(255).optional(),
  target_type: z.string().min(1).max(64).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

auditRouter.use(requireAuth, requireRole('admin'));

auditRouter.get(
  '/',
  validateQuery(listQuery),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as {
      page: number; pageSize: number;
      actor_id?: number; action?: string; target_type?: string;
      from?: string; to?: string;
    };

    const where: string[] = [];
    const params: unknown[] = [];
    if (q.actor_id)   { params.push(q.actor_id);   where.push(`actor_id = $${params.length}`); }
    if (q.action)     { params.push(`%${q.action.toLowerCase()}%`); where.push(`action ILIKE $${params.length}`); }
    if (q.target_type){ params.push(q.target_type); where.push(`target_type = $${params.length}`); }
    if (q.from)       { params.push(q.from);       where.push(`created_at >= $${params.length}::date`); }
    // The `to` boundary is inclusive of the calendar day, so widen by one day
    // and then strict-compare. Using `<= to + 1 day` would let a record at
    // exactly the next-day midnight slip in.
    if (q.to)         { params.push(q.to);         where.push(`created_at <  ($${params.length}::date + INTERVAL '1 day')`); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const offset = (q.page - 1) * q.pageSize;
    params.push(q.pageSize, offset);

    const [items, total] = await Promise.all([
      query(
        `SELECT a.id, a.action, a.target_type, a.target_id, a.payload, a.ip,
                a.created_at, a.actor_role,
                u.id AS actor_id, u.full_name AS actor_name, u.email AS actor_email
         FROM audit_log a
         LEFT JOIN users u ON u.id = a.actor_id
         ${whereSql}
         ORDER BY a.created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      ),
      query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM audit_log ${whereSql}`,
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
