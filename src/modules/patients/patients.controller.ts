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
import { ApiTags } from '@nestjs/swagger';
import { ApiDoc } from '../../core/openapi/index.js';
import { ParseUuidPipe } from '../../core/validation/index.js';
import { DEV_ORGANIZATION_ID } from './dev-tenant.js';
import { CreatePatientDto } from './dto/create-patient.dto.js';
import { PatientResponseDto } from './dto/patient-response.dto.js';
import { UpdatePatientDto } from './dto/update-patient.dto.js';
import { PatientsService } from './patients.service.js';

const PATIENT_ID_PARAM = {
  name: 'patientId',
  description: 'Идентификатор пациента.',
};

@ApiTags('Patients')
@Controller('patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  @ApiDoc({
    summary: 'Список пациентов',
    response: {
      status: 200,
      description: 'Список пациентов текущей организации.',
      type: [PatientResponseDto],
    },
  })
  findAll(): Promise<PatientResponseDto[]> {
    return this.patientsService.findAll(DEV_ORGANIZATION_ID);
  }

  @Get(':patientId')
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
    @Param('patientId', ParseUuidPipe) patientId: string,
  ): Promise<PatientResponseDto> {
    return this.patientsService.findOne(patientId, DEV_ORGANIZATION_ID);
  }

  @Post()
  @ApiDoc({
    summary: 'Создать пациента',
    response: {
      status: 201,
      description: 'Пациент создан.',
      type: PatientResponseDto,
    },
    errors: [{ status: 400, description: 'Данные не прошли валидацию.' }],
  })
  create(@Body() body: CreatePatientDto): Promise<PatientResponseDto> {
    return this.patientsService.create(body, DEV_ORGANIZATION_ID);
  }

  @Patch(':patientId')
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
    @Param('patientId', ParseUuidPipe) patientId: string,
    @Body() body: UpdatePatientDto,
  ): Promise<PatientResponseDto> {
    return this.patientsService.update(patientId, body, DEV_ORGANIZATION_ID);
  }

  @Delete(':patientId')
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
  delete(@Param('patientId', ParseUuidPipe) patientId: string): Promise<void> {
    return this.patientsService.delete(patientId, DEV_ORGANIZATION_ID);
  }
}
