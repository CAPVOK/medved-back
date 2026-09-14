import { LoggingModule } from './core/logging/index.js';
import { Module } from '@nestjs/common';

import { ConfigurationModule } from './config/index.js';
import { ErrorsModule } from './core/errors/index.js';
import { PatientsModule } from './modules/patients/index.js';

@Module({
  imports: [ConfigurationModule, LoggingModule, ErrorsModule, PatientsModule],
})
export class AppModule {}
