import { Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';

import {
  type Database,
  InjectDatabase,
} from '../../../database/database.module.js';
import { patients } from '../../../database/schema.js';
import type { PatientModel } from './patient.model.js';

export interface CreatePatientInput {
  readonly organizationId: string;
  readonly displayName: string;
}

export interface UpdatePatientInput {
  readonly displayName: string;
}

/**
 * Колонки, возвращаемые наружу репозитория.
 */
const PATIENT_COLUMNS = {
  id: patients.id,
  organizationId: patients.organizationId,
  displayName: patients.displayName,
  createdAt: patients.createdAt,
  updatedAt: patients.updatedAt,
} as const;

/**
 * Persistence boundary модуля patients.
 */
@Injectable()
export abstract class PatientsRepository {
  abstract findAll(organizationId: string): Promise<PatientModel[]>;
  abstract findById(
    id: string,
    organizationId: string,
  ): Promise<PatientModel | undefined>;
  abstract create(input: CreatePatientInput): Promise<PatientModel>;
  abstract update(
    id: string,
    organizationId: string,
    input: UpdatePatientInput,
  ): Promise<PatientModel | undefined>;
  /** Возвращает `false`, если запись не найдена или уже удалена. */
  abstract delete(id: string, organizationId: string): Promise<boolean>;
}

@Injectable()
export class DrizzlePatientsRepository extends PatientsRepository {
  constructor(@InjectDatabase() private readonly db: Database) {
    super();
  }

  async findAll(organizationId: string): Promise<PatientModel[]> {
    return this.db
      .select(PATIENT_COLUMNS)
      .from(patients)
      .where(
        and(
          eq(patients.organizationId, organizationId),
          isNull(patients.deletedAt),
        ),
      );
  }

  async findById(
    id: string,
    organizationId: string,
  ): Promise<PatientModel | undefined> {
    const [patient] = await this.db
      .select(PATIENT_COLUMNS)
      .from(patients)
      .where(
        and(
          eq(patients.id, id),
          eq(patients.organizationId, organizationId),
          isNull(patients.deletedAt),
        ),
      )
      .limit(1);

    return patient;
  }

  async create(input: CreatePatientInput): Promise<PatientModel> {
    const [patient] = await this.db
      .insert(patients)
      .values({
        organizationId: input.organizationId,
        displayName: input.displayName,
      })
      .returning(PATIENT_COLUMNS);

    if (!patient) {
      throw new Error('Insert returned no row');
    }

    return patient;
  }

  async update(
    id: string,
    organizationId: string,
    input: UpdatePatientInput,
  ): Promise<PatientModel | undefined> {
    const [patient] = await this.db
      .update(patients)
      .set({ displayName: input.displayName, updatedAt: sql`now()` })
      .where(
        and(
          eq(patients.id, id),
          eq(patients.organizationId, organizationId),
          isNull(patients.deletedAt),
        ),
      )
      .returning(PATIENT_COLUMNS);

    return patient;
  }

  async delete(id: string, organizationId: string): Promise<boolean> {
    const rows = await this.db
      .update(patients)
      .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
      .where(
        and(
          eq(patients.id, id),
          eq(patients.organizationId, organizationId),
          isNull(patients.deletedAt),
        ),
      )
      .returning({ id: patients.id });

    return rows.length > 0;
  }
}
