import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigurationModule } from '../../config/index.js';
import { DatabaseModule } from '../../database/index.js';
import { IdentityController } from './identity.controller.js';
import { IdentityGuard } from './identity.guard.js';
import { IdentityService } from './identity.service.js';
import { IdentityRepository } from './persistence/identity.repository.js';

@Module({
  imports: [ConfigurationModule, DatabaseModule],
  controllers: [IdentityController],
  providers: [
    IdentityRepository,
    IdentityService,
    { provide: APP_GUARD, useClass: IdentityGuard },
  ],
})
export class IdentityModule {}
