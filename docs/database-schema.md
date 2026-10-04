# Database schema Medved

> Статус документа: **Draft — поэтапная проверка**<br>
> Актуализирован: **2026-10-04**<br>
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
- [10. История диагнозов — `diagnosis_history`](#diagnosis-history)
- [11. Документы — `documents`](#documents)
- [12. Лабораторные исследования — `lab_reports`](#lab-reports)
- [13. Лабораторные результаты — `observations`](#observations)
- [14. Справочник показателей — `indicators`](#indicators)
- [15. Варианты названий показателей — `indicator_aliases`](#indicator-aliases)
- [16. Единицы измерения](#units)
- [17. Назначения — `medical_orders`](#medical-orders)
- [18. Заметки по назначениям — `medical_order_notes`](#medical-order-notes)

Сквозные сценарии и план проверки:

- [19. Удаление документа и производные данные](#document-deletion)
- [20. Таймлайн пациента](#timeline)
- [21. Глобальный список приёмов](#encounter-list)
- [22. Поддержка асинхронной обработки](#async-processing)
- [23. События аудита — `audit_events`](#audit-events)
- [24. Референсные диапазоны](#reference-ranges)
- [25. Обязательно для MVP](#mvp)
- [26. Добавить позже](#later)
- [27. Реестр открытых решений](#open-decisions)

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

### 2.1. Продуктовые сценарии

Схема должна поддерживать:

1. Создание и ведение карточки пациента.
2. Создание приёма врачом.
3. Фиксацию жалоб, анамнеза, осмотра, заключения и рекомендаций.
4. Создание диагноза и сохранение истории его состояния.
5. Загрузку медицинских документов и их безопасную обработку.
6. Создание назначений во время приёма или напрямую из карточки пациента.
7. Извлечение лабораторных исследований и отдельных показателей.
8. Просмотр приёмов, документов, диагнозов, назначений, исследований и динамики показателей пациента.
9. Список всех приёмов конкретного врача и история приёмов внутри пациента; фильтры по дате, пациенту и статусу.

### 2.2. Что не входит в текущую предметную модель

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

### 3.3. Составные tenant foreign keys — `Proposed`

Для защиты от случайной cross-tenant или cross-patient связи предлагаются
составные FK. Родительские таблицы получают candidate keys:

```text
patients       UNIQUE (organization_id, id)
encounters     UNIQUE (organization_id, id)
encounters     UNIQUE (organization_id, patient_id, id)
diagnoses      UNIQUE (organization_id, id)
diagnoses      UNIQUE (organization_id, patient_id, id)
documents      UNIQUE (organization_id, id)
documents      UNIQUE (organization_id, patient_id, id)
lab_reports    UNIQUE (organization_id, id)
lab_reports    UNIQUE (organization_id, patient_id, id)
medical_orders UNIQUE (organization_id, id)
medical_orders UNIQUE (organization_id, patient_id, id)
```

Глобальный UUID уже уникален. Эти дополнительные constraints нужны как targets
для составных FK и для проверки принадлежности связанных строк одному tenant и
пациенту.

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

Append-only таблицы не имеют soft delete:

- `diagnosis_history`;
- `medical_order_notes`;
- `audit_events`;
- `outbox_events`.

Lifecycle `lab_reports` и `observations` при удалении документа пока имеет
статус `Open`; физическое каскадное удаление не допускается.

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
      │    └── diagnosis_history
      ├── documents
      │    └── lab_reports
      │         └── observations ─── indicators
      └── medical_orders
           └── medical_order_notes

encounters являются необязательным контекстом для:
- diagnoses.created_encounter_id
- diagnosis_history.encounter_id
- documents.encounter_id
- medical_orders.encounter_id
- medical_order_notes.encounter_id
```

Encounter не владеет всей медицинской историей. Диагноз, документ и назначение
принадлежат пациенту и только опционально связаны с конкретным приёмом.

Названия сущностей в документе:

| Таблица / сущность         | Русское название                     | Статус в схеме                                          |
| -------------------------- | ------------------------------------ | ------------------------------------------------------- |
| `organizations`            | Организации                          | Граница tenant; точная схема открыта.                   |
| `users`                    | Пользователи                         | Глобальные учётные записи; точная схема открыта.        |
| `memberships`              | Участие пользователя в организации   | Связь пользователя и организации; точная схема открыта. |
| `patients`                 | Пациенты                             | Основная таблица.                                       |
| `encounters`               | Приёмы                               | Основная таблица.                                       |
| `diagnoses`                | Диагнозы                             | Текущее состояние.                                      |
| `diagnosis_history`        | История диагнозов                    | Append-only события.                                    |
| `documents`                | Документы                            | Метаданные файлов.                                      |
| `lab_reports`              | Лабораторные исследования (бланки)   | Группа результатов.                                     |
| `observations`             | Лабораторные результаты (показатели) | Отдельные значения.                                     |
| `indicators`               | Справочник показателей               | Нормализованные понятия.                                |
| `indicator_aliases`        | Варианты названий показателей        | Предложено для нормализации.                            |
| `units`                    | Единицы измерения                    | Отложено.                                               |
| `indicator_units`          | Допустимые единицы показателей       | Отложено.                                               |
| `medical_orders`           | Назначения                           | Текущее состояние.                                      |
| `medical_order_notes`      | Заметки по назначениям               | Append-only наблюдения.                                 |
| `outbox_events`            | Исходящие события                    | Техническая очередь публикации.                         |
| `document_processing_jobs` | Задания обработки документов         | Точная схема открыта.                                   |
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

### 5.5. `document_processing_status` — `Open`, ограничен Accepted ADR

Первоначально предложено:

```text
pending | processing | completed | failed
```

[ADR-0003](adr/0003-document-upload-quarantine.md) требует lifecycle:

```text
uploading
  -> quarantined
  -> queued
  -> processing
  -> completed | rejected | failed
```

`uploaded` является событием перехода, а не доверенным persisted state.

Перевод состояний из ADR: `uploading` — ожидается/идёт загрузка,
`quarantined` — загружен, но ещё не проверен, `queued` — поставлен в очередь,
`processing` — обрабатывается, `completed` — обработан, `rejected` — отклонён
при проверке, `failed` — обработка завершилась ошибкой. Для первоначального
варианта `pending` означает «ожидает обработки», но не различает эти этапы.

Рекомендация: подтвердить enum из ADR. Четырёх состояний недостаточно, чтобы
отличать незагруженный объект, quarantine, очередь и отклонённый файл.

TODO: нужно обсудить, пояснить

### 5.6. `medical_order_type` — `Accepted`

```text
medication | laboratory | instrumental | referral | procedure | other
```

Тип назначения: `medication` — лекарство, `laboratory` — лабораторное
исследование, `instrumental` — инструментальное исследование,
`referral` — направление к специалисту, `procedure` — процедура,
`other` — другое назначение.

### 5.7. `medical_order_status` — `Accepted`

```text
active | completed | cancelled
```

Статус назначения: `active` — действует, `completed` — выполнено,
`cancelled` — отменено.

### 5.8. `observation_value_operator` — `Proposed`

```text
lt | lte | eq | gte | gt
```

Нужен для результатов `< 0.01`, `> 100` и аналогичных значений. Исходное
представление в любом случае сохраняется отдельно.

Оператор сравнения перед числом: `lt` — меньше (`<`), `lte` — меньше или
равно (`≤`), `eq` — равно (`=`), `gte` — больше или равно (`≥`),
`gt` — больше (`>`).

<a id="identity"></a>

## 6. Пользователи, организации и участие в них (Identity)

### 6.1. Статус

`Organization`, `User` и `Membership` как отдельные сущности — `Accepted` в
architecture baseline. Точные поля и схема roles/permissions — `Open` и будут прорабатываться вместе с Identity-модулем.

Медицинская схема предполагает следующий минимальный контракт:

```text
organizations   # организации
  id uuid PK

users           # пользователи
  id uuid PK

memberships     # участие пользователя в организации
  id uuid PK
  organization_id uuid FK -> organizations.id
  user_id uuid FK -> users.id
  status active | inactive  # действует | прекращено
  UNIQUE (organization_id, user_id)
```

TODO: нужно обсудить пояснить

`doctor_id`, `created_by` и `uploaded_by` сейчас означают `users.id`.

### 6.2. Actor constraint — `Proposed`

Для tenant-owned строк предлагается FK:

```text
(organization_id, actor_user_id)
  -> memberships(organization_id, user_id)
```

Он гарантирует, что actor хотя бы существовал в организации. Активность
membership в момент операции дополнительно проверяет service. Membership с
историческими ссылками не удаляется физически, а деактивируется.

TODO: нужно обсудить пояснить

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
FOREIGN KEY (organization_id) REFERENCES organizations(id)
CHECK (btrim(full_name) <> '')
```

Не добавляются:

- `UNIQUE (phone)`;
- `UNIQUE (email)`;
- уникальность по ФИО и дате рождения.

Проверка реалистичности даты рождения и форматов контактов выполняется на входе.
Constraint с `current_date` не фиксируется, чтобы CHECK не зависел от текущего
времени.

### 7.4. Индексы — `Accepted`

```text
(organization_id, created_at DESC, id)
  WHERE deleted_at IS NULL
```

Назначение: список неудалённых пациентов выбранной организации в порядке от
новых к старым; `id` обеспечивает стабильную сортировку и keyset pagination.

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

FOREIGN KEY (organization_id, patient_id)
  REFERENCES patients(organization_id, id)

FOREIGN KEY (organization_id, doctor_id)
  REFERENCES memberships(organization_id, user_id)

CHECK (completed_at IS NULL OR completed_at >= started_at)
```

Составные FK обеспечивают принадлежность пациента и врача организации приёма
(`Proposed`, см. раздел 3.3). Активность membership, права врача и отсутствие
soft delete у пациента проверяются приложением.

Constraint статуса и времени завершения — `Accepted`:

```sql
CHECK (
  (status = 'completed' AND completed_at IS NOT NULL)
  OR
  (status = 'draft' AND completed_at IS NULL)
)
```

У завершённого приёма `completed_at` обязателен, у черновика — `NULL`.
`status` и `completed_at` обновляются одновременно.
Если `completed_at` заполнен, он не может быть раньше `started_at`.

`deleted_at` от статуса не зависит: soft delete завершённого приёма не должен
сбрасывать `status` или `completed_at`.

### 8.4. Индексы — `Proposed`

```text
(organization_id, doctor_id, started_at DESC, id DESC)
  WHERE deleted_at IS NULL

(organization_id, patient_id, started_at DESC, id DESC)
  WHERE deleted_at IS NULL
```

- `(organization_id, doctor_id, started_at DESC, id DESC)` — все приёмы
  конкретного врача по всем пациентам, новые первыми.
- `(organization_id, patient_id, started_at DESC, id DESC)` — история приёмов
  конкретного пациента, новые первыми.

Оба индекса содержат только неудалённые приёмы. `id DESC` задаёт стабильный
порядок при одинаковом времени и совпадает с сортировкой списков. Фильтры по
дате и статусу остаются возможными; отдельный индекс по статусу сейчас не нужен.

<a id="encounter-lifecycle"></a>

### 8.5. Удаление — `Accepted`

Приём удаляется через `deleted_at` и исключается из обычных списков.
Строка, её статус и ссылки на неё сохраняются. Связанные медицинские сущности
не удаляются каскадно.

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
| `created_by`           | `uuid`             |   no | Пользователь, создавший диагноз.                 |
| `created_at`           | `timestamptz`      |   no | Время создания.                                  |
| `updated_at`           | `timestamptz`      |   no | Время изменения current state.                   |
| `deleted_at`           | `timestamptz`      |  yes | Soft delete.                                     |

### 9.3. Связи и constraints

```text
FOREIGN KEY (organization_id, patient_id)
  REFERENCES patients(organization_id, id)

FOREIGN KEY (organization_id, patient_id, created_encounter_id)
  REFERENCES encounters(organization_id, patient_id, id)

FOREIGN KEY (organization_id, created_by)
  REFERENCES memberships(organization_id, user_id)        # Proposed

CHECK (btrim(title) <> '')
```

### 9.4. Индексы — `Proposed`

```text
(organization_id, patient_id, status, updated_at DESC, id)
  WHERE deleted_at IS NULL

(organization_id, created_encounter_id)
  WHERE deleted_at IS NULL AND created_encounter_id IS NOT NULL
```

- `(organization_id, patient_id, status, updated_at DESC, id)` — список
  актуальных диагнозов пациента с фильтром по статусу, новые изменения первыми.
- `(organization_id, created_encounter_id)` — поиск диагнозов, созданных во
  время конкретного приёма; строки без encounter в индекс не входят.

<a id="diagnosis-history"></a>

## 10. История диагнозов — `diagnosis_history` (`Accepted` core, tenant columns `Proposed`)

### 10.1. Назначение и кейсы

Append-only история состояний диагноза. Создание диагноза и первая history row
происходят в одной транзакции. Каждая смена состояния обновляет `diagnoses` и
добавляет новую history row в той же транзакции.

Пример:

```text
12.01 suspected  "Повышен ТТГ"
03.02 confirmed  "Подтверждено повторными анализами"
18.08 resolved
```

### 10.2. Поля

| Поле              | Тип                | Null | Статус   | Назначение                                 |
| ----------------- | ------------------ | ---: | -------- | ------------------------------------------ |
| `id`              | `uuid`             |   no | Accepted | Primary key.                               |
| `organization_id` | `uuid`             |   no | Proposed | Прямая tenant ownership.                   |
| `patient_id`      | `uuid`             |   no | Proposed | Защита связи с encounter другого пациента. |
| `diagnosis_id`    | `uuid`             |   no | Accepted | Диагноз.                                   |
| `encounter_id`    | `uuid`             |  yes | Accepted | Приём, в котором зафиксировано изменение.  |
| `status`          | `diagnosis_status` |   no | Accepted | Новый status после изменения.              |
| `comment`         | `text`             |  yes | Accepted | Комментарий к этому состоянию.             |
| `created_by`      | `uuid`             |   no | Accepted | Actor изменения.                           |
| `created_at`      | `timestamptz`      |   no | Accepted | Время события.                             |

### 10.3. Рекомендуемые связи

```text
FOREIGN KEY (organization_id, patient_id, diagnosis_id)
  REFERENCES diagnoses(organization_id, patient_id, id)

FOREIGN KEY (organization_id, patient_id, encounter_id)
  REFERENCES encounters(organization_id, patient_id, id)

FOREIGN KEY (organization_id, created_by)
  REFERENCES memberships(organization_id, user_id)
```

Без `organization_id` и `patient_id` tenant isolation требует обязательного
join с `diagnoses`, а БД не может запретить ссылку на encounter другого пациента.

### 10.4. Индексы — `Proposed`

```text
(diagnosis_id, created_at, id)

(encounter_id, created_at, id)
  WHERE encounter_id IS NOT NULL
```

- `(diagnosis_id, created_at, id)` — полная хронология одного диагноза.
- `(encounter_id, created_at, id)` — изменения диагнозов, зафиксированные во
  время конкретного приёма; события без encounter в индекс не входят.

### 10.5. Изменение title — `Open`

Текущая история хранит `status/comment`, но не изменение `title`. Нужно выбрать:

1. `title` неизменяем после создания;
2. добавить `title` в snapshot каждой history row;
3. считать таблицу только историей статусов и завести отдельную модель revisions.

Audit log не заменяет клиническую историю состояния.

<a id="documents"></a>

## 11. Документы — `documents` (`Accepted`, кроме processing enum)

### 11.1. Назначение и кейсы

Метаданные пользовательского документа и ссылка на private S3 object. Документ
принадлежит пациенту и опционально связан с encounter. Сам файл в PostgreSQL не
хранится.

### 11.2. Поля

| Поле                | Тип             | Null | Назначение                                      |
| ------------------- | --------------- | ---: | ----------------------------------------------- |
| `id`                | `uuid`          |   no | Primary key.                                    |
| `organization_id`   | `uuid`          |   no | Tenant owner.                                   |
| `patient_id`        | `uuid`          |   no | Пациент документа.                              |
| `encounter_id`      | `uuid`          |  yes | Контекст приёма.                                |
| `type`              | `document_type` |   no | Медицинская категория.                          |
| `title`             | `text`          |   no | Пользовательское название.                      |
| `document_date`     | `date`          |  yes | Дата документа/исследования, не upload time.    |
| `object_key`        | `text`          |   no | Внутренний случайный S3 key. Не URL.            |
| `original_filename` | `text`          |   no | Имя файла от пользователя. Может содержать PII. |
| `mime_type`         | `text`          |   no | MIME; точная семантика ниже.                    |
| `size_bytes`        | `bigint`        |   no | Размер файла в байтах.                          |
| `processing_status` | enum            |   no | Техническое состояние upload/processing.        |
| `comment`           | `text`          |  yes | Пользовательский комментарий.                   |
| `uploaded_by`       | `uuid`          |   no | Пользователь, инициировавший upload.            |
| `created_at`        | `timestamptz`   |   no | Создание DB record до upload.                   |
| `updated_at`        | `timestamptz`   |   no | Последнее изменение current state.              |
| `deleted_at`        | `timestamptz`   |  yes | Soft delete.                                    |

### 11.3. Связи и constraints

```text
FOREIGN KEY (organization_id, patient_id)
  REFERENCES patients(organization_id, id)

FOREIGN KEY (organization_id, patient_id, encounter_id)
  REFERENCES encounters(organization_id, patient_id, id)

FOREIGN KEY (organization_id, uploaded_by)
  REFERENCES memberships(organization_id, user_id)        # Proposed

UNIQUE (object_key)
CHECK (btrim(title) <> '')
CHECK (btrim(object_key) <> '')
CHECK (btrim(original_filename) <> '')
CHECK (size_bytes > 0)
```

`object_key` не переиспользуется после soft delete.

### 11.4. Индексы — `Proposed`

```text
(organization_id, patient_id, document_date DESC NULLS LAST, id)
  WHERE deleted_at IS NULL

(organization_id, encounter_id)
  WHERE deleted_at IS NULL AND encounter_id IS NOT NULL

(organization_id, processing_status, created_at, id)
  WHERE deleted_at IS NULL
```

- `(organization_id, patient_id, document_date DESC NULLS LAST, id)` — список
  документов пациента по дате самого документа; записи без даты идут последними.
- `(organization_id, encounter_id)` — документы, прикреплённые к конкретному
  приёму; документы без encounter в индекс не входят.
- `(organization_id, processing_status, created_at, id)` — поиск документов в
  конкретном техническом состоянии, например ожидающих обработки или
  завершившихся ошибкой.

Все три индекса содержат только неудалённые документы.

### 11.5. Metadata trust — `Open`

Browser MIME и размер не являются доверенными. Нужно подтвердить один вариант:

1. `mime_type` и `size_bytes` после validation заменяются проверенными значениями;
2. отдельно хранятся declared и detected/actual значения.

Рекомендация — второй вариант:

```text
declared_mime_type text
detected_mime_type text nullable
declared_size_bytes bigint
actual_size_bytes bigint nullable
```

`original_filename`, MIME и иные file metadata не должны попадать в логи без
явной allowlist.

<a id="lab-reports"></a>

## 12. Лабораторные исследования — `lab_reports` (core `Accepted`, lifecycle `Open`)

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

FOREIGN KEY (organization_id, patient_id, document_id)
  REFERENCES documents(organization_id, patient_id, id)

CHECK (
  collected_at IS NULL
  OR reported_at IS NULL
  OR reported_at >= collected_at
)
```

### 12.4. Индексы — `Proposed`

```text
(organization_id, patient_id, collected_at DESC NULLS LAST, id)

(organization_id, document_id)
  WHERE document_id IS NOT NULL
```

- `(organization_id, patient_id, collected_at DESC NULLS LAST, id)` — история
  лабораторных исследований пациента по времени забора материала.
- `(organization_id, document_id)` — поиск исследований, извлечённых из
  конкретного документа; ручные исследования без документа в индекс не входят.

### 12.5. Открытые поля

Требуется решить необходимость:

- `source_type`: `document | manual | import`;
- `created_by` для ручного ввода;
- `verification_status`: `unverified | verified | corrected`;
- `updated_at` либо immutable revision model;
- `processing_job_id` или другой provenance до конкретной попытки extraction.

`document.processing_status = completed` означает техническое завершение, но
не подтверждение врачом корректности медицинских данных.

### 12.6. Точность времени — `Open`

Если источник содержит только дату забора, `timestamptz` вынуждает придумать
время. Возможные варианты:

1. разрешить приблизительное время по документированной конвенции;
2. хранить отдельно `collected_date date` и `collected_at timestamptz`;
3. добавить `time_precision: date | datetime`.

<a id="observations"></a>

## 13. Лабораторные результаты — `observations` (core `Accepted`, fidelity fields `Proposed`)

### 13.1. Назначение и кейсы

Один нормализованный лабораторный показатель. Используется для отображения
исследования и динамики показателя пациента.

Если indicator ещё не распознан, строка не должна молча связываться с неверным
indicator. Нераспознанное извлечение остаётся техническим результатом/review
item до нормализации.

### 13.2. Поля

| Поле              | Тип           | Null | Статус   | Назначение                             |
| ----------------- | ------------- | ---: | -------- | -------------------------------------- |
| `id`              | `uuid`        |   no | Accepted | Primary key.                           |
| `organization_id` | `uuid`        |   no | Accepted | Tenant owner.                          |
| `patient_id`      | `uuid`        |   no | Accepted | Пациент.                               |
| `lab_report_id`   | `uuid`        |   no | Accepted | Исследование.                          |
| `indicator_id`    | `uuid`        |   no | Accepted | Нормализованный показатель.            |
| `value_numeric`   | `numeric`     |  yes | Accepted | Распознанное числовое значение.        |
| `value_text`      | `text`        |  yes | Accepted | Качественный результат.                |
| `value_operator`  | enum          |  yes | Proposed | `<`, `<=`, `=`, `>=`, `>`.             |
| `raw_value`       | `text`        |   no | Proposed | Исходное представление значения.       |
| `unit`            | `text`        |  yes | Accepted | Единица как в источнике на MVP.        |
| `reference_min`   | `numeric`     |  yes | Accepted | Нижняя числовая граница.               |
| `reference_max`   | `numeric`     |  yes | Accepted | Верхняя числовая граница.              |
| `reference_text`  | `text`        |  yes | Proposed | Исходный сложный референс.             |
| `source_flag`     | `text`        |  yes | Proposed | Флаг лаборатории: `H`, `L`, `+` и т.п. |
| `measured_at`     | `timestamptz` |   no | Accepted | Время измерения/взятия для динамики.   |
| `created_at`      | `timestamptz` |   no | Accepted | Время создания DB row.                 |

### 13.3. Связи и constraints

```text
FOREIGN KEY (organization_id, patient_id, lab_report_id)
  REFERENCES lab_reports(organization_id, patient_id, id)

FOREIGN KEY (indicator_id)
  REFERENCES indicators(id)

CHECK (
  (value_numeric IS NOT NULL AND value_text IS NULL)
  OR
  (value_numeric IS NULL AND value_text IS NOT NULL)
)

CHECK (
  reference_min IS NULL
  OR reference_max IS NULL
  OR reference_min <= reference_max
)

CHECK (value_operator IS NULL OR value_numeric IS NOT NULL)
```

Правило XOR между numeric/text — `Proposed`: нужно подтвердить, существуют ли
реальные кейсы, где одно наблюдение должно иметь обе интерпретации.

### 13.4. Семантика значений — `Proposed`

- `raw_value` сохраняет `<0.01`, `не обнаружено`, `1:160` без потери смысла.
- `value_numeric` и `value_text` — распарсенное значение в исходной единице.
- `unit` на MVP содержит исходную единицу, а не обещает нормализацию.
- `reference_min/max` выражены в той же единице, что `value_numeric`.
- `reference_text` хранит сложные возрастные, половые или качественные нормы.
- `source_flag` сохраняет оценку самой лаборатории и не вычисляется заново.

Отдельный `reference_unit` не нужен, если соблюдается правило общей единицы.
Нестандартное исходное представление сохраняется в `reference_text`.

### 13.5. Индексы — `Proposed`

```text
(organization_id, patient_id, indicator_id, measured_at DESC, id)

(lab_report_id, id)
```

- `(organization_id, patient_id, indicator_id, measured_at DESC, id)` — значения
  одного показателя пациента в хронологическом порядке; основной индекс для
  графика динамики.
- `(lab_report_id, id)` — все показатели, входящие в один лабораторный бланк.

### 13.6. Исправления и повторная обработка — `Open`

Текущая таблица не имеет `updated_at`, soft delete или истории. До поддержки
ручных исправлений и повторного OCR нужно выбрать:

1. mutable current observation + append-only `observation_history`;
2. immutable revisions с `supersedes_observation_id`;
3. новая версия `lab_report` и полный новый набор observations.

Предпочтительны immutable revisions или versioned report. Молчаливое
перезаписывание медицинского результата не допускается.

<a id="indicators"></a>

## 14. Справочник показателей — `indicators` (минимальное ядро `Accepted`)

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
CHECK (btrim(code) <> '')
CHECK (btrim(name) <> '')
INDEX (lower(name))
```

- `UNIQUE (code)` гарантирует уникальность внутреннего кода и одновременно
  создаёт индекс для поиска indicator по коду.
- `INDEX (lower(name))` ускоряет регистронезависимый поиск справочного
  показателя по его основному названию. Поиск вариантов названий выполняется
  через `indicator_aliases`.

### 14.4. Граница идентичности — `Open`

Для некоторых анализов одного аналита недостаточно: кровь, моча и другие
specimen/system не всегда должны объединяться на одном графике. Позже indicator
может потребовать specimen/system и method. До этого нельзя автоматически
сливать неоднозначные показатели.

<a id="indicator-aliases"></a>

## 15. Варианты названий показателей — `indicator_aliases` (`Proposed` для MVP normalization)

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
CHECK (btrim(normalized_alias) <> '')
UNIQUE (indicator_id, normalized_alias)
INDEX (normalized_alias)
```

- `UNIQUE (indicator_id, normalized_alias)` не позволяет дважды добавить один
  и тот же нормализованный alias одному indicator и создаёт соответствующий
  уникальный индекс.
- `INDEX (normalized_alias)` находит всех кандидатов indicator по входному
  нормализованному названию; результат может содержать больше одного кандидата.

`normalized_alias` не делается глобально unique: одно имя может оказаться
неоднозначным. Несколько кандидатов требуют контекста или ручной проверки, а не
случайного выбора.

Tenant-specific aliases отложены до реального use case.

<a id="units"></a>

## 16. Единицы измерения — `units`, `indicator_units` (`Deferred`)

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

Полуструктурированное назначение. Создаётся во время encounter либо напрямую из
карточки пациента. На MVP содержит тип, название и свободную инструкцию.

### 17.2. Поля

| Поле              | Тип                    | Null | Назначение                           |
| ----------------- | ---------------------- | ---: | ------------------------------------ |
| `id`              | `uuid`                 |   no | Primary key.                         |
| `organization_id` | `uuid`                 |   no | Tenant owner.                        |
| `patient_id`      | `uuid`                 |   no | Пациент.                             |
| `encounter_id`    | `uuid`                 |  yes | Encounter создания, если есть.       |
| `type`            | `medical_order_type`   |   no | Тип назначения.                      |
| `title`           | `text`                 |   no | Название назначения.                 |
| `instructions`    | `text`                 |  yes | Свободная инструкция.                |
| `status`          | `medical_order_status` |   no | Текущее состояние.                   |
| `start_date`      | `date`                 |  yes | Дата начала.                         |
| `due_date`        | `date`                 |  yes | Плановая дата завершения/исполнения. |
| `created_by`      | `uuid`                 |   no | Автор.                               |
| `created_at`      | `timestamptz`          |   no | Время создания.                      |
| `updated_at`      | `timestamptz`          |   no | Последнее изменение current state.   |
| `deleted_at`      | `timestamptz`          |  yes | Soft delete.                         |

### 17.3. Связи и constraints

```text
FOREIGN KEY (organization_id, patient_id)
  REFERENCES patients(organization_id, id)

FOREIGN KEY (organization_id, patient_id, encounter_id)
  REFERENCES encounters(organization_id, patient_id, id)

FOREIGN KEY (organization_id, created_by)
  REFERENCES memberships(organization_id, user_id)        # Proposed

CHECK (btrim(title) <> '')
CHECK (start_date IS NULL OR due_date IS NULL OR due_date >= start_date)
```

### 17.4. Индексы — `Proposed`

```text
(organization_id, patient_id, created_at DESC, id)
  WHERE deleted_at IS NULL

(organization_id, patient_id, status, due_date, id)
  WHERE deleted_at IS NULL

(organization_id, encounter_id)
  WHERE deleted_at IS NULL AND encounter_id IS NOT NULL
```

- `(organization_id, patient_id, created_at DESC, id)` — все назначения в
  карточке пациента и patient timeline, новые первыми.
- `(organization_id, patient_id, status, due_date, id)` — назначения пациента
  определённого статуса, отсортированные по сроку; основной кейс — активные и
  ближайшие назначения.
- `(organization_id, encounter_id)` — назначения, созданные в рамках
  конкретного приёма; назначения из карточки пациента в индекс не входят.

Все три индекса содержат только неудалённые назначения.

### 17.5. История назначения — `Open`

`medical_order_notes` не сохраняет изменение `status`, `title` и
`instructions`. До разрешения таких изменений нужно выбрать:

1. добавить append-only `medical_order_history`;
2. запретить изменение клинического содержания и создавать новую revision;
3. считать audit достаточным, что не рекомендуется для медицинской истории.

Также для `completed` пока отсутствует `completed_at`.

<a id="medical-order-notes"></a>

## 18. Заметки по назначениям — `medical_order_notes` (core `Accepted`, tenant columns `Proposed`)

### 18.1. Назначение и кейсы

Append-only клинические наблюдения по назначению. Одно перезаписываемое поле
comment не используется.

```text
18.09 "жалуется на тошноту"
20.09 "снизили дозировку"
02.10 "переносимость хорошая"
```

### 18.2. Поля

| Поле               | Тип           | Null | Статус   | Назначение                                 |
| ------------------ | ------------- | ---: | -------- | ------------------------------------------ |
| `id`               | `uuid`        |   no | Accepted | Primary key.                               |
| `organization_id`  | `uuid`        |   no | Proposed | Прямая tenant ownership.                   |
| `patient_id`       | `uuid`        |   no | Proposed | Защита связи с encounter другого пациента. |
| `medical_order_id` | `uuid`        |   no | Accepted | Назначение.                                |
| `encounter_id`     | `uuid`        |  yes | Accepted | Encounter наблюдения.                      |
| `text`             | `text`        |   no | Accepted | Текст наблюдения.                          |
| `created_by`       | `uuid`        |   no | Accepted | Автор.                                     |
| `created_at`       | `timestamptz` |   no | Accepted | Время события.                             |

### 18.3. Рекомендуемые связи и constraints

```text
FOREIGN KEY (organization_id, patient_id, medical_order_id)
  REFERENCES medical_orders(organization_id, patient_id, id)

FOREIGN KEY (organization_id, patient_id, encounter_id)
  REFERENCES encounters(organization_id, patient_id, id)

FOREIGN KEY (organization_id, created_by)
  REFERENCES memberships(organization_id, user_id)

CHECK (btrim(text) <> '')
```

### 18.4. Индексы — `Proposed`

```text
(medical_order_id, created_at, id)

(encounter_id, created_at, id)
  WHERE encounter_id IS NOT NULL
```

- `(medical_order_id, created_at, id)` — хронология заметок одного назначения.
- `(encounter_id, created_at, id)` — заметки по назначениям, созданные во время
  конкретного приёма; заметки без encounter в индекс не входят.

<a id="document-deletion"></a>

## 19. Удаление документа и производные медицинские данные — `Open`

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

## 20. Таймлайн пациента (timeline) — `Accepted` как read model

Отдельная таблица timeline на текущем этапе не создаётся.

Источники событий:

```text
encounters.started_at
documents.document_date / documents.created_at
diagnosis_history.created_at
medical_orders.created_at
medical_order_notes.created_at
lab_reports.collected_at / reported_at / created_at
```

На первом этапе используется `UNION ALL` read query с keyset pagination.
Материализованный read model вводится только после измеренной проблемы
производительности.

Открытый UX-вопрос: документ laboratory и созданный из него `lab_report` могут
дать два события. Правило группировки/дедупликации задаётся presentation/read
model, а не физическим удалением одного события.

<a id="encounter-list"></a>

## 21. Глобальный список приёмов (`encounters`)

Основной источник — `encounters`. Текущий экран показывает все приёмы
конкретного врача по всем пациентам внутри выбранной организации.

Обязательные условия: `organization_id`, `doctor_id`, `deleted_at IS NULL`.

Фильтры:

- период по `started_at`;
- `patient_id`;
- `status`;

История внутри карточки пациента использует `organization_id`, `patient_id` и
`deleted_at IS NULL`. Для неё не требуется фильтр по врачу; видимость приёмов
других врачей определяется access policy.

Стабильная сортировка:

```text
ORDER BY started_at DESC, id DESC
```

Рекомендуется keyset pagination по `(started_at, id)`, а не глубокий `OFFSET`.

<a id="async-processing"></a>

## 22. Поддержка асинхронной обработки документов

### 22.1. Исходящие события — `outbox_events` (обязательно по Accepted ADR, exact schema `Proposed`)

[ADR-0004](adr/0004-transactional-outbox.md) требует transactional outbox в
первом production-like document slice.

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

### 22.2. Задания обработки документов — `document_processing_jobs` (необходимость `Accepted`, schema `Open`)

At-least-once delivery требует устойчивой идемпотентности по `message_id` и
`job_id`. Предварительная модель:

```text
document_processing_jobs
  id uuid PK                    # job_id
  organization_id uuid
  document_id uuid
  kind validation | extraction
  status
  contract_version text
  attempt_number integer
  created_at timestamptz
  started_at timestamptz nullable
  finished_at timestamptz nullable
  error_code text nullable

  UNIQUE (document_id, kind, attempt_number)
```

Точные статусы, retries и связь reprocessing проектируются вместе с RabbitMQ
contract. Медицинские значения и OCR text в error fields не записываются.

<a id="audit-events"></a>

## 23. События аудита — `audit_events` (обязательно до production, exact schema `Proposed`)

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
- исправление медицинского результата;
- генерацию отчёта.

Audit фиксирует факт и технический контекст действия, но не становится копией
медицинской записи. `metadata` имеет строгую allowlist и не содержит ФИО,
диагнозы, OCR text или лабораторные значения без отдельного обоснования.

<a id="reference-ranges"></a>

## 24. Референсные диапазоны — `reference_ranges` (`Deferred`)

На MVP reference range сохраняется snapshot-полями observation:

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

## 25. Что обязательно для MVP

### 25.1. Уже `Accepted`

- `patients`;
- `encounters`;
- `diagnoses` и `diagnosis_history`;
- `documents`;
- `lab_reports`;
- `observations`;
- `indicators`;
- `medical_orders` и `medical_order_notes`;
- soft delete для пользовательских сущностей;
- append-only history/note tables;
- timeline как read model;
- tenant filtering;
- quarantine lifecycle;
- transactional outbox и audit для production-like document slice.

### 25.2. Рекомендуется подтвердить до реализации соответствующих блоков

- составные tenant FK;
- `organization_id` и `patient_id` в append-only medical tables;
- полный document lifecycle enum из ADR;
- `raw_value`, `value_operator`, `reference_text`, `source_flag`;
- `indicator_aliases`;
- историю изменения diagnosis title;
- историю изменения medical order;
- модель исправления observations;
- поведение derived data при удалении документа.

<a id="later"></a>

## 26. Что лучше добавить позже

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

## 27. Реестр открытых решений

| ID     | Решение                                              | Рекомендуемый следующий блок |
| ------ | ---------------------------------------------------- | ---------------------------- |
| DB-001 | Составные tenant FK и tenant columns в history/note. | Tenant integrity             |
| DB-002 | Финальный `document_processing_status`.              | Documents                    |
| DB-006 | Изменяемость diagnosis title.                        | Diagnoses                    |
| DB-007 | Declared и detected file metadata.                   | Documents                    |
| DB-008 | Lab report source, verification и time precision.    | Laboratory                   |
| DB-009 | Observation raw/reference/operator fields и XOR.     | Laboratory                   |
| DB-010 | Observation correction/reprocessing model.           | Laboratory                   |
| DB-011 | Indicator specimen/system boundary.                  | Indicators                   |
| DB-012 | Medical order status/content history и completed_at. | Orders                       |
| DB-013 | Derived data после soft delete документа.            | Documents/Laboratory         |
| DB-014 | Exact outbox/job/audit schemas.                      | Async/Audit                  |

<a id="review-order"></a>
