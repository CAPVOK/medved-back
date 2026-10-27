# Архитектурный baseline проекта Medved

> Статус: **канонический межрепозиторный baseline**.
>
> Актуализирован: 2026-10-23.
>
> Причины и альтернативы значимых решений хранятся в [ADR](docs/adr/).
> Карта остальных документов — [docs/README.md](docs/README.md).

---

## 1. Статусы решений

| Статус | Значение |
|---|---|
| **Accepted** | Решение принято и обязательно для реализации. Изменяется после обсуждения и через ADR. |
| **Provisional** | Направление выбрано, но детали или границы ещё не спроектированы. |
| **Deferred** | Решение намеренно не принимается сейчас; компонент не входит в обязательный стек. |
| **Required before production** | Обязательный release gate до работы с реальными пользовательскими или медицинскими данными. |

---

## 2. Контекст и принципы

### Accepted

- MVP — организатор медицинских данных для частного врача.
- Первый MVP ведёт пациентов, приёмы, диагнозы, документы, назначения; загрузка и доступ к документам независимы от OCR.
- Общая история изменений и OCR/extraction, лабораторные результаты, нормализация, динамика показателей, пользовательские диапазоны и производные отчёты отложены за пределы первого MVP — [ADR-0009](docs/adr/0009-core-mvp-without-document-processing.md).
- MVP не ставит диагнозы и не формирует лечебные рекомендации.
- Первый реалистичный размер команды — 1–2 разработчика.
- Даже частный врач работает внутри `Organization`, чтобы сохранить путь к модели клиники.
- Production-инфраструктура и первичные базы персональных данных размещаются в РФ.
- На staging и в разработке используются только synthetic/test data.

Основной принцип: строить корректные границы с первого дня, но не добавлять инфраструктуру без конкретной потребности. Tenant isolation, runtime validation, идемпотентность и безопасность не нарушаются ради быстрого CRUD.

---

## 3. Общая архитектура

### Accepted

```text
Browser
   ├──── HTTPS ────► SvelteKit web
   └──── HTTPS ────► NestJS + Fastify API (включая файлы)
                           ├──── PostgreSQL
                           └──── private S3-compatible storage

Deferred, при внедрении processing:
NestJS ──── RabbitMQ ────► Python worker
        ◄──── result/error ─────┘
```

- SvelteKit отвечает за UI и SSR, но не владеет бизнес-логикой.
- NestJS — основной business backend и modular monolith.
- Python worker — отдельный service boundary технической обработки документов; его реализация отложена вместе с OCR.
- PostgreSQL владеет основной бизнес-моделью.
- S3 хранит исходные файлы и крупные технические артефакты.
- RabbitMQ для OCR отложен; при внедрении переносит команды и уведомления, но не файлы и не крупный OCR payload.

### Provisional

Nest владеет server-side session; локальный вход закрытого пилота принят в ADR-0010.

---

## 4. Репозитории

### Accepted — [ADR-0001](docs/adr/0001-polyrepo.md)

Используется polyrepo:

```text
medved-front
medved-back
medved-docproc     # при начале Python pipeline
medved-infra       # при появлении общей deployment infrastructure
```

Причина — осознанная изоляция компонентов, независимая история и возможность разделить ownership. Независимый deployment сам по себе не является уникальным преимуществом polyrepo.

Цена решения:

- cross-repository изменения нельзя сделать одним атомарным commit;
- OpenAPI и RabbitMQ contracts требуют версий и compatibility checks;
- локальная инфраструктура должна иметь одного явного владельца;
- порядок выпуска связанных изменений должен быть документирован.

Каждый runtime repository имеет собственные CI/CD pipeline, Docker image и release lifecycle. Shared-contracts repository на старте не создаётся.

### Provisional

Механизм доставки OpenAPI schema во frontend — registry artifact, package или иной versioned artifact — выбирается до первой межрепозиторной генерации клиента.

---

## 5. Frontend

### Accepted

- SvelteKit + TypeScript.
- Generated TypeScript API client из versioned OpenAPI contract.
- Permissions/capabilities используются для UX, но frontend не является security boundary.
- Frontend не дублирует resource-policy бизнес-логику.
- Ручное дублирование backend DTO и принятие решений по тексту ошибки запрещены.

---

## 6. Основной backend

### Accepted

- Node.js + TypeScript.
- NestJS с `FastifyAdapter`.
- Modular monolith: один deployable API, разделённый на бизнес-модули.
- Feature-first структура на основе Nest modules, controllers, providers и dependency injection.
- Controller ограничен HTTP concerns, validation, mapping и делегированием.
- Injectable service/provider реализует business operations и orchestration.
- При появлении persistence repository скрывает Drizzle от controller и business service.

```text
Nest module
  ├── controller → service/provider
  ├── models/policies       # только при появлении реальной логики
  └── persistence
        └── repository → Drizzle
```

Repository — persistence boundary, а не обязательный generic CRUD wrapper для каждой таблицы. Он добавляется вместе с реальной persistence-задачей и отражает потребности бизнес-операций.

Конкретный способ repository DI — class, abstract class или interface с runtime token — выбирается при реализации первого repository. Placeholder interfaces и tokens заранее не создаются.

Commands и queries разделяются логически. Полноценный CQRS framework на старте не используется.

---

## 7. Nest-модули и domain model

### Accepted — [ADR-0005](docs/adr/0005-nest-native-module-architecture.md)

Приложение организуется по бизнес-capabilities, а не по глобальным техническим слоям:

```text
src/modules/patients/
├── patients.module.ts
├── patients.controller.ts
├── patients.service.ts
├── schemas/
├── models/
└── persistence/       # появляется только вместе с реальной БД
```

- Простому модулю достаточно module/controller/service; пустые слои не создаются.
- Models, policies и отдельные use-case providers извлекаются при появлении поведения, которое неуместно держать в одном service.
- Модуль экспортирует только provider/facade, составляющий его публичный API.
- Другие модули не импортируют внутренние файлы модуля.
- Межмодульное взаимодействие идёт через экспортируемые providers/facades или явные events.
- Global modules и `forwardRef()` не используются для маскировки неясных границ или циклических зависимостей.

### Provisional

Предварительные capability areas:

```text
Identity / Access
Organizations
Patients
Documents
Laboratory
Normalization
Reference Ranges
Consultations
Reports
Audit
```

Это не утверждённая карта Nest-модулей. Особенно требуют проектирования ownership и границы `Documents`, `Laboratory`, `Normalization` и `Reference Ranges`.

### Deferred

Billing, Notifications, Integrations, Subscriptions и Entitlements.

---

## 8. Database и multi-tenancy

### Accepted

- PostgreSQL, Drizzle ORM и Drizzle Kit.
- Основная медицинская и бизнес-модель хранится реляционно.
- `jsonb` допустим для вспомогательных данных, но не заменяет domain model.
- `Organization`, `User` и `Membership` — разные сущности.
- Роль назначается membership, а не user.
- Tenant-owned сущности содержат `organization_id`.
- Tenant isolation проверяется authorization policy; deny by default.
- Repository — единственный слой, обращающийся к Drizzle; `organization_id` входит в каждый запрос repository к tenant-owned таблице.

`organization_id` берётся только из проверенного session/membership context (ADR-0010).

Предварительные сущности:

```text
organizations, users, memberships
patients, encounters, diagnoses, documents, medical_orders
audit_events # обязателен до production

Deferred: patient_change_events
lab_reports, observations, indicators, indicator_aliases
units, indicator_units, reference_ranges, document_processing_jobs, outbox_events

sessions, password_credentials, auth_rate_limits # ADR-0010
```

Это не утверждённая database schema.

### Provisional

- Один user сможет иметь несколько memberships.
- В пилоте организация определяется единственным активным membership; переключение отложено.
- «Patient assigned to doctor» — только пример policy, не принятое продуктовое требование.

---

## 9. HTTP API и contracts

### Accepted

- REST, OpenAPI и namespace `/api/v1`.
- `class-validator` + `class-transformer` для runtime validation HTTP DTO; `@nestjs/swagger` сканирует контроллеры и генерирует OpenAPI-документ — [ADR-0007](docs/adr/0007-http-validation-and-openapi.md).
- Generated frontend client.
- Единый typed error contract — [ADR-0006](docs/adr/0006-error-contract.md).
- `requestId` для каждого запроса, в теле ответа и в заголовке `x-request-id`.

```json
{
  "error": {
    "code": "PATIENT_NOT_FOUND",
    "message": "Пациент не найден.",
    "requestId": "opaque-id"
  }
}
```

`details` присутствует только при `VALIDATION_FAILED` и содержит `{ field, code, message }` по каждому нарушению.

`message` формирует backend как готовый человекочитаемый текст, поэтому frontend отображает любую ошибку, включая неизвестную ему. Ветвление логики допустимо только по `code` и HTTP semantics; парсинг `message` запрещён.

Коды входят в публичный API contract: переименование — breaking change наравне со сменой URL.

Непредвиденная ошибка всегда отдаётся как `INTERNAL_ERROR` с нейтральным текстом; детали остаются в логах. Отвергнутое значение поля не попадает ни в ответ, ни в логи.

### Provisional

- Публикация schema artifacts и compatibility rules.
- Pagination, filtering, idempotency-key и concurrency-control conventions.

---

## 10. Authentication и sessions

### Accepted — [ADR-0010](docs/adr/0010-local-authentication-for-closed-pilot.md)

- Закрытый пилот: локальный email/password вход, выдача доступа оператором.
- Nest владеет auth/session flow; PostgreSQL хранит серверные сессии.
- Argon2id; начальный пароль обязательно меняется перед доступом к данным.
- Cookie HttpOnly, Secure на HTTPS, SameSite=Lax, Path=/, без Domain.
- Same-origin routing и Origin + custom-header CSRF protection.
- Смена/сброс пароля отзывают все сессии; блокировка проверяется на запросах.
- Один личный кабинет врача, один активный membership, роль doctor.
- Browser не хранит access/refresh tokens; Redis не нужен.
- Стабильный user.id отделён от локальных credentials.

### Deferred

Keycloak/OIDC, самостоятельная регистрация, email recovery, MFA, сотрудники
и переключение организаций. При переходе на Keycloak потребуется отдельный
план миграции credentials и сессий; ownership ресурсов сохраняется.

---

## 11. Authorization

### Accepted

```text
Authentication
  → Organization membership
  → Permission
  → Resource policy
  → Use case
```

- Авторизация принадлежит приложению, а не Keycloak.
- Модель: `Organization + Membership + Role + Permission + Resource Policy`.
- Проверяется permission, а не строковое сравнение роли там, где возможно.
- Backend всегда повторяет проверки.
- Backend может возвращать resource capabilities, чтобы frontend не воспроизводил policy.
- Отдельный authorization engine на старте не используется.

### Provisional

В пилоте doctor имеет patients:read и patients:write (ADR-0010).
Дополнительные роли, назначения пациентов и capabilities contract отложены.

---

## 12. File upload и доступ

### Accepted — [ADR-0003](docs/adr/0003-document-upload-quarantine.md)

Browser загружает, просматривает и скачивает документы через Nest API. Nest передаёт файлы потоком между browser и private S3, без загрузки файла целиком в память. Browser не получает S3 credentials или прямые ссылки на S3. Backend проверяет tenant membership, permission и resource policy перед каждой операцией.

1. Nest проверяет доступ к пациенту и соответствие необязательного encounter тому же пациенту и tenant.
2. Nest назначает случайные document ID и S3 key, определяет автора из authenticated context, ограничивает фактически принимаемый размер и потоково загружает файл в S3.
3. После успешного сохранения объекта Nest регистрирует `Document` с фактическим `size_bytes` и заявленным `mime_type` (nullable). MIME не считается доказательством формата.
4. После DB commit файл доступен через авторизованный backend endpoint независимо от OCR/extraction.

У `Document` нет upload, validation или processing статусов. Ошибка загрузки возвращается в HTTP response без создания незавершённой строки документа. Выдача файла по умолчанию — attachment с безопасным Content-Type; активный непроверенный контент не отдаётся на origin приложения. Встроенный viewer требует отдельного ограничения поддерживаемых форматов и изоляции.

Удаление документа выставляет `deleted_at` и запрещает новые запросы содержимого. Физическое удаление объекта выполняется надёжным фоновым заданием с retries по retention policy. PostgreSQL и S3 не имеют общей транзакции: прерванные загрузки, orphan objects и сбои DB commit требуют cleanup/reconciliation. Сроки хранения и судьба извлечённых медицинских данных определяются отдельно.

### Deferred

Отдельная проверка содержимого, quarantine lifecycle и malware scanner отложены. Файлы остаются недоверенными; наличие файла и MIME не гарантирует безопасность или пригодность для обработки.

---

## 13. Document processing и RabbitMQ

### Accepted — [ADR-0008](docs/adr/0008-documents-independent-from-processing.md)

- Documents владеет хранением и доступом к файлам и не зависит от OCR/extraction capability.
- OCR/extraction запускается отдельной операцией после регистрации документа. Задания, статусы, retries и результаты принадлежат processing capability; ошибка или отсутствие обработки не влияет на доступность исходного документа.
- Processing использует публичный API/provider Documents для авторизованного доступа к исходному файлу. Documents не импортирует processing module.

### Deferred — реализация OCR/extraction вне первого MVP

Описания ниже — ориентиры будущего pipeline, не утверждённая schema или
обязательный стек текущего MVP. Граница независимости Documents из ADR-0008
остаётся принятой. См. [ADR-0009](docs/adr/0009-core-mvp-without-document-processing.md).

- Python выполняет OCR, table/entity extraction и формирует технический extraction result.
- Python не владеет business rules и application domain model.
- Python не читает и не пишет основную application PostgreSQL.
- Node отправляет versioned processing commands; Python возвращает versioned processing result/failure. Отдельного validation job нет.
- Processing обрабатывает файл как недоверенный ввод; неподдерживаемый формат и ошибки разбора завершают задание ошибкой, не меняя документ.
- Node валидирует результат и преобразует его в собственную domain model.
- Файлы и крупные OCR/extraction artifacts остаются в S3.
- RabbitMQ содержит identifiers, version/correlation metadata и ссылки, но не файлы и не крупный OCR text.
- Producer и consumer независимо валидируют сообщения.
- JSON Schema достаточно на старте; Protobuf не нужен.

```text
requestId, documentId, jobId, messageId, contractVersion
```

Идентификаторы opaque; PII и medical values запрещены в routing keys.

### Provisional

Ручной или автоматический trigger запуска обработки, exchange/queue/routing keys, payload schemas, compatibility rules, result format/retention и retry taxonomy.

---

## 14. Надёжность async pipeline

### Deferred — pipeline не входит в первый MVP

При его внедрении требования надёжности остаются обязательными:

- At-least-once delivery учитывается явно.
- Consumers идемпотентны с первого рабочего pipeline.
- `messageId`/`jobId`, unique constraints и детерминированные side effects защищают от дублей.
- Временные ошибки получают bounded retry с backoff.
- Permanent errors не повторяются бесконечно.
- После исчерпания retries сообщение попадает в DLQ.
- DLQ имеет alert и runbook повторной обработки.

### Accepted — [ADR-0004](docs/adr/0004-transactional-outbox.md)

Transactional outbox требуется при внедрении document-processing pipeline,
не для обычной загрузки и хранения документа. В текущем MVP его реализация
отложена; надёжная фоновая очистка S3 проектируется отдельно:

```text
BEGIN
  change business state
  insert outbox event
COMMIT

outbox publisher → publish with confirms → mark delivered
```

Если DB commit прошёл, а RabbitMQ недоступен, задание остаётся в outbox. Publisher допускает retry; duplicate delivery нейтрализуется consumer idempotency.

В направлении Python → Node worker подтверждает исходное сообщение только после надёжного сохранения результата и publisher confirm result/error. Полный failure protocol определяется вместе с message contract.

---

## 15. Infrastructure

### Accepted

- Selectel как основной cloud provider.
- Managed PostgreSQL, S3-compatible Object Storage и Selectel Container Registry.
- Docker для runtime-компонентов.
- Docker Compose для local и начального VM deployment.
- Окружения: `local`, `staging`, `production`.
- Конфигурация backend загружается через `@nestjs/config` и валидируется Zod при старте; невалидная конфигурация блокирует запуск.
- Код получает конфигурацию через типизированные Nest providers, а не через разрозненные обращения к `process.env`.
- Для development/staging допустимы игнорируемые Git `.env`-файлы. В production чтение `.env` отключено: значения поступают только из runtime environment/protected secret mechanism.
- Runtime environment variables имеют приоритет над локальными файлами. `NODE_ENV` задаётся средой запуска и выбирает environment-specific файл до bootstrap приложения.
- Staging изолирован и содержит только synthetic data.
- Stateful medical data не хранится на application VM.
- PostgreSQL и RabbitMQ не публикуются в интернет.
- Keycloak отложен; при внедрении его admin endpoints требуют отдельного ограничения доступа.

Для первого MVP локальная инфраструктура предоставляет PostgreSQL и MinIO; Keycloak отложен. RabbitMQ добавляется при начале processing pipeline. Способ запуска приложений определяется при создании repository scaffold.

### Provisional

- Same-origin routing принято в ADR-0010; конкретный production reverse proxy выбирается при deployment.
- Владелец общего local Compose до появления `medved-infra`.
- Backup/restore для RabbitMQ и Keycloak configuration.
- VM topology, persistent volumes, RPO/RTO и disaster recovery.

### Deferred

Kubernetes рассматривается только при измеримой потребности в нескольких узлах, autoscaling, rolling deployment или сложной оркестрации.

Проверенные предпосылки:

- [Selectel API: Managed Databases, Object Storage и Container Registry](https://docs.selectel.ru/api/)
- [PostgreSQL backups и PITR](https://docs.selectel.ru/managed-databases/postgresql/backups/)

---

## 16. CI/CD и migrations

### Accepted

Pull request: lint, typecheck, tests, secret/static security checks и build.

Main branch:

```text
build immutable image
→ push Git-SHA tag
→ deploy staging
→ migration step
→ health/smoke checks
```

- Production deploy требует manual approval.
- `latest` не используется как production version.
- Миграции — отдельный step, не часть старта каждого API instance.
- Runtime и migration DB roles разделены; runtime role не имеет DDL privileges.
- Базовые инструменты: Renovate, Trivy, Gitleaks и Semgrep.
- Critical/high finding блокирует release либо требует документированного исключения с владельцем и сроком.

API предоставляет `/health/live` и `/health/ready`. Readiness не должна выключать весь API из-за некритичной подсистемы.

---

## 17. Observability и logging

### Accepted

- Structured JSON logs через `pino`.
- `requestId`, `jobId`, `documentId` и технические error codes.
- Единая точка обработки ошибок логирует каждую ошибку один раз: 4xx как `warn`, 5xx как `error`.
- Тела запроса и ответа не логируются.
- Централизованный сбор production logs в инфраструктуре РФ.
- Allowlist полей и redaction до записи.
- Запрещены ФИО, диагнозы, medical values, OCR text, содержимое документов, cookies, authorization headers и tokens.
- Identifiers не помещаются в URL query params и high-cardinality metric labels.

Opaque `userId`, `organizationId` и `documentId` допустимы только в контролируемых логах с ограниченным доступом и retention; они не считаются анонимными.

### Deferred — [ADR-0002](docs/adr/0002-error-monitoring-deferred.md)

Error-monitoring platform не выбрана. Sentry SaaS не входит в обязательный стек: его стандартные регионы хранения находятся вне РФ, а telemetry требует отдельной privacy/legal оценки.

До production выбирается in-RF/self-hosted решение либо документируется продолжение без отдельного error tracker.

Источник: [International Data Transfers with Sentry](https://sentry.io/astro-assets/resources/legal/International-Data-Transfers-With-Sentry-2024-01-19.pdf).

### Deferred

OpenTelemetry Collector, Prometheus, Loki, Tempo, Grafana и Grafana Alerting — кандидаты, а не зафиксированный стек. Они выбираются по отдельному ADR при появлении эксплуатационных требований.

Минимальные production alerts: API unavailable, 5xx spike, PostgreSQL unavailable и low disk. DLQ, continuously growing queue и document-processing failure rate добавляются при внедрении pipeline.

---

## 18. Security и audit

### Accepted

- HTTPS only, HSTS, security headers, CORS allowlist и CSP.
- Secure/HttpOnly cookies; SameSite и CSRF уточняются вместе с BFF.
- Rate limits, request/file size limits и strict validation.
- Private networking и least privilege.
- Secrets поступают через protected CI/environment mechanism; реальные secrets не хранятся в Git.
- PostgreSQL использует SSL, backups и PITR; restore проверяется практически.
- S3 private; пользовательские upload/view/download только через Nest API с authorization и потоковой передачей.
- RabbitMQ использует отдельные producer/consumer credentials и vhost permissions.
- При внедрении Keycloak его admin access ограничивается, admin MFA обязателен.

Audit log обязателен с первого production release и отделён от application logs. Для него нет application update/delete API, а runtime DB privileges препятствуют изменению обычным приложением. Это append-only control, но не защита от привилегированного DBA.

Audit покрывает создание/изменение/просмотр пациента и upload/download/delete документа. Исправление извлечённого результата и генерация отчёта добавляются при внедрении соответствующих фич.

---

## 19. Compliance release gate

### Required before production

До подтверждённой профильным юристом compliance matrix запрещены production launch и обработка реальных медицинских данных. Разработка и staging продолжаются на synthetic data.

Матрица определяет:

- роли оператора и обработчиков данных;
- основания обработки и форму согласий;
- категории данных и цели;
- локализацию и трансграничную передачу;
- retention для БД, S3, logs, audit и backups;
- удаление, блокирование, исправление и экспорт;
- правила внешних processors/SaaS;
- обязательные организационные и технические меры;
- incident response и notifications.

Lifecycle/delete/export проектируются после получения матрицы. Baseline не заменяет юридическое заключение.

---

## 20. Gates первого production-like MVP без OCR

### Accepted

Обязательны:

- tenant ownership и backend authorization;
- потоковая загрузка через Nest с лимитом размера и безопасная выдача недоверенного файла;
- correlation IDs и redacted logs;
- audit чувствительных действий;
- migrations отдельным step;
- backup и проверенный restore PostgreSQL;
- health/smoke checks.

Надёжная фоновая очистка S3 с retries, orphan cleanup и retention policy
не зависит от OCR и не отложена вместе с ним.

При внедрении processing отдельно обязательны versioned Node ↔ Python contracts,
idempotent consumers, transactional outbox, bounded retries и DLQ.

Для реальных данных дополнительно закрывается compliance gate из раздела 19.

---

## 21. Реестр решений

| Область | Решение | Статус |
|---|---|---|
| Product role | Организатор данных без diagnosis/treatment advice | **Accepted** |
| MVP audience | Частный врач внутри Organization | **Accepted** |
| First MVP scope | Patients/encounters/diagnoses/documents/orders; без OCR и общей истории | **Accepted** |
| Clinical change history | patient_change_events, enum и typed payload вне первого MVP | **Deferred** |
| Laboratory / normalization | Таблицы, справочники, динамика и извлечённые данные вне первого MVP | **Deferred** |
| Repository strategy | Polyrepo | **Accepted** |
| OpenAPI artifact delivery | Механизм между repo | **Provisional** |
| Frontend | SvelteKit + TypeScript | **Accepted** |
| Backend | NestJS + Fastify + TypeScript | **Accepted** |
| Backend architecture | Modular monolith | **Accepted** |
| Module organization | Nest-native feature modules | **Accepted** |
| Module boundaries | Capability list требует уточнения | **Provisional** |
| Persistence | PostgreSQL + Drizzle + Drizzle Kit | **Accepted** |
| Persistence boundary | Repository provider; no Drizzle in controllers/business services | **Accepted** |
| Repository DI token | Выбирается с первым repository | **Provisional** |
| Multi-tenancy | Organization + Membership + tenant ownership | **Accepted** |
| Active organization | Единственный active membership | **Accepted** |
| HTTP API | REST + `/api/v1` + OpenAPI | **Accepted** |
| HTTP validation | class-validator + class-transformer DTO | **Accepted** |
| OpenAPI generation | `@nestjs/swagger` сканирует контроллеры | **Accepted** |
| Frontend API | Generated TypeScript client | **Accepted** |
| Authentication | Local credentials для закрытого пилота (ADR-0010) | **Accepted** |
| OIDC | Keycloak / Authorization Code + PKCE | **Deferred** |
| BFF/session owner | Nest | **Accepted** |
| Session storage/schema | PostgreSQL, hashed opaque sessions | **Accepted** |
| Redis | Без измеримой причины | **Deferred** |
| Authorization | Roles + permissions + resource policies | **Accepted** |
| File storage | Private S3 | **Accepted** |
| File transport | Upload/view/download через Nest API, потоковая передача | **Accepted** |
| File trust boundary | Недоверенный файл, безопасная выдача через Nest | **Accepted** |
| File validation / quarantine | Отдельный этап отложен | **Deferred** |
| Documents / processing boundary | Независимые capabilities; processing owns jobs и статусы | **Accepted** |
| Malware scanner | Не входит в первый slice | **Deferred** |
| Queue | RabbitMQ при внедрении OCR, вне первого MVP | **Deferred** |
| Document processing | OCR/Python pipeline вне первого MVP; application DB принадлежит Node | **Deferred** |
| Messaging direction | Черновик будущего pipeline: command → Python; result/error → Node | **Deferred** |
| Message payloads | Schemas и compatibility rules будущего pipeline | **Deferred** |
| Queue reliability | Обязательны при внедрении pipeline; вне первого MVP | **Deferred** |
| Transactional outbox | При внедрении processing, не для загрузки файла | **Deferred** |
| Cloud | Selectel | **Accepted** |
| Initial deployment | Docker Compose/VM + managed data | **Accepted** |
| Kubernetes | Только при измеримой потребности | **Deferred** |
| Environments | local/staging/production; synthetic staging | **Accepted** |
| Backend configuration | `@nestjs/config` + startup Zod validation + typed provider; production runtime env only | **Accepted** |
| Registry | Selectel, immutable Git-SHA tags | **Accepted** |
| Production deploy | Manual approval | **Accepted** |
| Error tracker | Выбор до production | **Deferred** |
| Initial observability | Redacted logs + correlation IDs | **Accepted** |
| Error contract | `code` + `message` + `requestId`; текст владеет backend | **Accepted** |
| OTel/Prometheus/Loki/Tempo/Grafana | Кандидаты | **Deferred** |
| Security CI | Renovate + Trivy + Gitleaks + Semgrep | **Accepted** |
| Audit log | Append-only application control | **Accepted** |
| Compliance matrix | Юридически подтверждённые требования | **Required before production** |
| Feature flags / A/B | Без use case | **Deferred** |
| External authorization engine | Не использовать на старте | **Deferred** |
| Full CQRS framework | Не использовать на старте | **Deferred** |

---

## 22. Следующие темы

1. Границы конкретных Nest-модулей и первый feature module.
2. Domain model первого vertical slice.
3. Database schema и tenant constraints.
4. Testing strategy.
5. Первый production-like vertical slice.
6. Authentication/BFF/session/CSRF flow.
7. RabbitMQ contract Node ↔ Python.
8. OpenAPI artifact delivery.
9. Branching/release conventions.
10. Infrastructure topology и recovery objectives.

Каждая тема завершается обновлением baseline и, для значимого решения с альтернативами, отдельным ADR.
