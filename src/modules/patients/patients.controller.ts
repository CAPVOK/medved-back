import { Controller, Get, Param } from '@nestjs/common';
import { PatientsService } from './patients.service.js';

@Controller('patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  findAll(): string {
    return this.patientsService.findAll();
  }

  @Get(':patientId')
  findOne(@Param('patientId') patientId: string): string {
    return this.patientsService.findOne(patientId);
  }
}
