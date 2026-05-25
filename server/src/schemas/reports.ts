import { z } from 'zod';
import { isoDate } from './common';

export const reportQuery = z.object({
  client_id: z.coerce.number().int().positive().optional(),
  engagement_id: z.coerce.number().int().positive().optional(),
  user_id: z.coerce.number().int().positive().optional(),
  role: z.enum(['admin', 'manager', 'analyst', 'viewer']).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  billable: z
    .enum(['true', 'false'])
    .transform(v => v === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(50),
  sort: z.enum(['worked_on', 'hours', 'client_name', 'user_name']).default('worked_on'),
  direction: z.enum(['asc', 'desc']).default('desc'),
});

export type ReportQuery = z.infer<typeof reportQuery>;
