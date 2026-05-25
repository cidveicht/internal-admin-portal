import { z } from 'zod';
import { isoDate } from './common';

const STATUSES = ['active', 'on_hold', 'closed'] as const;

export const createEngagementSchema = z.object({
  client_id: z.coerce.number().int().positive(),
  manager_id: z.coerce.number().int().positive(),
  title: z.string().min(1).max(255),
  status: z.enum(STATUSES).default('active'),
  starts_on: isoDate,
  ends_on: isoDate.nullish(),
  budget_hours: z.coerce.number().nonnegative().nullish(),
});

export const updateEngagementSchema = createEngagementSchema.partial();

export type CreateEngagementInput = z.infer<typeof createEngagementSchema>;
export type UpdateEngagementInput = z.infer<typeof updateEngagementSchema>;
