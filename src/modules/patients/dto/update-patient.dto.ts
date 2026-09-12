import { z } from 'zod';

export const updatePatientSchema = z
  .object({
    displayName: z.string().trim().min(1).max(200),
  })
  .strict();

export type UpdatePatientDto = z.infer<typeof updatePatientSchema>;
