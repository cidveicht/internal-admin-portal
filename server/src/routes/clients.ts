import { Router } from 'express';
import { query } from '../db/pool';
import { asyncHandler } from '../http/async';
import { requireAuth, requireRole } from '../http/auth';
import { HttpError } from '../http/errors';
import { validateBody, validateQuery } from '../http/validate';
import { createClientSchema, updateClientSchema } from '../schemas/clients';
import { idParam, paginationQuery } from '../schemas/common';
import { toCsv } from '../export/csv';
import { z } from 'zod';

export const clientsRouter = Router();

const listQuery = paginationQuery.extend({
  q: z.string().trim().min(1).max(255).optional(),
  archived: z.enum(['true', 'false']).optional(),
});

clientsRouter.use(requireAuth);

clientsRouter.get(
  '/',
  validateQuery(listQuery),
  asyncHandler(async (req, res) => {
    const { page, pageSize, q, archived } =
      req.query as unknown as { page: number; pageSize: number; q?: string; archived?: string };

    const where: string[] = [];
    const params: unknown[] = [];
    if (q) {
      params.push(`%${q.toLowerCase()}%`);
      where.push(`LOWER(name) LIKE $${params.length}`);
    }
    if (archived === 'true')      where.push('is_archived = TRUE');
    else if (archived === 'false') where.push('is_archived = FALSE');
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const offset = (page - 1) * pageSize;
    params.push(pageSize, offset);

    const [items, total] = await Promise.all([
      query(
        `SELECT id, name, contact_name, contact_email, is_archived, created_at
         FROM clients ${whereSql}
         ORDER BY name ASC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      ),
      query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM clients ${whereSql}`,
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

clientsRouter.get(
  '/export.csv',
  asyncHandler(async (_req, res) => {
    const result = await query<{
      id: number; name: string; contact_name: string | null; contact_email: string | null; is_archived: boolean; created_at: string;
    }>(
      `SELECT id, name, contact_name, contact_email, is_archived, created_at
       FROM clients ORDER BY name ASC`,
    );
    const csv = toCsv(result.rows, [
      { key: 'id', header: 'ID' },
      { key: 'name', header: 'Name' },
      { key: 'contact_name', header: 'Contact Name' },
      { key: 'contact_email', header: 'Contact Email' },
      { key: 'is_archived', header: 'Archived' },
      { key: 'created_at', header: 'Created' },
    ]);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="clients.csv"');
    res.send(csv);
  }),
);

clientsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    const result = await query(
      `SELECT id, name, contact_name, contact_email, notes, is_archived, created_at, updated_at
       FROM clients WHERE id = $1`,
      [id],
    );
    if (result.rowCount === 0) throw HttpError.notFound();
    res.json(result.rows[0]);
  }),
);

clientsRouter.post(
  '/',
  requireRole('admin', 'manager'),
  validateBody(createClientSchema),
  asyncHandler(async (req, res) => {
    const b = req.body as { name: string; contact_name?: string | null; contact_email?: string | null; notes?: string | null };
    const result = await query(
      `INSERT INTO clients (name, contact_name, contact_email, notes)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, contact_name, contact_email, notes, is_archived, created_at, updated_at`,
      [b.name, b.contact_name ?? null, b.contact_email ?? null, b.notes ?? null],
    );
    res.status(201).json(result.rows[0]);
  }),
);

clientsRouter.patch(
  '/:id',
  requireRole('admin', 'manager'),
  validateBody(updateClientSchema),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    const b = req.body as Record<string, unknown>;
    const sets: string[] = [];
    const values: unknown[] = [];
    let i = 1;
    for (const key of ['name', 'contact_name', 'contact_email', 'notes', 'is_archived'] as const) {
      if (b[key] !== undefined) {
        sets.push(`${key} = $${i++}`);
        values.push(b[key]);
      }
    }
    if (sets.length === 0) throw HttpError.invalid('No fields to update');
    sets.push('updated_at = NOW()');
    values.push(id);
    const result = await query(
      `UPDATE clients SET ${sets.join(', ')}
       WHERE id = $${i}
       RETURNING id, name, contact_name, contact_email, notes, is_archived, created_at, updated_at`,
      values,
    );
    if (result.rowCount === 0) throw HttpError.notFound();
    res.json(result.rows[0]);
  }),
);

clientsRouter.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    // Foreign key from engagements is RESTRICT; surface that as a friendly conflict.
    const linked = await query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM engagements WHERE client_id = $1',
      [id],
    );
    if (parseInt(linked.rows[0]!.count, 10) > 0) {
      throw HttpError.conflict(
        'This client has engagements attached. Archive it instead, or remove the engagements first.',
      );
    }
    const result = await query('DELETE FROM clients WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) throw HttpError.notFound();
    res.status(204).send();
  }),
);
