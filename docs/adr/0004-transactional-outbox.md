# ADR-0004: Transactional outbox в первом document-processing slice

## Context

Создание задания обработки в PostgreSQL и публикация команды в RabbitMQ — dual write. Если DB commit успешен, а publish нет, задание не будет запущено. Retry HTTP-запроса не гарантирует исправление и может создать дубликаты.

Надёжность требуется из-за границы систем, а не из-за высокой нагрузки.

## Decision

Включить transactional outbox в первый production-like document-processing slice.

Business state и `outbox_event` создаются в одной PostgreSQL transaction. Отдельный publisher отправляет событие с RabbitMQ publisher confirms и только затем отмечает его доставленным. Неотправленные события повторяются с backoff.

Для запуска OCR это создание задания и processing outbox event. Загрузка документа независима от обработки и не обязана создавать задание — [ADR-0008](0008-documents-independent-from-processing.md).

Реализация pipeline и его outbox отложена за пределы первого MVP согласно
[ADR-0009](0009-core-mvp-without-document-processing.md). Требования этого ADR
применяются при внедрении processing, не к обычной работе с файлами.

Delivery остаётся at-least-once. Consumers идемпотентны по `messageId`/`jobId` и защищают side effects unique constraints или эквивалентом.

В направлении Python → Node worker подтверждает входное сообщение только после надёжного сохранения результата и publisher confirm result/error. Полная failure protocol определяется с RabbitMQ contract.

## Alternatives

- Direct publish после DB commit и ручной requeue.
- Publish до DB commit.
- Distributed transaction/2PC.
- Периодический reconciliation без outbox.

## Consequences

Плюсы:

- DB commit не приводит к тихой потере задания при отказе RabbitMQ;
- backlog наблюдаем и безопасно допубликуется;
- pipeline получает определённую at-least-once semantics.

Минусы:

- нужны таблица, publisher, cleanup/retention и backlog metrics;
- duplicate delivery требует idempotency;
- глобальный порядок сообщений не гарантируется без отдельного правила.

## Status

Accepted — 2026-09-03. Обязательно в первом production-like document-processing slice. Граница загрузки и обработки уточнена 2026-10-04.
