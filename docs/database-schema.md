# Database schema Medved

> Статус документа: **Draft — поэтапная проверка**<br>
> Актуализирован: **2026-10-05**<br>
> Назначение: единый источник правды для логической схемы PostgreSQL.

Этот документ описывает таблицы, поля, связи, ограничения, индексы, сценарии
использования и открытые вопросы. Drizzle schema и SQL-миграции должны
реализовывать только подтверждённые здесь решения.

Документ не изменяет принятые архитектурные решения. При конфликте действуют:

1. [Architecture baseline](../architecture-baseline-v2.md).
2. Accepted [ADR](adr/).
3. Решения со статусом `Accepted` в этом документе.

Если значимое решение меняет Accepted baseline или ADR, сначала обсуждается
компромисс, затем обновляются ADR, baseline и этот документ.

## Оглавление

Общие разделы:

- [1. Статусы решений](#decision-statuses)
- [2. Границы текущей схемы](#scope)
- [3. Общие правила](#common-rules)
- [4. Карта связей и названия сущностей](#entity-map)
- [5. Перечисления (enum)](#enums)
- [6. Пользователи, организации и участие в них](#identity)

Медицинские таблицы:

- [7. Пациенты — `patients`](#patients)
- [8. Приёмы — `encounters`](#encounters)
- [9. Диагнозы — `diagnoses`](#diagnoses)
- [10. Изменения пациента — `patient_change_events`](#patient-change-events)
- [11. Документы — `documents`](#documents)
- [12. Лабораторные исследования — `lab_reports`](#lab-reports)
- [13. Лабораторные результаты — `observations`](#observations)
- [14. Справочник показателей — `indicators`](#indicators)
- [15. Варианты названий показателей — `indicator_aliases`](#indicator-aliases)
- [16. Единицы измерения](#units)
- [17. Назначения — `medical_orders`](#medical-orders)

Сквозные сценарии и план проверки:

- [18. Удаление документа и производные данные](#document-deletion)
- [19. Таймлайн пациента](#timeline)
- [20. Глобальный список приёмов](#encounter-list)
- [21. Поддержка OCR/extraction — отложено](#async-processing)
- [22. События аудита — `audit_events`](#audit-events)
- [23. Референсные диапазоны](#reference-ranges)
- [24. Состав первого MVP без OCR](#mvp)
- [25. Добавить позже](#later)
- [26. Решения перед созданием схемы и отложенные вопросы](#open-decisions)

<a id="decision-statuses"></a>

## 1. Статусы решений

| Статус     | Значение                                                  |
| ---------- | --------------------------------------------------------- |
| `Accepted` | Решение зафиксировано и может реализовываться.            |
| `Proposed` | Рекомендуемый вариант, который ещё требуется подтвердить. |
| `Open`     | Нужно выбрать семантику или один из вариантов.            |
| `Deferred` | Решение намеренно отложено.                               |

Статус блока относится только к описанным в нём решениям. Например, таблица
может быть `Accepted`, но отдельное дополнительное поле в ней — `Proposed`.

<a id="scope"></a>

## 2. Границы текущей схемы

### 2.1. Продуктовые сценарии первого MVP — `Accepted`

Первый MVP не включает OCR, извлечение и нормализацию медицинских данных.
`patients`, `encounters`, `diagnoses`, `documents` и `medical_orders` работают
независимо от этой фичи. Общая история изменений также намеренно отложена
и не входит в MVP.
См. [ADR-0009](adr/0009-core-mvp-without-document-processing.md).

Схема должна поддерживать:

1. Создание и ведение карточки пациента.
2. Создание приёма врачом.
3. Фиксацию жалоб, анамнеза, осмотра, заключения и рекомендаций.
4. Создание и изменение текущего состояния диагноза.
5. Загрузку, хранение, просмотр, скачивание и удаление медицинских документов.
6. Создание назначений во время приёма или напрямую из карточки пациента.
7. Просмотр приёмов, документов, диагнозов и назначений пациента.
8. Список всех приёмов конкретного врача и история приёмов внутри пациента; фильтры по дате, пациенту и статусу.

### 2.2. Отложенные фичи — `Deferred`

OCR/extraction, лабораторные исследования и результаты, динамика показателей,
нормализация названий и единиц, референсные диапазоны, повторная обработка и
технические задания/очереди этой фичи не входят в первую схему MVP.
Соответствующие разделы ниже сохранены как неподтверждённые черновики:
их поля, enum, FK, constraints и индексы не реализуются сейчас.
Тип документа `laboratory` сохраняется: категория файла не требует OCR.

`patient_change_events` и её enum также не создаются в первой схеме. Пока
сохраняется только текущее состояние записей: прежние тексты, комментарии и
статусы при редактировании не сохраняются. Это намеренное ограничение MVP,
а не замена истории техническим audit.

### 2.3. Что не входит в текущую предметную модель

- постановка диагноза или формирование лечебных рекомендаций системой;
- FHIR-модель целиком;
- ICD и справочник лекарств;
- структурированные дозировка, route и frequency;
- specialist/procedure catalogs;
- отдельная таблица timeline;
- таблица под каждый узкий тип медицинского документа.

<a id="common-rules"></a>

## 3. Общие правила

### 3.1. Идентификаторы и время — `Accepted`

- Основные пользовательские и медицинские сущности имеют UUID primary key.
- UUID генерируется приложением или `gen_random_uuid()`; конкретный единый
  способ фиксируется при реализации Drizzle schema.
- Все моменты времени хранятся как `timestamptz`.
- Календарные медицинские даты без времени хранятся как `date`.
- `created_at` по умолчанию равен `now()`.
- `updated_at` обновляется при каждом изменении current-state записи.

### 3.2. Multi-tenancy — `Accepted`

- Каждая tenant-owned current-state таблица содержит `organization_id`.
- Каждый repository query к tenant-owned данным содержит явный
  `organization_id`.
- Проверка доступа deny-by-default выполняется application authorization
  policy.
- Наличие `organization_id` не заменяет authorization.
- Связь с soft-deleted parent остаётся физически валидной, но создание новых
  дочерних записей под удалённым parent запрещается business service.

### 3.3. Составные tenant foreign keys — принцип `Accepted`

Составные FK проверяют совпадение организации, а при ссылке на приём — также
пациента. Необходимость этих проверок подтверждена. FK авторства зависит от
минимальной Identity-схемы из раздела 6; решение принято в ADR-0010.

Candidate keys для текущих медицинских связей:

```text
patients UNIQUE (organization_id, id)
```

Цель FK, проверяющего организацию пациента.

```text
encounters UNIQUE (organization_id, patient_id, id)
```

Цель FK, проверяющего организацию и пациента приёма.

Дополнительные UNIQUE-пары создаются только под конкретные FK. В текущем MVP
нет связей, требующих составных candidate keys у `diagnoses`, `documents`
или `medical_orders`. Candidate keys для лабораторных таблиц — `Deferred`
вместе с самой фичей.

### 3.4. Soft delete — `Accepted`

`deleted_at timestamptz nullable` используется для:

- `patients`;
- `encounters`;
- `diagnoses`;
- `documents`;
- `medical_orders`.

Обычные repository queries к этим таблицам используют:

```sql
deleted_at IS NULL
```

Для данных пациента дополнительно требуется `patients.deleted_at IS NULL`:
в списках, timeline и при доступе к записи или файлу по ID. Soft delete пациента
не меняет `deleted_at` дочерних записей; правила восстановления — раздел 7.5.

Append-only таблицы не имеют soft delete:

- `patient_change_events` (отложенная таблица);
- `audit_events`;
- `outbox_events` (отложены вместе с OCR).

Lifecycle `lab_reports` и `observations` при удалении документа пока имеет
статус `Deferred`; физическое каскадное удаление не допускается.

### 3.5. Delete actions — `Accepted`

- Для медицинских данных по умолчанию используется `ON DELETE NO ACTION`.
- `ON DELETE CASCADE` не используется без отдельного обоснования.
- Nullable FK не означает `ON DELETE SET NULL`.
- Пользовательские и медицинские сущности штатно удаляются через soft delete.

### 3.6. Append-only — `Accepted`

Для append-only таблиц:

- нет application API для update/delete;
- старые записи не исправляются и не удаляются;
- по возможности runtime DB grants разрешают `SELECT/INSERT`, но запрещают
  `UPDATE/DELETE`;
- новая информация записывается новой строкой.

<a id="entity-map"></a>

## 4. Карта связей и названия сущностей

```text
organizations
 ├── memberships ─── users
 └── patients
      ├── encounters
      ├── diagnoses
      ├── documents
      └── medical_orders

Deferred, не часть первой схемы:
patients ── patient_change_events
documents ── lab_reports ── observations ── indicators
                           indicators ── indicator_aliases
processing: document_processing_jobs + outbox_events

encounters являются необязательным контекстом для:
- diagnoses.created_encounter_id
- patient_change_events.encounter_id (Deferred)
- documents.encounter_id
- medical_orders.encounter_id
```

Encounter не владеет всей медицинской историей. Диагноз, документ и назначение
принадлежат пациенту и только опционально связаны с конкретным приёмом.

Названия сущностей в документе:

| Таблица / сущность         | Русское название                     | Статус в схеме                                          |
| -------------------------- | ------------------------------------ | ------------------------------------------------------- |
| `organizations`            | Организации                          | Граница tenant; Схема принята в разделе 6.                   |
| `users`                    | Пользователи                         | Глобальные учётные записи; Схема принята в разделе 6.        |
| `memberships`              | Участие пользователя в организации   | Связь пользователя и организации; Схема принята в разделе 6. |
| `patients`                 | Пациенты                             | Основная таблица.                                       |
| `encounters`               | Приёмы                               | Основная таблица.                                       |
| `diagnoses`                | Диагнозы                             | Текущее состояние.                                      |
| `patient_change_events`    | Изменения пациента                   | Deferred; общая append-only история вне MVP.            |
| `documents`                | Документы                            | Метаданные файлов.                                      |
| `lab_reports`              | Лабораторные исследования (бланки)   | Deferred; не входит в первую схему.                     |
| `observations`             | Лабораторные результаты (показатели) | Deferred; не входит в первую схему.                     |
| `indicators`               | Справочник показателей               | Deferred; не входит в первую схему.                     |
| `indicator_aliases`        | Варианты названий показателей        | Deferred; не входит в первую схему.                     |
| `units`                    | Единицы измерения                    | Отложено.                                               |
| `indicator_units`          | Допустимые единицы показателей       | Отложено.                                               |
| `medical_orders`           | Назначения                           | Текущее состояние.                                      |
| `outbox_events`            | Исходящие события                    | Deferred; не входит в первую схему.                     |
| `document_processing_jobs` | Задания обработки документов         | Deferred; не входит в первую схему.                     |
| `audit_events`             | События аудита                       | Append-only контроль действий.                          |
| `reference_ranges`         | Референсные диапазоны                | Отложено.                                               |

<a id="enums"></a>

## 5. Перечисления (enum)

### 5.1. `patient_sex` — `Accepted`

```text
male | female | unknown
```

Поле описывает медицинский sex.

Значения: `male` — мужской, `female` — женский, `unknown` — неизвестно.

### 5.2. `encounter_status` — `Accepted`

```text
draft | completed
```

Значения: `draft` — черновик, `completed` — завершён.
Удаление приёма выполняется через `deleted_at`, без отдельного статуса.

### 5.3. `diagnosis_status` — `Accepted`

```text
suspected | confirmed | ruled_out | resolved
```

Статус диагноза: `suspected` — предполагаемый, `confirmed` — подтверждённый,
`ruled_out` — исключённый, `resolved` — разрешившийся/завершившийся.

### 5.4. `document_type` — `Accepted`

```text
laboratory | imaging | medical_report | other
```

Тип документа: `laboratory` — лабораторный бланк, `imaging` — результаты
визуализационного исследования, `medical_report` — медицинское заключение,
`other` — другой документ.

### 5.5. `medical_order_status` — `Accepted`

```text
active | completed | cancelled
```

Статус назначения:
`active` — действует,
`completed` — выполнено,
`cancelled` — отменено.

### 5.6. `observation_value_operator` — `Deferred`

Не создаётся в MVP; значения ниже — неподтверждённый черновик.

```text
lt | lte | eq | gte | gt
```

Нужен для результатов `< 0.01`, `> 100` и аналогичных значений. Исходное
представление в любом случае сохраняется отдельно.

Оператор сравнения перед числом: `lt` — меньше (`<`), `lte` — меньше или
равно (`≤`), `eq` — равно (`=`), `gte` — больше или равно (`≥`),
`gt` — больше (`>`).

### 5.7. `patient_change_entity_type` — `Deferred`

Набор выбран для будущей истории; enum не создаётся в MVP:

```text
patients | encounters | diagnoses | documents | medical_orders
```

Значения совпадают с названиями таблиц. При добавлении других сущностей набор
расширяется; OCR/лабораторных сущностей сейчас в нём нет.

### 5.8. `patient_change_action` — `Deferred`

Поле действия будет enum, не свободным текстом. Предлагаемый набор:

```text
create | update | delete | restore
```

Имена значений — `Proposed` до внедрения истории. Здесь `delete` означает
soft delete. Enum не создаётся в MVP.

<a id="identity"></a>

## 6. Пользователи, организации и участие в них (Identity)

### 6.1. Закрытый пилот — `Accepted`, ADR-0010

Оператор создаёт врача и отдельный кабинет. Публичной регистрации и сотрудников
нет. `users.id` стабилен и не зависит от email/пароля или будущего OIDC subject.

| Таблица | Поля и ограничения |
| --- | --- |
| `users` | UUID id, нормализованный уникальный email, active, created_at |
| `organizations` | UUID id, active, created_at |
| `memberships` | UUID id, user_id FK, organization_id FK, role=doctor, active; UNIQUE(organization_id, user_id); один active membership на user (partial UNIQUE) |
| `password_credentials` | user_id PK/FK, password_hash (Argon2id), must_change_password, updated_at |
| `sessions` | token_hash PK (SHA-256 случайного 256-bit секрета), user_id FK, membership_id FK, created_at, expires_at, idle_expires_at; индексы user_id и expires_at |
| `auth_rate_limits` | key PK (хеш scope/account/IP), count, expires_at; индекс expires_at |

Session lookup также проверяет, что membership принадлежит пользователю.
Вход разрешён только при active user, membership и organization. Организация
извлекается из сессии и проверенного membership, не из входных DTO.
Начальный/сброшенный пароль требует смены до доступа к пациентам. Смена/сброс
отзывает все сессии. Абсолютный срок по умолчанию 12 часов, inactivity 30 минут.
Сессии и rate-limit buckets — технические удаляемые записи, не медицинская история.

При добавлении FK к patients миграция сохраняет ранее использованные
organization_id как неактивные организации без memberships. Старые dev-данные
не удаляются и не передаются новому пользователю автоматически.

### 6.2. Авторство — `Accepted`

`doctor_id` ссылается на `users.id`; составной FK
`(organization_id, doctor_id) -> memberships(organization_id, user_id)`
подтверждает существование участия врача в организации. Membership не удаляется
физически; активность и права проверяются приложением при операции. Авторство
не является самостоятельным правилом видимости записи.

<a id="patients"></a>

## 7. Пациенты — `patients` (`Accepted`)

### 7.1. Назначение и кейсы

Current-state карточка пациента внутри организации. Является корнем медицинских данных пациента. Совпадение ФИО, телефона или email не означает одного пациента.

### 7.2. Поля

| Поле              | Тип           | Null | Назначение                                |
| ----------------- | ------------- | ---: | ----------------------------------------- |
| `id`              | `uuid`        |   no | Primary key.                              |
| `organization_id` | `uuid`        |   no | Владелец tenant data.                     |
| `full_name`       | `text`        |   no | Отображаемое полное имя пациента.         |
| `birth_date`      | `date`        |   no | Дата рождения без времени и timezone.     |
| `sex`             | `patient_sex` |   no | Медицинский пол.                          |
| `phone`           | `text`        |  yes | Контактный телефон; не идентификатор.     |
| `email`           | `text`        |  yes | Контактный email; не идентификатор.       |
| `note`            | `text`        |  yes | Общая заметка о пациенте.                 |
| `created_at`      | `timestamptz` |   no | Время создания записи.                    |
| `updated_at`      | `timestamptz` |   no | Время последнего изменения current state. |
| `deleted_at`      | `timestamptz` |  yes | Soft delete.                              |

### 7.3. Constraints

```text
PRIMARY KEY (id)
```

Уникальный идентификатор пациента.

```text
FOREIGN KEY (organization_id) REFERENCES organizations(id)
```

Пациент принадлежит существующей организации.

```text
CHECK (btrim(full_name) <> '')
```

ФИО не может быть пустым или состоять только из пробелов.

Не добавляются UNIQUE по телефону, email или сочетанию ФИО и даты рождения.
Проверка реалистичности даты рождения и форматов контактов выполняется на входе.

### 7.4. Индексы — `Accepted`

```text
(organization_id, created_at DESC, id)
  WHERE deleted_at IS NULL
```

Список неудалённых пациентов организации, новые первыми; `id` обеспечивает стабильную сортировку.

### 7.5. Удаление и восстановление — `Accepted`

- Удаление выставляет только `patients.deleted_at`; дочерние записи не меняются.
- Пациент и его данные скрываются из обычных списков и timeline, включая
  глобальный список приёмов врача.
- Просмотр данных и файлов, создание и изменение медицинских записей
  удалённого пациента запрещены. Авторизованное восстановление пациента —
  отдельная разрешённая операция.
- Восстановление сбрасывает `patients.deleted_at`. Дочерние записи снова
  доступны, только если их собственный `deleted_at IS NULL`.
- Записи, удалённые отдельно, автоматически не восстанавливаются.
- Soft delete пациента не удаляет файлы S3 немедленно. Физическая очистка,
  retention и окно восстановления проектируются отдельно; уже уничтоженный
  объект не восстанавливается сбросом `deleted_at`.

<a id="encounters"></a>

## 8. Приёмы — `encounters` (`Accepted`, кроме отмеченных вопросов)

### 8.1. Назначение и кейсы

Приём является отдельным медицинским событием. Он хранит собственные тексты и
служит опциональным контекстом для диагнозов, документов и назначений.

Подтверждённые сценарии просмотра:

- все неудалённые приёмы конкретного врача по всем его пациентам;
- все неудалённые приёмы конкретного пациента внутри организации, включая
  приёмы разных врачей, если это разрешает access policy.

Врач создаёт черновик, заполняет медицинские разделы и завершает приём.
`started_at` — фактическое начало приёма; `completed_at` — его завершение.
`comment` — необязательная общая заметка, которую можно редактировать.

### 8.2. Поля

| Поле              | Тип                | Null | Назначение                                    |
| ----------------- | ------------------ | ---: | --------------------------------------------- |
| `id`              | `uuid`             |   no | Primary key.                                  |
| `organization_id` | `uuid`             |   no | Tenant owner.                                 |
| `patient_id`      | `uuid`             |   no | Пациент приёма.                               |
| `doctor_id`       | `uuid`             |   no | Врач, проводящий приём; логически `users.id`. |
| `status`          | `encounter_status` |   no | Текущее состояние приёма.                     |
| `started_at`      | `timestamptz`      |   no | Фактическое время начала приёма.              |
| `completed_at`    | `timestamptz`      |  yes | Время завершения.                             |
| `complaints`      | `text`             |  yes | Жалобы пациента.                              |
| `anamnesis`       | `text`             |  yes | Анамнез.                                      |
| `examination`     | `text`             |  yes | Результаты осмотра.                           |
| `assessment`      | `text`             |  yes | Заключение врача.                             |
| `recommendations` | `text`             |  yes | Рекомендации по итогам приёма.                |
| `comment`         | `text`             |  yes | Общая редактируемая заметка к приёму.         |
| `created_at`      | `timestamptz`      |   no | Время создания.                               |
| `updated_at`      | `timestamptz`      |   no | Время последнего изменения.                   |
| `deleted_at`      | `timestamptz`      |  yes | Soft delete.                                  |

### 8.3. Связи и constraints

```text
PRIMARY KEY (id)
```

Уникальный идентификатор приёма.

```text
FOREIGN KEY (organization_id, patient_id)
  REFERENCES patients(organization_id, id)
```

Пациент приёма принадлежит той же организации (`Accepted`, раздел 3.3).

```text
FOREIGN KEY (organization_id, doctor_id)
  REFERENCES memberships(organization_id, user_id)
```

Врач имеет membership в организации приёма (`Accepted`); активность и права проверяет приложение.

```text
CHECK (completed_at IS NULL OR completed_at >= started_at)
```

Время завершения не может быть раньше начала.

Constraint статуса и времени завершения — `Accepted`:

```sql
CHECK (
  (status = 'completed' AND completed_at IS NOT NULL)
  OR
  (status = 'draft' AND completed_at IS NULL)
)
```

У `completed` время завершения обязательно, у `draft` — `NULL`.
Статус и время завершения обновляются одновременно.
Soft delete не сбрасывает `status` и `completed_at`.

### 8.4. Индексы — `Accepted`

```text
(organization_id, doctor_id, started_at DESC, id DESC)
  WHERE deleted_at IS NULL
```

Неудалённые приёмы конкретного врача по всем пациентам, новые первыми.

```text
(organization_id, patient_id, started_at DESC, id DESC)
  WHERE deleted_at IS NULL
```

Неудалённые приёмы конкретного пациента, новые первыми.

`id DESC` соответствует сортировке списков. Отдельные индексы для статуса и
списка всей организации сейчас не создаются.

<a id="encounter-lifecycle"></a>

### 8.5. Удаление — `Accepted`

Приём удаляется через `deleted_at` и исключается из обычных списков.
Строка, её статус и ссылки на неё сохраняются. Связанные медицинские сущности
не удаляются каскадно.

### 8.6. Возврат в черновик — `Accepted`

Врач может явно вернуть завершённый приём в черновик для исправления:

- `status = draft` и `completed_at = NULL` устанавливаются одним обновлением;
- `started_at`, медицинские тексты и связи сохраняются;
- при повторном завершении устанавливаются `status = completed` и новое
  `completed_at` с соблюдением constraints раздела 8.3.

В MVP предыдущий момент завершения не сохраняется: общая история отложена.
Soft-deleted приём или приём удалённого пациента нельзя переоткрыть без
предварительного восстановления соответствующей записи.

<a id="diagnoses"></a>

## 9. Диагнозы — `diagnoses` (`Accepted`)

### 9.1. Назначение и кейсы

Хранит текущее состояние диагноза пациента. Диагноз может быть создан во время
приёма или напрямую в карточке пациента.

### 9.2. Поля

| Поле                   | Тип                | Null | Назначение                                       |
| ---------------------- | ------------------ | ---: | ------------------------------------------------ |
| `id`                   | `uuid`             |   no | Primary key.                                     |
| `organization_id`      | `uuid`             |   no | Tenant owner.                                    |
| `patient_id`           | `uuid`             |   no | Пациент.                                         |
| `created_encounter_id` | `uuid`             |  yes | Приём создания; `NULL` для создания из карточки. |
| `title`                | `text`             |   no | Название диагноза без обязательного ICD.         |
| `status`               | `diagnosis_status` |   no | Текущее состояние.                               |
| `comment`              | `text`             |  yes | Комментарий текущего состояния.                  |
| `doctor_id`            | `uuid`             |   no | Врач, создавший диагноз.                         |
| `created_at`           | `timestamptz`      |   no | Время создания.                                  |
| `updated_at`           | `timestamptz`      |   no | Время изменения current state.                   |
| `deleted_at`           | `timestamptz`      |  yes | Soft delete.                                     |

### 9.3. Связи и constraints

```text
FOREIGN KEY (organization_id, patient_id)
  REFERENCES patients(organization_id, id)
```

Диагноз принадлежит пациенту той же организации.

```text
FOREIGN KEY (organization_id, patient_id, created_encounter_id)
  REFERENCES encounters(organization_id, patient_id, id)
```

Если указан приём создания, он принадлежит тому же пациенту и организации.

```text
FOREIGN KEY (organization_id, doctor_id)
  REFERENCES memberships(organization_id, user_id)        # Accepted
```

Врач — автор диагноза имеет membership в его организации (`Accepted`).

```text
CHECK (btrim(title) <> '')
```

Название диагноза не может быть пустым или состоять только из пробелов.

### 9.4. Индексы — `Accepted`

```text
(organization_id, patient_id, status, updated_at DESC, id)
  WHERE deleted_at IS NULL
```

Неудалённые диагнозы пациента с фильтром по статусу, последние изменения первыми.

```text
(organization_id, created_encounter_id)
  WHERE deleted_at IS NULL AND created_encounter_id IS NOT NULL
```

Неудалённые диагнозы, созданные во время указанного приёма.

<a id="patient-change-events"></a>

## 10. Изменения пациента — `patient_change_events` (`Deferred`)

### 10.1. Назначение

Общая append-only история намеренно не реализуется в MVP. Таблица, её enum
и индексы пока не создаются. Ниже сохранён проект будущей структуры.

Изменение предметной записи и добавление события выполняются в одной транзакции. Событие сохраняет автора, время, объект и изменённые значения.
История изменений является медицинскими данными и отделена от технического `audit_events`.

### 10.2. Предлагаемые поля

| Поле              | Тип           | Null | Назначение                                                               |
| ----------------- | ------------- | ---: | ------------------------------------------------------------------------ |
| `id`              | `uuid`        |   no | Идентификатор события.                                                   |
| `organization_id` | `uuid`        |   no | Организация пациента.                                                    |
| `patient_id`      | `uuid`        |   no | Пациент, к которому относится изменение.                                 |
| `doctor_id`       | `uuid`        |  yes | Автор изменения; правила системных событий требуют решения.              |
| `encounter_id`    | `uuid`        |  yes | Приём, в котором выполнено изменение.                                    |
| `entity_type`     | `patient_change_entity_type` | no | Enum названий пяти таблиц MVP; набор расширяется позже. |
| `entity_id`       | `uuid`        |   no | Идентификатор изменённой записи.                                         |
| `action`          | `patient_change_action` | no | Enum действия; имена значений пока Proposed. |
| `changes`         | `jsonb`       |   no | Изменённые поля с прежними и новыми значениями.                          |
| `created_at`      | `timestamptz` |   no | Время события.                                                           |

`changes` — типизированный payload в `jsonb`, а не замена медицинских таблиц.
Предполагается discriminated union / `oneOf` разных типов изменений для
разных сущностей. Состав payload, сохраняемые поля и runtime validation
определяются в коде при внедрении истории. Обязательные snapshots и точный
формат здесь сейчас не фиксируются.

### 10.3. Предлагаемые связи и ограничения

```text
FOREIGN KEY (organization_id, patient_id)
  REFERENCES patients(organization_id, id)
```

Событие принадлежит существующему пациенту в той же организации.

```text
FOREIGN KEY (organization_id, patient_id, encounter_id)
  REFERENCES encounters(organization_id, patient_id, id)
```

Если указан приём, он относится к тому же пациенту и организации.

```text
FOREIGN KEY (organization_id, doctor_id)
  REFERENCES memberships(organization_id, user_id)
```

Если указан врач, он имеет membership в организации события.

`entity_id` не имеет универсального FK на разные таблицы. Принадлежность
целевой записи пациенту и организации проверяется приложением.

### 10.4. Предлагаемые индексы

```text
(organization_id, patient_id, created_at DESC, id DESC)
```

Общая история изменений пациента, новые события первыми.

```text
(organization_id, patient_id, entity_type, entity_id, created_at DESC, id DESC)
```

История одной записи, например конкретного диагноза или назначения.

<a id="documents"></a>

## 11. Документы — `documents` (`Accepted`)

### 11.1. Назначение и кейсы

Метаданные пользовательского документа и ссылка на private S3 object. Документ принадлежит пациенту и опционально связан с encounter. Сам файл в PostgreSQL не хранится.

Document отвечает за файл, его метаданные и доступ.
Замена исходного файла существующего документа запрещена (`Accepted`).
Другой файл загружается как новый документ с новым `id` и `object_key`.

### 11.2. Поля

| Поле                | Тип             | Null | Назначение                                             |
| ------------------- | --------------- | ---: | ------------------------------------------------------ |
| `id`                | `uuid`          |   no | Primary key.                                           |
| `organization_id`   | `uuid`          |   no | Tenant owner.                                          |
| `patient_id`        | `uuid`          |   no | Пациент документа.                                     |
| `encounter_id`      | `uuid`          |  yes | Контекст приёма.                                       |
| `type`              | `document_type` |   no | Медицинская категория.                                 |
| `title`             | `text`          |   no | Пользовательское название.                             |
| `document_date`     | `date`          |  yes | Дата документа/исследования, не upload time.           |
| `object_key`        | `text`          |   no | Внутренний случайный S3 key. Не URL.                   |
| `original_filename` | `text`          |   no | Имя файла от пользователя. Может содержать PII.        |
| `mime_type`         | `text`          |  yes | Заявленный MIME; достоверность формата не гарантирует. |
| `size_bytes`        | `bigint`        |   no | Фактический размер успешно сохранённого файла.         |
| `comment`           | `text`          |  yes | Пользовательский комментарий.                          |
| `doctor_id`         | `uuid`          |   no | Врач, инициировавший загрузку.                         |
| `created_at`        | `timestamptz`   |   no | Регистрация документа после успешной загрузки.         |
| `updated_at`        | `timestamptz`   |   no | Последнее изменение current state.                     |
| `deleted_at`        | `timestamptz`   |  yes | Soft delete.                                           |

### 11.3. Связи и constraints

```text
FOREIGN KEY (organization_id, patient_id)
  REFERENCES patients(organization_id, id)
```

Документ принадлежит пациенту той же организации.

```text
FOREIGN KEY (organization_id, patient_id, encounter_id)
  REFERENCES encounters(organization_id, patient_id, id)
```

Если указан приём, он принадлежит тому же пациенту и организации.

```text
FOREIGN KEY (organization_id, doctor_id)
  REFERENCES memberships(organization_id, user_id)        # Accepted
```

Врач, инициировавший загрузку, имеет membership в организации документа (`Accepted`, ADR-0010).

```text
UNIQUE (object_key)
```

S3 key уникален и не переиспользуется после soft delete.

```text
CHECK (btrim(title) <> '')
```

Название документа не может быть пустым или состоять только из пробелов.

```text
CHECK (btrim(object_key) <> '')
```

S3 key не может быть пустым или состоять только из пробелов.

```text
CHECK (btrim(original_filename) <> '')
```

Исходное имя файла не может быть пустым или состоять только из пробелов.

```text
CHECK (size_bytes > 0)
```

Фактический размер файла должен быть положительным.

### 11.4. Индексы — `Accepted`

```text
(organization_id, patient_id, document_date DESC NULLS LAST, id)
  WHERE deleted_at IS NULL
```

Неудалённые документы пациента по дате документа, новые первыми; без даты — последними.

```text
(organization_id, encounter_id)
  WHERE deleted_at IS NULL AND encounter_id IS NOT NULL
```

Неудалённые документы конкретного приёма; документы без приёма исключены.

<a id="lab-reports"></a>

## 12. Лабораторные исследования — `lab_reports` (`Deferred`)

Весь блок — `Deferred`: не входит в MVP. Описание ниже — неподтверждённый
черновик будущей схемы; поля, связи и индексы сейчас не создаются.

### 12.1. Назначение и кейсы

Один конкретный лабораторный бланк/исследование. Может быть извлечён из
документа или в будущем создан вручную/импортирован.

Один документ потенциально может содержать несколько исследований, поэтому
`document_id` не объявляется unique.

### 12.2. Поля

| Поле              | Тип           | Null | Назначение                                                  |
| ----------------- | ------------- | ---: | ----------------------------------------------------------- |
| `id`              | `uuid`        |   no | Primary key.                                                |
| `organization_id` | `uuid`        |   no | Tenant owner.                                               |
| `patient_id`      | `uuid`        |   no | Пациент.                                                    |
| `document_id`     | `uuid`        |  yes | Исходный документ; nullable не означает очистку при delete. |
| `laboratory_name` | `text`        |  yes | Название лаборатории из источника.                          |
| `collected_at`    | `timestamptz` |  yes | Время взятия материала.                                     |
| `reported_at`     | `timestamptz` |  yes | Время выдачи результата.                                    |
| `created_at`      | `timestamptz` |   no | Время создания записи.                                      |

### 12.3. Связи и constraints

```text
FOREIGN KEY (organization_id, patient_id)
  REFERENCES patients(organization_id, id)
```

Исследование принадлежит пациенту той же организации.

```text
FOREIGN KEY (organization_id, patient_id, document_id)
  REFERENCES documents(organization_id, patient_id, id)
```

Если указан документ, он принадлежит тому же пациенту и организации.

```text
CHECK (
  collected_at IS NULL
  OR reported_at IS NULL
  OR reported_at >= collected_at
)
```

Если обе даты известны, выдача результата не может быть раньше забора материала.

### 12.4. Индексы — `Proposed`

```text
(organization_id, patient_id, collected_at DESC NULLS LAST, id)
```

Исследования пациента по времени забора материала, новые первыми; без времени — последними.

```text
(organization_id, document_id)
  WHERE document_id IS NOT NULL
```

Исследования, извлечённые из конкретного документа; записи без документа исключены.

### 12.5. Открытые поля

Требуется решить необходимость:

- `source_type`: `document | manual | import`;
- `doctor_id` для ручного ввода;
- `verification_status`: `unverified | verified | corrected`;
- `updated_at` либо immutable revision model;
- `processing_job_id` или другой provenance до конкретной попытки extraction.

Успешное задание OCR/extraction означает техническое завершение, но не
подтверждение врачом корректности медицинских данных. Состояние задания
хранится отдельно от документа.

### 12.6. Точность времени — `Open`

Если источник содержит только дату забора, `timestamptz` вынуждает придумать
время. Возможные варианты:

1. разрешить приблизительное время по документированной конвенции;
2. хранить отдельно `collected_date date` и `collected_at timestamptz`;
3. добавить `time_precision: date | datetime`.

<a id="observations"></a>

## 13. Лабораторные результаты — `observations` (`Deferred`)

Весь блок — `Deferred`: не входит в MVP. Описание ниже — неподтверждённый
черновик будущей схемы; поля, связи и индексы сейчас не создаются.

### 13.1. Назначение и кейсы

Один нормализованный лабораторный показатель. Используется для отображения
исследования и динамики показателя пациента.

Если indicator ещё не распознан, строка не должна молча связываться с неверным
indicator. Нераспознанное извлечение остаётся техническим результатом/review
item до нормализации.

### 13.2. Поля

| Поле              | Тип           | Null | Статус   | Назначение                             |
| ----------------- | ------------- | ---: | -------- | -------------------------------------- |
| `id`              | `uuid`        |   no | Proposed | Primary key.                           |
| `organization_id` | `uuid`        |   no | Proposed | Tenant owner.                          |
| `patient_id`      | `uuid`        |   no | Proposed | Пациент.                               |
| `lab_report_id`   | `uuid`        |   no | Proposed | Исследование.                          |
| `indicator_id`    | `uuid`        |   no | Proposed | Нормализованный показатель.            |
| `value_numeric`   | `numeric`     |  yes | Proposed | Распознанное числовое значение.        |
| `value_text`      | `text`        |  yes | Proposed | Качественный результат.                |
| `value_operator`  | enum          |  yes | Proposed | `<`, `<=`, `=`, `>=`, `>`.             |
| `raw_value`       | `text`        |   no | Proposed | Исходное представление значения.       |
| `unit`            | `text`        |  yes | Proposed | Исходная единица в будущем laboratory. |
| `reference_min`   | `numeric`     |  yes | Proposed | Нижняя числовая граница.               |
| `reference_max`   | `numeric`     |  yes | Proposed | Верхняя числовая граница.              |
| `reference_text`  | `text`        |  yes | Proposed | Исходный сложный референс.             |
| `source_flag`     | `text`        |  yes | Proposed | Флаг лаборатории: `H`, `L`, `+` и т.п. |
| `measured_at`     | `timestamptz` |   no | Proposed | Время измерения/взятия для динамики.   |
| `created_at`      | `timestamptz` |   no | Proposed | Время создания DB row.                 |

### 13.3. Связи и constraints

```text
FOREIGN KEY (organization_id, patient_id, lab_report_id)
  REFERENCES lab_reports(organization_id, patient_id, id)
```

Результат относится к исследованию того же пациента и организации.

```text
FOREIGN KEY (indicator_id)
  REFERENCES indicators(id)
```

Показатель существует в нормализованном справочнике.

```text
CHECK (
  (value_numeric IS NOT NULL AND value_text IS NULL)
  OR
  (value_numeric IS NULL AND value_text IS NOT NULL)
)
```

Заполнено ровно одно из `value_numeric` и `value_text` (`Proposed`).

```text
CHECK (
  reference_min IS NULL
  OR reference_max IS NULL
  OR reference_min <= reference_max
)
```

Если обе референсные границы указаны, нижняя не превышает верхнюю.

```text
CHECK (value_operator IS NULL OR value_numeric IS NOT NULL)
```

Оператор сравнения разрешён только для числового результата.

### 13.4. Семантика значений — `Proposed`

- `raw_value` сохраняет `<0.01`, `не обнаружено`, `1:160` без потери смысла.
- `value_numeric` и `value_text` — распарсенное значение в исходной единице.
- В первой итерации laboratory `unit` содержит исходную единицу, а не обещает нормализацию.
- `reference_min/max` выражены в той же единице, что `value_numeric`.
- `reference_text` хранит сложные возрастные, половые или качественные нормы.
- `source_flag` сохраняет оценку самой лаборатории и не вычисляется заново.

Отдельный `reference_unit` не нужен, если соблюдается правило общей единицы.
Нестандартное исходное представление сохраняется в `reference_text`.

### 13.5. Индексы — `Proposed`

```text
(organization_id, patient_id, indicator_id, measured_at DESC, id)
```

Значения одного показателя пациента по времени измерения; основной индекс графика динамики.

```text
(lab_report_id, id)
```

Все результаты одного лабораторного исследования.

### 13.6. Исправления и повторная обработка — `Open`

Текущая таблица не имеет `updated_at`, soft delete или истории. До поддержки
ручных исправлений и повторного OCR нужно выбрать:

1. mutable current observation + append-only `observation_history`;
2. immutable revisions с `supersedes_observation_id`;
3. новая версия `lab_report` и полный новый набор observations.

Предпочтительны immutable revisions или versioned report. Молчаливое
перезаписывание медицинского результата не допускается.

<a id="indicators"></a>

## 14. Справочник показателей — `indicators` (`Deferred`)

Весь блок — `Deferred`: не входит в MVP. Описание ниже — неподтверждённый
черновик будущей схемы; поля, связи и индексы сейчас не создаются.

### 14.1. Назначение

Глобальный справочник нормализованных показателей. Названия `ТТГ`, `TSH` и
`Тиреотропный гормон` должны вести к одному indicator.

### 14.2. Поля

| Поле   | Тип    | Null | Назначение                                       |
| ------ | ------ | ---: | ------------------------------------------------ |
| `id`   | `uuid` |   no | Primary key.                                     |
| `code` | `text` |   no | Стабильный внутренний код, не обязательно LOINC. |
| `name` | `text` |   no | Основное отображаемое имя.                       |

### 14.3. Constraints и индексы

```text
UNIQUE (code)
```

Внутренний код уникален; создаваемый UNIQUE индекс обслуживает поиск по коду.

```text
CHECK (btrim(code) <> '')
```

Код не может быть пустым или состоять только из пробелов.

```text
CHECK (btrim(name) <> '')
```

Название не может быть пустым или состоять только из пробелов.

```text
INDEX (lower(name))
```

Регистронезависимый поиск по точному основному названию; варианты названий ищутся через aliases.

### 14.4. Граница идентичности — `Open`

Для некоторых анализов одного аналита недостаточно: кровь, моча и другие
specimen/system не всегда должны объединяться на одном графике. Позже indicator
может потребовать specimen/system и method. До этого нельзя автоматически
сливать неоднозначные показатели.

<a id="indicator-aliases"></a>

## 15. Варианты названий показателей — `indicator_aliases` (`Deferred`)

Весь блок — `Deferred`: не входит в MVP. Описание ниже — неподтверждённый
черновик будущей схемы; поля, связи и индексы сейчас не создаются.

### 15.1. Назначение

Хранит исходные варианты названия и их нормализованную форму для поиска.

### 15.2. Поля

```text
id uuid PK
indicator_id uuid FK -> indicators.id
alias text
normalized_alias text
language_code text nullable
created_at timestamptz
```

### 15.3. Constraints и индексы

```text
CHECK (btrim(alias) <> '')
```

Alias не может быть пустым или состоять только из пробелов.

```text
CHECK (btrim(normalized_alias) <> '')
```

Нормализованный alias не может быть пустым или состоять только из пробелов.

```text
UNIQUE (indicator_id, normalized_alias)
```

Один нормализованный alias не повторяется у одного indicator.

```text
INDEX (normalized_alias)
```

Поиск всех кандидатов indicator по нормализованному входному названию.

Одинаковый alias у разных indicators допустим; неоднозначность требует
контекста или ручной проверки. Tenant-specific aliases отложены.

<a id="units"></a>

## 16. Единицы измерения — `units`, `indicator_units` (`Deferred`)

Весь блок — `Deferred`: не входит в MVP. Описание ниже — неподтверждённый
черновик будущей схемы; поля, связи и индексы сейчас не создаются.

До нормализации единиц observation хранит исходный `unit text`.

Предлагаемая будущая структура:

```text
units
  id uuid PK
  code text UNIQUE
  symbol text
  name text

indicator_units
  indicator_id uuid FK -> indicators.id
  unit_id uuid FK -> units.id
  is_canonical boolean
  PRIMARY KEY (indicator_id, unit_id)
```

Универсальный `multiplier` в `units` не добавляется: преобразование массовой и
молярной концентрации может зависеть от конкретного indicator.

UCUM/LOINC mappings лучше хранить отдельными внешними mappings, а не делать
внутренние `code` зависимыми от внешнего справочника.

<a id="medical-orders"></a>

## 17. Назначения — `medical_orders` (`Accepted`)

### 17.1. Назначение и кейсы

Назначение препаратов, анализов, исследований и тп. Создаётся во время encounter либо напрямую из карточки пациента.

### 17.2. Поля

| Поле              | Тип                    | Null | Назначение                           |
| ----------------- | ---------------------- | ---: | ------------------------------------ |
| `id`              | `uuid`                 |   no | Primary key.                         |
| `organization_id` | `uuid`                 |   no | Tenant owner.                        |
| `patient_id`      | `uuid`                 |   no | Пациент.                             |
| `encounter_id`    | `uuid`                 |  yes | Encounter создания, если есть.       |
| `title`           | `text`                 |   no | Название назначения.                 |
| `instructions`    | `text`                 |  yes | Свободная инструкция.                |
| `comment`         | `text`                 |  yes | Изменяемый комментарий врача.        |
| `status`          | `medical_order_status` |   no | Текущее состояние.                   |
| `start_date`      | `date`                 |  yes | Дата начала.                         |
| `due_date`        | `date`                 |  yes | Плановая дата завершения/исполнения. |
| `doctor_id`       | `uuid`                 |   no | Автор.                               |
| `created_at`      | `timestamptz`          |   no | Время создания.                      |
| `updated_at`      | `timestamptz`          |   no | Последнее изменение current state.   |
| `deleted_at`      | `timestamptz`          |  yes | Soft delete.                         |

### 17.3. Связи и constraints

```text
FOREIGN KEY (organization_id, patient_id)
  REFERENCES patients(organization_id, id)
```

Назначение принадлежит пациенту той же организации.

```text
FOREIGN KEY (organization_id, patient_id, encounter_id)
  REFERENCES encounters(organization_id, patient_id, id)
```

Если указан приём, он принадлежит тому же пациенту и организации.

```text
FOREIGN KEY (organization_id, doctor_id)
  REFERENCES memberships(organization_id, user_id)        # Accepted
```

Врач — автор назначения имеет membership в его организации (`Accepted`).

```text
CHECK (btrim(title) <> '')
```

Название назначения не может быть пустым или состоять только из пробелов.

```text
CHECK (start_date IS NULL OR due_date IS NULL OR due_date >= start_date)
```

Если обе даты указаны, срок исполнения не может быть раньше начала.

### 17.4. Индексы — `Accepted`

```text
(organization_id, patient_id, created_at DESC, id)
  WHERE deleted_at IS NULL
```

Неудалённые назначения пациента, новые первыми.

```text
(organization_id, patient_id, status, due_date, id)
  WHERE deleted_at IS NULL
```

Неудалённые назначения пациента выбранного статуса по сроку исполнения.

```text
(organization_id, encounter_id)
  WHERE deleted_at IS NULL AND encounter_id IS NOT NULL
```

Неудалённые назначения конкретного приёма; назначения без приёма исключены.

### 17.5. Комментарий и история

`comment` хранит текущий текст и редактируется врачом. Отдельной таблицы
заметок нет. `doctor_id` назначения остаётся автором создания.

Общая история в `patient_change_events` — `Deferred`: в MVP прежние значения
комментария и других полей не сохраняются. При внедрении истории состав
типизированных изменений определяется в коде.

`completed_at` в MVP не добавляется (`Accepted`). Статус `completed`
не требует отдельной даты фактического выполнения.

<a id="document-deletion"></a>

## 18. Удаление документа и производные медицинские данные — `Deferred`

Весь блок — `Deferred`: не входит в MVP. Описание ниже — неподтверждённый
черновик будущей схемы; поля, связи и индексы сейчас не создаются.

Варианты:

1. Скрывать/удалять результаты вместе с документом.
2. Сохранять результаты и ссылку на soft-deleted документ.
3. Сохранять подтверждённые врачом результаты, а неподтверждённые исключать из
   клинических представлений.

Рекомендация:

- не удалять `lab_reports` и `observations` физически;
- не обнулять `document_id` при soft delete;
- сохранять provenance;
- неподтверждённые результаты удалённого документа не показывать как актуальные;
- подтверждённые результаты сохранять с признаком недоступного источника.

Для такого поведения нужен `verification_status`/`clinical_status` и явно
определённые default filters.

<a id="timeline"></a>

## 19. Таймлайн пациента (timeline) — `Accepted` как read model

Отдельная таблица timeline на текущем этапе не создаётся.

Timeline доступен только для неудалённого пациента; удалённые записи его
пользовательских сущностей исключаются из источников.

Источники событий:

```text
encounters.started_at
documents.document_date / documents.created_at
medical_orders.created_at
```

После внедрения общей истории `patient_change_events` может стать ещё одним
источником timeline; в текущем MVP её нет.

На первом этапе используется `UNION ALL` read query с keyset pagination.
Материализованный read model вводится только после измеренной проблемы
производительности.

Отложенный UX-вопрос: документ laboratory и созданный из него `lab_report` могут
дать два события. Правило группировки/дедупликации задаётся presentation/read
model, а не физическим удалением одного события.

<a id="encounter-list"></a>

## 20. Глобальный список приёмов (`encounters`)

Основной источник — `encounters`. Текущий экран показывает все приёмы
конкретного врача по всем пациентам внутри выбранной организации.

Обязательные условия: `organization_id`, `doctor_id`,
`encounters.deleted_at IS NULL` и `patients.deleted_at IS NULL`.

Фильтры:

- период по `started_at`;
- `patient_id`;
- `status`;

История внутри карточки пациента использует `organization_id`, `patient_id` и
`encounters.deleted_at IS NULL` и доступна только для неудалённого пациента.
Для неё не требуется фильтр по врачу; видимость приёмов
других врачей определяется access policy.

Стабильная сортировка:

```text
ORDER BY started_at DESC, id DESC
```

Рекомендуется keyset pagination по `(started_at, id)`, а не глубокий `OFFSET`.

<a id="async-processing"></a>

## 21. Поддержка OCR/extraction — `Deferred`

Весь блок — `Deferred`: не входит в MVP. Описание ниже — неподтверждённый
черновик будущей схемы; поля, связи и индексы сейчас не создаются.

### 21.1. Исходящие события — `outbox_events` (`Deferred`, схема не утверждена)

[ADR-0004](adr/0004-transactional-outbox.md) требует transactional outbox при
внедрении document-processing pipeline, не при обычной загрузке файла.
Фоновая очистка S3 остаётся нужна независимо от OCR; механизм пока `Open`.

Предварительные поля:

```text
id uuid PK                    # message id
organization_id uuid nullable
event_type text
aggregate_type text
aggregate_id uuid
contract_version text
payload jsonb
available_at timestamptz
created_at timestamptz
published_at timestamptz nullable
attempt_count integer
last_error_code text nullable
```

`payload` допустим как versioned integration envelope, но не заменяет
реляционную медицинскую модель. В него без необходимости не помещаются ФИО,
OCR-текст и медицинские значения.

Нужен индекс очереди неопубликованных событий:

```text
(available_at, created_at)
  WHERE published_at IS NULL
```

Назначение: быстро выбирать ещё не опубликованные события, которые уже можно
отправлять, в порядке `available_at`, а затем `created_at`. Уже опубликованные
события в индекс не входят.

### 21.2. Задания обработки документов — `document_processing_jobs` (`Deferred`, схема не утверждена)

Таблица принадлежит capability OCR/extraction, а не Documents. Задания создаются
отдельной операцией после регистрации документа. Наличие заданий и их результат
не влияют на загрузку, просмотр или скачивание исходного файла.

At-least-once delivery требует устойчивой идемпотентности по `message_id` и
`job_id`. Предварительная модель:

```text
document_processing_jobs
  id uuid PK                    # job_id
  organization_id uuid
  document_id uuid
  kind extraction
  status queued | processing | completed | failed
  contract_version text
  attempt_number integer
  created_at timestamptz
  started_at timestamptz nullable
  finished_at timestamptz nullable
  error_code text nullable

```

```text
UNIQUE (document_id, kind, attempt_number)
```

Номер попытки уникален для сочетания документа и типа задания.

Статусы выше — предварительное предложение для задания, не enum документа.
Создание задания и processing outbox event выполняются одной DB transaction.
Ручной или автоматический trigger запуска, retries и reprocessing проектируются
отдельно. Медицинские значения и OCR text в error fields не записываются.

<a id="audit-events"></a>

## 22. События аудита — `audit_events` (обязательно до production, exact schema `Proposed`)

Audit log отделён от application logs и является append-only control.

Предварительные поля:

```text
id uuid PK
organization_id uuid
actor_user_id uuid nullable
action text
resource_type text
resource_id uuid nullable
request_id text
occurred_at timestamptz
metadata jsonb nullable
```

Audit должен покрывать как минимум:

- создание, изменение и просмотр пациента;
- upload, download и delete документа;

После внедрения соответствующих фич audit также покрывает исправление
извлечённого медицинского результата и генерацию отчёта.

Audit фиксирует факт и технический контекст действия, но не становится копией
медицинской записи. `metadata` имеет строгую allowlist и не содержит ФИО,
диагнозы, OCR text или лабораторные значения без отдельного обоснования.

<a id="reference-ranges"></a>

## 23. Референсные диапазоны — `reference_ranges` (`Deferred`)

Весь блок — `Deferred`: не входит в MVP. Описание ниже — неподтверждённый
черновик будущей схемы; поля, связи и индексы сейчас не создаются.

В первой итерации laboratory reference range предлагается сохранять snapshot-полями observation:

```text
reference_min
reference_max
reference_text
```

Отдельный справочник `reference_ranges` добавляется, когда появится конкретная
логика пользовательских диапазонов, включая scope:

- organization;
- конкретный пациент;
- sex/age;
- specimen/method;
- период действия и приоритет правил.

Snapshot на observation всё равно сохраняется: последующее изменение
справочника не должно менять историческую интерпретацию исходного бланка.

<a id="mvp"></a>

## 24. Состав первого MVP без OCR

### 24.1. Уже `Accepted`

- `patients`, `encounters`, `diagnoses`, `documents`, `medical_orders`;
- изменяемый `comment` назначения, без типа и отдельной таблицы заметок;
- UUID, `timestamptz` для моментов, `date` для календарных дат;
- soft delete пользовательских сущностей, без каскадного удаления истории;
- tenant filtering и составные FK для пациента/приёма;
- документы через Nest API и private S3, независимо от OCR;
- timeline как read model, отдельной таблицы нет;
- экран всех приёмов врача и история приёмов пациента;
- текущий набор индексов пяти сущностей как стартовый, с пересмотром при реализации;
- отсутствие `completed_at` у назначений на MVP;
- запрет замены исходного файла существующего документа;
- явный возврат завершённого приёма в черновик с очисткой `completed_at`;
- soft delete пациента без изменения дочерних записей, с блокированием
  доступа к его данным и отдельным восстановлением.

### 24.2. Требуют решения перед соответствующей реализацией

- минимальная Identity-схема принята в ADR-0010 и разделе 6.

`audit_events` обязателен до первого production release, даже без OCR.
Для локального прототипа на synthetic data можно проектировать его отдельно.
Без согласованного audit и остальных release gates реальные медицинские данные
не используются.

### 24.3. Не входит в первую схему — `Deferred`

`lab_reports`, `observations`, `indicators`, `indicator_aliases`, `units`,
`indicator_units`, `reference_ranges`, `document_processing_jobs`,
`outbox_events` для OCR; лабораторные enum, индексы и candidate keys.
Отдельно отложены `patient_change_events`, её enum и индексы.
Все описания этой фичи сохранены для будущего обсуждения, но не утверждены
для реализации. Надёжная очистка S3 не отложена вместе с OCR.

<a id="later"></a>

## 25. Что лучше добавить позже

- общая история `patient_change_events` с типизированными payload в коде;
- нормализованный справочник units и conversions;
- UCUM/LOINC mappings;
- specimen/system/method у indicators;
- tenant-specific aliases;
- сложные reference-range rules;
- structured dosage/frequency/route;
- drug dictionary и ICD;
- связь назначения с выполненным документом/исследованием;
- optimistic locking через `version`;
- assignment пациентов врачам;
- PostgreSQL RLS, только после отдельного решения;
- materialized timeline;
- развитая модель report/observation revisions;
- структурированные raw-extraction таблицы; крупные OCR artifacts остаются в S3.

<a id="open-decisions"></a>

## 26. Решения перед созданием схемы и отложенные вопросы

### 26.1. Открытые вопросы текущего MVP

| ID      | Решение                                                                                                                                                                                  | Предложение — не принято автоматически                                                                                                                                                                                                  |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MVP-001 (закрыт, ADR-0010) | Минимальные `organizations`, `users`, `memberships` и FK `doctor_id`. Identity-таблицы реализованы вместе с локальным входом.                                                     | Принято в разделе 6. Membership деактивируется. Существующие tenant IDs сохраняются неактивными без выдачи доступа.                                                                |

Принцип составных tenant/patient FK уже подтверждён и больше не является
открытым вопросом. Дополнительные UNIQUE создаются только под используемые FK.
Генерация UUID, обновление `updated_at` и defaults enum фиксируются при
реализации; отдельного продуктового обсуждения не требуют.

### 26.2. До файлового workflow и production, не блокируют описание пяти таблиц

| ID      | Решение                                                                                        | Когда требуется                                                                                                                  |
| ------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| OPS-001 | Retention файлов, окно восстановления, надёжная фоновая S3-очистка с retries и orphan cleanup. | До физического удаления файлов; механизм нельзя считать частью отложенного OCR. Может потребовать отдельной технической таблицы. |
| OPS-002 | Точная схема `audit_events`, события, индексы, grants и retention.                             | До первого production release. Не заменять клинической `patient_change_events`.                                                  |
| OPS-003 (закрыт для пилота, ADR-0010) | Authentication/session/active organization и access policies.                                  | Принято для пилота в ADR-0010. Совместная работа и несколько кабинетов требуют расширения.                               |
| OPS-004 | Compliance, согласия, сроки хранения, backup/restore и остальные release gates baseline.       | До реальных медицинских данных.                                                                                                  |

### 26.3. Вопросы отложенных фич — `Deferred`

| ID     | Решение                                                           |
| ------ | ----------------------------------------------------------------- |
| DB-006 | Общая история: payload/union, правила событий и сохраняемых полей определяются в коде при внедрении. |
| DB-008 | Lab report source, verification и точность времени.               |
| DB-009 | Observation raw/reference/operator fields и XOR.                  |
| DB-010 | Исправления и повторная обработка observations.                   |
| DB-011 | Indicator specimen/system boundary, aliases и единицы.            |
| DB-013 | Производные медицинские данные после удаления документа.          |
| DB-014 | Точные outbox/job schemas, запуск OCR, retries и идемпотентность. |

Эти вопросы не блокируют создание схемы текущего MVP.
