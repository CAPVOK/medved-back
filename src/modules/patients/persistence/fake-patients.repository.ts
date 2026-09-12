import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';

import type { PatientModel } from './patient.model.js';
import {
  type CreatePatientInput,
  PatientsRepository,
  type UpdatePatientInput,
} from './patients.repository.js';

/**
 * Fake-реализация `PatientsRepository` для юнит-тестов
 */
@Injectable()
export class FakePatientsRepository extends PatientsRepository {
  private readonly patients = new Map<string, PatientModel>();

  async findAll(organizationId: string): Promise<PatientModel[]> {
    return [...this.patients.values()].filter(
      (patient) => patient.organizationId === organizationId,
    );
  }

  async findById(
    id: string,
    organizationId: string,
  ): Promise<PatientModel | undefined> {
    const patient = this.patients.get(id);

    return patient?.organizationId === organizationId ? patient : undefined;
  }

  async create(input: CreatePatientInput): Promise<PatientModel> {
    const now = new Date();
    const patient: PatientModel = {
      id: randomUUID(),
      organizationId: input.organizationId,
      displayName: input.displayName,
      createdAt: now,
      updatedAt: now,
    };

    this.patients.set(patient.id, patient);

    return patient;
  }

  async update(
    id: string,
    organizationId: string,
    input: UpdatePatientInput,
  ): Promise<PatientModel | undefined> {
    const existing = await this.findById(id, organizationId);

    if (!existing) {
      return undefined;
    }

    const updated: PatientModel = {
      ...existing,
      displayName: input.displayName,
      updatedAt: new Date(),
    };

    this.patients.set(id, updated);

    return updated;
  }

  async delete(id: string, organizationId: string): Promise<boolean> {
    const existing = await this.findById(id, organizationId);

    if (!existing) {
      return false;
    }

    this.patients.delete(id);

    return true;
  }
}
