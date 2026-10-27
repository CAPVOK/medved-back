# Документация backend

Карта документов: что где лежит и что считать источником правды.

## Порядок приоритета

При противоречии действует документ выше:

1. [architecture-baseline-v2.md](../architecture-baseline-v2.md) — межрепозиторный
   baseline, канон по архитектуре.
2. [adr/](adr/) со статусом `Accepted` — причины и альтернативы решений.
3. [database-schema.md](database-schema.md) — логическая схема PostgreSQL.
4. Остальные документы ниже — изложение и инструкции, новых решений не вводят.

Значимое решение не меняется молча: сначала обсуждается компромисс, затем
обновляются ADR, baseline и зависимые документы.

## Статусы решений

Одинаковы в baseline и схеме БД:

| Статус | Значение |
| --- | --- |
| `Accepted` | Принято и обязательно к реализации |
| `Provisional` | Направление выбрано, детали не спроектированы |
| `Deferred` | Решение намеренно не принимается сейчас |
| `Required before production` | Release gate до работы с реальными данными |

## Документы

| Документ | О чём | Когда читать |
| --- | --- | --- |
| [../README.md](../README.md) | Запуск, скрипты, переменные окружения | Первый день в репозитории |
| [authentication.md](authentication.md) | Вход, сессии, права, выдача доступа, deployment | Работа с auth или подготовка стенда |
| [database-schema.md](database-schema.md) | Таблицы, связи, ограничения, индексы | Изменение схемы или запросов |
| [../architecture-baseline-v2.md](../architecture-baseline-v2.md) | Стек, границы модулей, статусы решений | Архитектурные изменения, scaffolding |
| [adr/](adr/) | Почему решение принято и что рассматривалось | Перед изменением принятого решения |
| [agents/](agents/) | Соглашения для агентских задач | Трекер задач, triage-метки, домен |
| [../AGENTS.md](../AGENTS.md) | Правила работы с кодом | Перед первым коммитом |

## ADR

| ADR | Решение |
| --- | --- |
| [0001](adr/0001-polyrepo.md) | Polyrepo вместо монорепозитория |
| [0002](adr/0002-error-monitoring-deferred.md) | Error monitoring отложен |
| [0003](adr/0003-document-upload-quarantine.md) | Карантин загружаемых документов |
| [0004](adr/0004-transactional-outbox.md) | Transactional outbox |
| [0005](adr/0005-nest-native-module-architecture.md) | Nest-native модульная архитектура |
| [0006](adr/0006-error-contract.md) | Единый контракт ошибок |
| [0007](adr/0007-http-validation-and-openapi.md) | HTTP-валидация и генерация OpenAPI |
| [0008](adr/0008-documents-independent-from-processing.md) | Документы независимы от обработки |
| [0009](adr/0009-core-mvp-without-document-processing.md) | Ядро MVP без обработки документов |
| [0010](adr/0010-local-authentication-for-closed-pilot.md) | Локальный вход закрытого пилота |

Фронтенд ведёт свои ADR в `medved-front/docs/adr/`; канон по общим решениям
остаётся здесь.
