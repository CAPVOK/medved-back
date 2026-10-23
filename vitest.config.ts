import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`.
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    env: {
      // Unit-прогон не должен зависеть от локального `.env`: `process.env`
      // перекрывает значения из файла, поэтому конфигурация детерминирована
      // и на машине разработчика, и в CI. Соединение не открывается.
      NODE_ENV: 'staging',
      DATABASE_URL: 'postgres://127.0.0.1:5432/medved_unit_test',
      TEST_STRING: 'test value',
      TEST_NUMBER: '42',
    },
  },
});
