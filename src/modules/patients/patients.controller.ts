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
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { ApiDoc } from '../../core/openapi/index.js';
import { ParseUuidPipe } from '../../core/validation/index.js';
import {
  CurrentIdentity,
  RequirePermission,
  type SessionIdentity,
} from '../identity/index.js';
import { CreatePatientDto } from './dto/create-patient.dto.js';
import { PatientResponseDto } from './dto/patient-response.dto.js';
import { UpdatePatientDto } from './dto/update-patient.dto.js';
import { PatientsService } from './patients.service.js';

const PATIENT_ID_PARAM = {
  name: 'patientId',
  description: 'Идентификатор пациента.',
};

@ApiTags('Patients')
@ApiCookieAuth('session')
@Controller('patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  @RequirePermission('patients:read')
  @ApiDoc({
    summary: 'Список пациентов',
    response: {
      status: 200,
      description: 'Список пациентов текущей организации.',
      type: [PatientResponseDto],
    },
  })
  findAll(
    @CurrentIdentity() identity: SessionIdentity,
  ): Promise<PatientResponseDto[]> {
    return this.patientsService.findAll(identity.organizationId);
  }

  @Get(':patientId')
  @RequirePermission('patients:read')
  @ApiDoc({
    summary: 'Получить пациента',
    params: [PATIENT_ID_PARAM],
    response: {
      status: 200,
      description: 'Пациент найден.',
      type: PatientResponseDto,
    },
    errors: [
      {
        status: 400,
        description: 'Идентификатор пациента имеет неверный формат.',
      },
      { status: 404, description: 'Пациент не найден.' },
    ],
  })
  findOne(
    @CurrentIdentity() identity: SessionIdentity,
    @Param('patientId', ParseUuidPipe) patientId: string,
  ): Promise<PatientResponseDto> {
    return this.patientsService.findOne(patientId, identity.organizationId);
  }

  @Post()
  @RequirePermission('patients:write')
  @ApiDoc({
    summary: 'Создать пациента',
    response: {
      status: 201,
      description: 'Пациент создан.',
      type: PatientResponseDto,
    },
    errors: [{ status: 400, description: 'Данные не прошли валидацию.' }],
  })
  create(
    @Body() body: CreatePatientDto,
    @CurrentIdentity() identity: SessionIdentity,
  ): Promise<PatientResponseDto> {
    return this.patientsService.create(body, identity.organizationId);
  }

  @Patch(':patientId')
  @RequirePermission('patients:write')
  @ApiDoc({
    summary: 'Обновить пациента',
    params: [PATIENT_ID_PARAM],
    response: {
      status: 200,
      description: 'Пациент обновлён.',
      type: PatientResponseDto,
    },
    errors: [
      { status: 400, description: 'Данные не прошли валидацию.' },
      { status: 404, description: 'Пациент не найден.' },
    ],
  })
  update(
    @CurrentIdentity() identity: SessionIdentity,
    @Param('patientId', ParseUuidPipe) patientId: string,
    @Body() body: UpdatePatientDto,
  ): Promise<PatientResponseDto> {
    return this.patientsService.update(
      patientId,
      body,
      identity.organizationId,
    );
  }

  @Delete(':patientId')
  @RequirePermission('patients:write')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDoc({
    summary: 'Удалить пациента',
    params: [PATIENT_ID_PARAM],
    response: { status: 204, description: 'Пациент удалён.' },
    errors: [
      {
        status: 400,
        description: 'Идентификатор пациента имеет неверный формат.',
      },
      { status: 404, description: 'Пациент не найден.' },
    ],
  })
  delete(
    @Param('patientId', ParseUuidPipe) patientId: string,
    @CurrentIdentity() identity: SessionIdentity,
  ): Promise<void> {
    return this.patientsService.delete(patientId, identity.organizationId);
  }
}
