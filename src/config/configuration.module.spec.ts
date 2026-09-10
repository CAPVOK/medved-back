import { Test } from '@nestjs/testing';

import { AppConfig } from './app-config.js';
import { ConfigurationModule } from './configuration.module.js';

describe('ConfigurationModule', () => {
  it('provides validated and typed application configuration', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigurationModule],
    }).compile();
    const config = moduleRef.get(AppConfig);

    expect(config.environment).toBe('staging');
    expect(config.port).toBe(3000);
    expect(config.testString).toBe('test value');
    expect(config.testNumber).toBe(42);
  });
});
