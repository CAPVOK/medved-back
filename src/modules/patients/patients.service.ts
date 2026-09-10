import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { CreatePatientDto } from './dto/create-patient.dto.js';
import type { PatientResponseDto } from './dto/patient-response.dto.js';
import { PatientNotFoundException } from './patients.errors.js';

@Injectable()
export class PatientsService {
  private readonly patients = new Map<string, PatientResponseDto>();

  findAll(): PatientResponseDto[] {
    return [...this.patients.values()];
  }

  findOne(patientId: string): PatientResponseDto {
    const patient = this.patients.get(patientId);

    if (!patient) {
      throw new PatientNotFoundException({ logContext: { patientId } });
    }

    return patient;
  }

  create(dto: CreatePatientDto): PatientResponseDto {
    const patient = {
      id: randomUUID(),
      displayName: dto.displayName,
      createdAt: new Date().toISOString(),
    } satisfies PatientResponseDto;

    this.patients.set(patient.id, patient);

    return patient;
  }
}
