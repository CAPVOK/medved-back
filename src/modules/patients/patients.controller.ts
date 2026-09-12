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
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponse } from '../../core/errors/index.js';
import { ParseUuidPipe } from '../../core/validation/index.js';
import { DEV_ORGANIZATION_ID } from './dev-tenant.js';
import { CreatePatientDto } from './dto/create-patient.dto.js';
import { PatientResponseDto } from './dto/patient-response.dto.js';
import { UpdatePatientDto } from './dto/update-patient.dto.js';
import { PatientsService } from './patients.service.js';

@ApiTags('Patients')
@Controller('patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  @ApiOperation({ summary: 'Список пациентов' })
  @ApiResponse({
    status: 200,
    description: 'Список пациентов текущей организации.',
    type: [PatientResponseDto],
  })
  findAll(): Promise<PatientResponseDto[]> {
    return this.patientsService.findAll(DEV_ORGANIZATION_ID);
  }

  @Get(':patientId')
  @ApiOperation({ summary: 'Получить пациента' })
  @ApiParam({ name: 'patientId', description: 'Идентификатор пациента.' })
  @ApiResponse({
    status: 200,
    description: 'Пациент найден.',
    type: PatientResponseDto,
  })
  @ApiErrorResponse(400, 'Идентификатор пациента имеет неверный формат.')
  @ApiErrorResponse(404, 'Пациент не найден.')
  findOne(
    @Param('patientId', ParseUuidPipe) patientId: string,
  ): Promise<PatientResponseDto> {
    return this.patientsService.findOne(patientId, DEV_ORGANIZATION_ID);
  }

  @Post()
  @ApiOperation({ summary: 'Создать пациента' })
  @ApiResponse({
    status: 201,
    description: 'Пациент создан.',
    type: PatientResponseDto,
  })
  @ApiErrorResponse(400, 'Данные не прошли валидацию.')
  create(@Body() body: CreatePatientDto): Promise<PatientResponseDto> {
    return this.patientsService.create(body, DEV_ORGANIZATION_ID);
  }

  @Patch(':patientId')
  @ApiOperation({ summary: 'Обновить пациента' })
  @ApiParam({ name: 'patientId', description: 'Идентификатор пациента.' })
  @ApiResponse({
    status: 200,
    description: 'Пациент обновлён.',
    type: PatientResponseDto,
  })
  @ApiErrorResponse(400, 'Данные не прошли валидацию.')
  @ApiErrorResponse(404, 'Пациент не найден.')
  update(
    @Param('patientId', ParseUuidPipe) patientId: string,
    @Body() body: UpdatePatientDto,
  ): Promise<PatientResponseDto> {
    return this.patientsService.update(patientId, body, DEV_ORGANIZATION_ID);
  }

  @Delete(':patientId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Удалить пациента' })
  @ApiParam({ name: 'patientId', description: 'Идентификатор пациента.' })
  @ApiResponse({ status: 204, description: 'Пациент удалён.' })
  @ApiErrorResponse(400, 'Идентификатор пациента имеет неверный формат.')
  @ApiErrorResponse(404, 'Пациент не найден.')
  delete(@Param('patientId', ParseUuidPipe) patientId: string): Promise<void> {
    return this.patientsService.delete(patientId, DEV_ORGANIZATION_ID);
  }
}
