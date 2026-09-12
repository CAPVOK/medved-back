/**
 * TODO(identity): заменить на organizationId из auth guard/сессии.
 *
 * Identity-модуль не спроектирован (baseline §7 Provisional), поэтому
 * запросам пока некуда взять реальный tenant. Константа держит колонку
 * `organization_id` NOT NULL честной, а не превращает multi-tenancy в фикцию,
 * размазанную по контроллеру — при появлении auth меняется одно место.
 */
export const DEV_ORGANIZATION_ID = '00000000-0000-4000-8000-000000000001';
