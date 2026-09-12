import { Injectable } from '@nestjs/common';
import type { CreatePatientDto } from './dto/create-patient.dto.js';
import type { PatientResponseDto } from './dto/patient-response.dto.js';
import type { UpdatePatientDto } from './dto/update-patient.dto.js';
import { PatientNotFoundException } from './patients.errors.js';
import { PatientsRepository } from './persistence/patients.repository.js';
import type { PatientModel } from './persistence/patient.model.js';

@Injectable()
export class PatientsService {
  constructor(private readonly patientsRepository: PatientsRepository) {}

  async findAll(organizationId: string): Promise<PatientResponseDto[]> {
    const patients = await this.patientsRepository.findAll(organizationId);

    return patients.map(toResponseDto);
  }

  async findOne(
    patientId: string,
    organizationId: string,
  ): Promise<PatientResponseDto> {
    const patient = await this.patientsRepository.findById(
      patientId,
      organizationId,
    );

    if (!patient) {
      throw new PatientNotFoundException({
        logContext: { patientId, organizationId },
      });
    }

    return toResponseDto(patient);
  }

  async create(
    dto: CreatePatientDto,
    organizationId: string,
  ): Promise<PatientResponseDto> {
    const patient = await this.patientsRepository.create({
      organizationId,
      displayName: dto.displayName,
    });

    return toResponseDto(patient);
  }

  async update(
    patientId: string,
    dto: UpdatePatientDto,
    organizationId: string,
  ): Promise<PatientResponseDto> {
    const patient = await this.patientsRepository.update(
      patientId,
      organizationId,
      { displayName: dto.displayName },
    );

    if (!patient) {
      throw new PatientNotFoundException({
        logContext: { patientId, organizationId },
      });
    }

    return toResponseDto(patient);
  }

  async delete(patientId: string, organizationId: string): Promise<void> {
    const deleted = await this.patientsRepository.delete(
      patientId,
      organizationId,
    );

    if (!deleted) {
      throw new PatientNotFoundException({
        logContext: { patientId, organizationId },
      });
    }
  }
}

function toResponseDto(patient: PatientModel): PatientResponseDto {
  return {
    id: patient.id,
    displayName: patient.displayName,
    createdAt: patient.createdAt.toISOString(),
    updatedAt: patient.updatedAt.toISOString(),
  };
}
