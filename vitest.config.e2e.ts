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
      DATABASE_URL: 'postgres://medved:medved@localhost:5432/medved',
      LOG_LEVEL: 'silent',
    },
  },
});
