import { Module } from '@nestjs/common';

import { PatientsModule } from './modules/patients/patients.module.js';

@Module({
  imports: [PatientsModule],
})
export class AppModule {}
