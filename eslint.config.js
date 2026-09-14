import js from '@eslint/js';
import vitest from '@vitest/eslint-plugin';
import importX from 'eslint-plugin-import-x';
import nPlugin from 'eslint-plugin-n';
import promise from 'eslint-plugin-promise';
import unicorn from 'eslint-plugin-unicorn';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'src/database/migrations/**'],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,
  importX.flatConfigs.recommended,
  importX.flatConfigs.typescript,
  unicorn.configs['flat/recommended'],
  nPlugin.configs['flat/recommended-module'],
  promise.configs['flat/recommended'],

  {
    // Только `.ts`: `eslint.config.js` — сам конфиг линтера, не входит в
    // `tsconfig.json` и не нуждается в type-aware проверке.
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
      },
    },
    settings: {
      'import-x/resolver': {
        typescript: { project: './tsconfig.json' },
      },
      // То же минимальное значение, что и `engines.node` в package.json:
      // Node ≥22.16, где `import.meta.dirname` уже стабилен (backport из 24),
      // как и `toSorted()` и `AsyncLocalStorage`.
      node: { version: '>=22.16.0' },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',

      // Легитимный паттерн Nest: `@Module class Foo {}`, `abstract class
      // Repository {}` + `class DrizzleRepository extends Repository {}` в
      // одном файле (см. patients.repository.ts, error-reporter.ts).
      '@typescript-eslint/no-extraneous-class': [
        'error',
        { allowWithDecorator: true },
      ],

      // Путает произвольный метод `.catch()` (например,
      // `ExceptionFilter.catch(exception, host)`) с `Promise.prototype.catch`.
      'promise/valid-params': 'off',

      // `unicorn` recommended переименовывает по словарю без учёта контекста
      // — `PatientsRepository` → `PatientsRepo`, `ConfigurationModule` →
      // `ConfigModule` и т.п. Repository/Module/Options — устоявшиеся термины
      // паттерна и Nest, сокращать их вредно для читаемости.
      'unicorn/prevent-abbreviations': 'off',
      // Однострочный `/** ... */` — стиль проекта для коротких JSDoc-заметок.
      'unicorn/single-line-block-comment-style': 'off',
      'unicorn/filename-case': 'off',
      'unicorn/no-null': 'off',
      'unicorn/catch-error-name': 'off',
      'unicorn/prefer-await': 'off', // конфликтует с `.catch()` на промисе для теста ошибки
      'unicorn/no-array-callback-reference': 'off',
      'unicorn/consistent-boolean-name': 'off',
      'unicorn/no-non-function-verb-prefix': 'off', // `deleteResponse`/`getResponse` — переменные-ответы в тестах, не функции
      'unicorn/no-await-expression-member': 'off',
      'unicorn/prefer-iterator-to-array': 'off',
      'unicorn/name-replacements': 'off', // `Repository`, `Module`, `Options`, `db` — устоявшиеся термины, не сокращения
      'unicorn/no-this-outside-of-class': 'off', // fluent-моки в тестах: `{ status() { ...; return this; } }`
      'unicorn/consistent-class-member-order': 'off', // публичный вход перед приватными деталями — осознанный порядок
      'unicorn/require-array-sort-compare': 'off', // массивы строк; лексикографический sort без компаратора корректен

      'n/no-unpublished-import': 'off', // devDependencies в скриптах/тестах — норма
      // Плагин требует ровно Node 24.0.0 для этой фичи независимо от
      // `settings.node.version` — сообщение само упоминает backport в 22.16,
      // на который мы и рассчитываем (см. `engines.node`).
      'n/no-unsupported-features/node-builtins': [
        'error',
        { ignores: ['import.meta.dirname'] },
      ],

      'import-x/no-duplicates': 'error',
      'import-x/no-cycle': 'error',
      'import-x/no-unassigned-import': 'error',
      'import-x/no-empty-named-blocks': 'error',
      'import-x/newline-after-import': 'error',

      'unicorn/no-array-sort': 'error',

      // Сортирует только члены внутри одного `{ A, B }` (см. `patients.
      // repository.ts`); порядок самих import-операторов не трогается —
      // `import-x` для него нет готового правила группировки.
      'sort-imports': ['error', { ignoreDeclarationSort: true }],
    },
  },

  {
    files: ['**/*.spec.ts', '**/*.e2e-spec.ts'],
    plugins: { vitest },
    rules: {
      ...vitest.configs.recommended.rules,
    },
  },

  {
    // Сам этот файл: та же поправка на backport `import.meta.dirname`, что
    // и для `.ts` выше — здесь нет `parserOptions.project`, поэтому override
    // не наследуется автоматически.
    files: ['eslint.config.js'],
    rules: {
      'n/no-unsupported-features/node-builtins': [
        'error',
        { ignores: ['import.meta.dirname'] },
      ],
      // Стандартный паттерн flat-config пакетов (`typescript-eslint`,
      // `eslint-plugin-import-x`): default export с тем же составом, что и
      // named exports, — для удобства импорта. Не ошибка конфигурации.
      'import-x/no-named-as-default': 'off',
      'import-x/no-named-as-default-member': 'off',
    },
  },
);
