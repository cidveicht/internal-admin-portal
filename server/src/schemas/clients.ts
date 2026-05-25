import { z } from 'zod';

export const createClientSchema = z.object({
  name: z.string().min(1).max(255),
  contact_name: z.string().max(255).nullish(),
  contact_email: z.string().email().max(255).nullish(),
  notes: z.string().max(5000).nullish(),
});

export const updateClientSchema = createClientSchema.partial().extend({
  is_archived: z.boolean().optional(),
});

export type CreateClientInput = z.infer<typeof createClientSchema>;
export type UpdateClientInput = z.infer<typeof updateClientSchema>;
