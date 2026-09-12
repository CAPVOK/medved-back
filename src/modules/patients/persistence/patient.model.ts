export interface PatientModel {
  readonly id: string;
  readonly organizationId: string;
  readonly displayName: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}
