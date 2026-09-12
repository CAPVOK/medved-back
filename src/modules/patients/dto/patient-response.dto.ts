import { z } from 'zod';

export const patientResponseSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type PatientResponseDto = z.infer<typeof patientResponseSchema>;
