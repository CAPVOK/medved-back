import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ParseUuidPipe } from '../../core/validation/index.js';
import {
  createPatientSchema,
  type CreatePatientDto,
} from './dto/create-patient.dto.js';
import type { PatientResponseDto } from './dto/patient-response.dto.js';
import { PatientsService } from './patients.service.js';

@Controller('patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  findAll(): PatientResponseDto[] {
    return this.patientsService.findAll();
  }

  @Get(':patientId')
  findOne(
    @Param('patientId', ParseUuidPipe) patientId: string,
  ): PatientResponseDto {
    return this.patientsService.findOne(patientId);
  }

  @Post()
  create(
    @Body({ schema: createPatientSchema }) body: CreatePatientDto,
  ): PatientResponseDto {
    return this.patientsService.create(body);
  }
}
