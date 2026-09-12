import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // e2e-файлы пишут в одну реальную БД и чистят таблицу друг за другом
    // (`resetDatabase` в `afterAll`); параллельный запуск (дефолт Vitest)
    // даёт гонку — один файл может очистить таблицу, пока другой ещё её
    // проверяет.
    fileParallelism: false,
    env: {
      NODE_ENV: 'staging',
      DATABASE_URL: 'postgres://medved:medved@localhost:5432/medved',
      LOG_LEVEL: 'silent',
    },
  },
});
