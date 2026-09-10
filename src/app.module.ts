import { Module } from '@nestjs/common';

import { ConfigurationModule } from './config/configuration.module.js';
import { PatientsModule } from './modules/patients/patients.module.js';

@Module({
  imports: [ConfigurationModule, PatientsModule],
})
export class AppModule {}
