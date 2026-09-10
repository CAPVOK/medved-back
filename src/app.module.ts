import { Module } from '@nestjs/common';

import { ConfigurationModule } from './config/configuration.module.js';
import { ErrorsModule } from './core/errors/index.js';
import { LoggingModule } from './core/logging/logging.module.js';
import { PatientsModule } from './modules/patients/patients.module.js';

@Module({
  imports: [ConfigurationModule, LoggingModule, ErrorsModule, PatientsModule],
})
export class AppModule {}
