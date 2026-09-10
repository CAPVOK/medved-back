import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    env: {
      NODE_ENV: 'staging',
      LOG_LEVEL: 'silent',
      TEST_STRING: 'test value',
      TEST_NUMBER: '42',
    },
  },
});
