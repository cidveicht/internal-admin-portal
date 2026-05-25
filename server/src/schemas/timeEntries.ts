import { z } from 'zod';
import { isoDate } from './common';

export const createTimeEntrySchema = z.object({
  engagement_id: z.coerce.number().int().positive(),
  worked_on: isoDate,
  hours: z.coerce.number().positive().max(24),
  description: z.string().min(1).max(2000),
  billable: z.boolean().default(true),
});

export const updateTimeEntrySchema = createTimeEntrySchema.partial();

export type CreateTimeEntryInput = z.infer<typeof createTimeEntrySchema>;
export type UpdateTimeEntryInput = z.infer<typeof updateTimeEntrySchema>;
