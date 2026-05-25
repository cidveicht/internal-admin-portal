import { Router } from 'express';
import { query } from '../db/pool';
import { asyncHandler } from '../http/async';
import { requireAuth } from '../http/auth';
import { validateQuery } from '../http/validate';
import { reportQuery, ReportQuery } from '../schemas/reports';
import { toCsv } from '../export/csv';
import { streamTablePdf } from '../export/pdf';

export const reportsRouter = Router();

reportsRouter.use(requireAuth);

interface ReportRow {
  time_entry_id: number;
  worked_on: string;
  hours: number;
  billable: boolean;
  description: string;
  user_id: number;
  user_name: string;
  user_role: string;
  engagement_id: number;
  engagement_title: string;
  engagement_status: string;
  client_id: number;
  client_name: string;
}

/**
 * Builds the WHERE clause shared by the JSON, CSV, and PDF endpoints. Centralising
 * this is the only way the "what you see is what you export" promise actually holds.
 */
function buildFilters(q: ReportQuery): { whereSql: string; params: unknown[] } {
  const where: string[] = [];
  const params: unknown[] = [];
  if (q.client_id) {
    params.push(q.client_id);
    where.push(`client_id = $${params.length}`);
  }
  if (q.engagement_id) {
    params.push(q.engagement_id);
    where.push(`engagement_id = $${params.length}`);
  }
  if (q.user_id) {
    params.push(q.user_id);
    where.push(`user_id = $${params.length}`);
  }
  if (q.role) {
    params.push(q.role);
    where.push(`user_role = $${params.length}`);
  }
  if (q.from) {
    params.push(q.from);
    where.push(`worked_on >= $${params.length}`);
  }
  if (q.to) {
    params.push(q.to);
    where.push(`worked_on <= $${params.length}`);
  }
  if (q.billable !== undefined) {
    params.push(q.billable);
    where.push(`billable = $${params.length}`);
  }
  return {
    whereSql: where.length ? `WHERE ${where.join(' AND ')}` : '',
    params,
  };
}

const SORT_COLUMNS: Record<ReportQuery['sort'], string> = {
  worked_on: 'worked_on',
  hours: 'hours',
  client_name: 'client_name',
  user_name: 'user_name',
};

reportsRouter.get(
  '/run',
  validateQuery(reportQuery),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as ReportQuery;
    const { whereSql, params } = buildFilters(q);
    const sortCol = SORT_COLUMNS[q.sort];
    const direction = q.direction.toUpperCase() as 'ASC' | 'DESC';
    const offset = (q.page - 1) * q.pageSize;

    const [items, total, summary] = await Promise.all([
      query<ReportRow>(
        `SELECT * FROM time_summary_v ${whereSql}
         ORDER BY ${sortCol} ${direction}, time_entry_id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.pageSize, offset],
      ),
      query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM time_summary_v ${whereSql}`,
        params,
      ),
      query<{ total_hours: string | null; billable_hours: string | null }>(
        `SELECT
            SUM(hours)::text                                     AS total_hours,
            SUM(CASE WHEN billable THEN hours ELSE 0 END)::text AS billable_hours
         FROM time_summary_v ${whereSql}`,
        params,
      ),
    ]);

    res.json({
      items: items.rows,
      page: q.page,
      pageSize: q.pageSize,
      total: parseInt(total.rows[0]!.count, 10),
      summary: {
        total_hours: parseFloat(summary.rows[0]!.total_hours ?? '0'),
        billable_hours: parseFloat(summary.rows[0]!.billable_hours ?? '0'),
      },
    });
  }),
);

reportsRouter.get(
  '/run.csv',
  validateQuery(reportQuery),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as ReportQuery;
    const { whereSql, params } = buildFilters(q);
    const sortCol = SORT_COLUMNS[q.sort];
    const direction = q.direction.toUpperCase() as 'ASC' | 'DESC';

    // Export ignores pagination intentionally: analysts almost always want
    // the full filtered set when they hit the export button. 50k row safety
    // cap so a misbuilt filter (e.g. no date range against years of data)
    // can't OOM the API. Largest report we've seen had ~1800 rows.
    const result = await query<ReportRow>(
      `SELECT * FROM time_summary_v ${whereSql}
       ORDER BY ${sortCol} ${direction}, time_entry_id DESC
       LIMIT 50000`,
      params,
    );

    const csv = toCsv(result.rows, [
      { key: 'worked_on', header: 'Date' },
      { key: 'client_name', header: 'Client' },
      { key: 'engagement_title', header: 'Engagement' },
      { key: 'engagement_status', header: 'Engagement Status' },
      { key: 'user_name', header: 'User' },
      { key: 'user_role', header: 'Role' },
      { key: 'hours', header: 'Hours' },
      { key: 'billable', header: 'Billable' },
      { key: 'description', header: 'Description' },
    ]);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="report-${Date.now()}.csv"`);
    res.send(csv);
  }),
);

reportsRouter.get(
  '/run.pdf',
  validateQuery(reportQuery),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as ReportQuery;
    const { whereSql, params } = buildFilters(q);
    const sortCol = SORT_COLUMNS[q.sort];
    const direction = q.direction.toUpperCase() as 'ASC' | 'DESC';

    const result = await query<ReportRow>(
      `SELECT * FROM time_summary_v ${whereSql}
       ORDER BY ${sortCol} ${direction}, time_entry_id DESC
       LIMIT 5000`, // safety cap; largest report we've seen had ~1800 rows
      params,
    );

    const filterDesc = describeFilters(q);
    streamTablePdf(res, {
      title: 'Time Summary Report',
      subtitle: filterDesc + '  •  Generated ' + new Date().toISOString(),
      filename: `report-${Date.now()}.pdf`,
      rows: result.rows,
      columns: [
        { key: 'worked_on',         header: 'Date',       width: 70 },
        { key: 'client_name',       header: 'Client',     width: 130 },
        { key: 'engagement_title',  header: 'Engagement', width: 150 },
        { key: 'user_name',         header: 'User',       width: 110 },
        { key: 'hours',             header: 'Hrs',        width: 40, align: 'right',
          format: (v) => Number(v).toFixed(2) },
        { key: 'billable',          header: 'Billable',   width: 60,
          format: (v) => (v ? 'Yes' : 'No') },
        { key: 'description',       header: 'Description', width: 220 },
      ],
    });
  }),
);

function describeFilters(q: ReportQuery): string {
  const bits: string[] = [];
  if (q.from)          bits.push(`from ${q.from}`);
  if (q.to)            bits.push(`to ${q.to}`);
  if (q.client_id)     bits.push(`client #${q.client_id}`);
  if (q.engagement_id) bits.push(`engagement #${q.engagement_id}`);
  if (q.user_id)       bits.push(`user #${q.user_id}`);
  if (q.role)          bits.push(`role ${q.role}`);
  if (q.billable !== undefined) bits.push(q.billable ? 'billable only' : 'non-billable only');
  return bits.length ? `Filters: ${bits.join(', ')}` : 'No filters';
}
