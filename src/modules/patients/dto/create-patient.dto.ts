import { z } from 'zod';

export const createPatientSchema = z
  .object({
    displayName: z.string().trim().min(1).max(200),
  })
  .strict();

export type CreatePatientDto = z.infer<typeof createPatientSchema>;
