import { z } from 'zod';

const ROLES = ['admin', 'manager', 'analyst', 'viewer'] as const;

export const createUserSchema = z.object({
  email: z.string().email().max(255),
  full_name: z.string().min(1).max(255),
  role: z.enum(ROLES),
  password: z.string().min(8).max(255),
});

export const updateUserSchema = z.object({
  full_name: z.string().min(1).max(255).optional(),
  role: z.enum(ROLES).optional(),
  is_active: z.boolean().optional(),
  password: z.string().min(8).max(255).optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
