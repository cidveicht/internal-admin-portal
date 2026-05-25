import { Router } from 'express';
import { query } from '../db/pool';
import { asyncHandler } from '../http/async';
import { requireAuth } from '../http/auth';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    // For analysts and viewers we restrict the "recent activity" widget to
    // their own entries. Without this it leaked, for example, a manager's time
    // descriptions to anyone who could log in. Managers and admins still see
    // the full picture (it's their job to oversee).
    const restrictTo =
      req.user!.role === 'analyst' || req.user!.role === 'viewer'
        ? req.user!.id
        : null;

    const recentParams: unknown[] = [];
    let recentWhere = '';
    if (restrictTo !== null) {
      recentParams.push(restrictTo);
      recentWhere = 'WHERE te.user_id = $1';
    }

    const [counts, recentEntries, hoursByClient, hoursByDay] = await Promise.all([
      query<{ active_clients: string; active_engagements: string; users: string; hours_30d: string | null }>(
        `SELECT
            (SELECT COUNT(*)::text FROM clients WHERE is_archived = FALSE) AS active_clients,
            (SELECT COUNT(*)::text FROM engagements WHERE status <> 'closed') AS active_engagements,
            (SELECT COUNT(*)::text FROM users WHERE is_active = TRUE) AS users,
            (SELECT SUM(hours)::text FROM time_entries WHERE worked_on >= NOW() - INTERVAL '30 days') AS hours_30d`,
      ),
      query(
        `SELECT te.id, te.worked_on, te.hours, te.description,
                u.full_name AS user_name,
                e.title     AS engagement_title,
                c.name      AS client_name
         FROM time_entries te
         JOIN users u       ON u.id = te.user_id
         JOIN engagements e ON e.id = te.engagement_id
         JOIN clients c     ON c.id = e.client_id
         ${recentWhere}
         ORDER BY te.created_at DESC
         LIMIT 8`,
        recentParams,
      ),
      query(
        `SELECT c.id AS client_id, c.name AS client_name,
                COALESCE(SUM(te.hours), 0)::float AS hours
         FROM clients c
         LEFT JOIN engagements e ON e.client_id = c.id
         LEFT JOIN time_entries te ON te.engagement_id = e.id
                                    AND te.worked_on >= NOW() - INTERVAL '30 days'
         WHERE c.is_archived = FALSE
         GROUP BY c.id, c.name
         ORDER BY hours DESC
         LIMIT 5`,
      ),
      query(
        `SELECT TO_CHAR(d::date, 'YYYY-MM-DD') AS day,
                COALESCE(SUM(te.hours), 0)::float AS hours
         FROM generate_series(NOW() - INTERVAL '13 days', NOW(), '1 day') d
         LEFT JOIN time_entries te ON te.worked_on = d::date
         GROUP BY d
         ORDER BY d ASC`,
      ),
    ]);

    res.json({
      kpis: {
        active_clients: parseInt(counts.rows[0]!.active_clients, 10),
        active_engagements: parseInt(counts.rows[0]!.active_engagements, 10),
        users: parseInt(counts.rows[0]!.users, 10),
        hours_30d: parseFloat(counts.rows[0]!.hours_30d ?? '0'),
      },
      recent_entries: recentEntries.rows,
      hours_by_client: hoursByClient.rows,
      hours_by_day: hoursByDay.rows,
    });
  }),
);
