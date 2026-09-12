import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { PatientsController } from './patients.controller.js';
import { PatientsService } from './patients.service.js';
import {
  DrizzlePatientsRepository,
  PatientsRepository,
} from './persistence/patients.repository.js';

@Module({
  imports: [DatabaseModule],
  controllers: [PatientsController],
  providers: [
    PatientsService,
    { provide: PatientsRepository, useClass: DrizzlePatientsRepository },
  ],
})
export class PatientsModule {}
