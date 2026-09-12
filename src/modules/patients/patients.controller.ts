import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ParseUuidPipe } from '../../core/validation/index.js';
import { DEV_ORGANIZATION_ID } from './dev-tenant.js';
import {
  createPatientSchema,
  type CreatePatientDto,
} from './dto/create-patient.dto.js';
import type { PatientResponseDto } from './dto/patient-response.dto.js';
import {
  updatePatientSchema,
  type UpdatePatientDto,
} from './dto/update-patient.dto.js';
import { PatientsService } from './patients.service.js';

@Controller('patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  findAll(): Promise<PatientResponseDto[]> {
    return this.patientsService.findAll(DEV_ORGANIZATION_ID);
  }

  @Get(':patientId')
  findOne(
    @Param('patientId', ParseUuidPipe) patientId: string,
  ): Promise<PatientResponseDto> {
    return this.patientsService.findOne(patientId, DEV_ORGANIZATION_ID);
  }

  @Post()
  create(
    @Body({ schema: createPatientSchema }) body: CreatePatientDto,
  ): Promise<PatientResponseDto> {
    return this.patientsService.create(body, DEV_ORGANIZATION_ID);
  }

  @Patch(':patientId')
  update(
    @Param('patientId', ParseUuidPipe) patientId: string,
    @Body({ schema: updatePatientSchema }) body: UpdatePatientDto,
  ): Promise<PatientResponseDto> {
    return this.patientsService.update(patientId, body, DEV_ORGANIZATION_ID);
  }

  @Delete(':patientId')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @Param('patientId', ParseUuidPipe) patientId: string,
  ): Promise<void> {
    return this.patientsService.delete(patientId, DEV_ORGANIZATION_ID);
  }
}
