# ADR-0002: Отложенный выбор error-monitoring платформы

## Context

Продукт обрабатывает медицинские и персональные данные, а production data должны размещаться в РФ. Error-monitoring SDK может захватывать URL, IP, request data, breadcrumbs, stack context и другие сведения даже при намерении отправлять только технические ошибки.

Sentry SaaS хранит данные в США или Германии, поэтому его нельзя считать безусловной частью локализованного production stack. Self-hosted Sentry добавляет несоразмерную начальной команде операционную нагрузку.

## Decision

Не выбирать error-monitoring platform на старте.

Обязательный минимум:

- structured JSON logs в инфраструктуре РФ;
- correlation IDs;
- allowlist полей и redaction до записи;
- запрет medical data, OCR text, credentials, cookies и tokens в telemetry.

До production отдельным решением выбирается in-RF/self-hosted tracker либо фиксируется продолжение без него. Внешний SaaS требует privacy/legal review и проверки фактического data flow.

## Alternatives

- Sentry SaaS со строгим scrubbing.
- Self-hosted Sentry в РФ.
- Другой in-RF/self-hosted error tracker.
- Только централизованные logs и alerts.

## Consequences

Плюсы:

- нет неподтверждённой трансграничной передачи telemetry;
- нет преждевременного тяжёлого observability stack;
- logging policy становится первичным security control.

Минусы:

- нет ранних grouping, release tracking и специализированного UI;
- нужно обеспечить поиск, retention и alerts для logs;
- решение всё равно закрывается до production.

Источник: [International Data Transfers with Sentry](https://sentry.io/astro-assets/resources/legal/International-Data-Transfers-With-Sentry-2024-01-19.pdf).

## Status

Deferred — 2026-09-03. Повторное решение обязательно до production.
