# ADR-0003: Quarantine lifecycle загружаемых документов

## Context

Документы загружаются browser-ом напрямую в S3. Browser `Content-Type`, расширение и успешный upload не доказывают, что объект имеет допустимый формат и безопасен для parser/OCR. Немедленная постановка такого объекта в processing смешивает недоверенную upload boundary с доверенным pipeline.

## Decision

Использовать lifecycle:

```text
uploading → quarantined → queued → processing
                                  → completed | rejected | failed
```

Nest заранее создаёт tenant-owned `Document` и случайный quarantine key, затем выдаёт short-lived pre-signed URL. После upload Nest проверяет существование, ownership/key, размер и metadata и через outbox создаёт отдельное validation job. Документ остаётся `quarantined`.

Validation handler проверяет фактический размер, magic bytes, MIME/format и безопасное открытие файла, но не запускает OCR/extraction. Только после успешного validation result Nest переводит документ в `queued` и через outbox публикует processing command. Незавершённые и отклонённые объекты удаляются по retention policy. Download всегда требует backend authorization.

Malware scanner не входит в первый slice, но добавляется внутрь quarantine boundary без изменения внешнего flow.

## Alternatives

- Проверка in-place без quarantine state.
- Upload через Nest.
- Malware scanner с первого slice.
- Доверие browser metadata до OCR.

## Consequences

Плюсы:

- непроверенный файл не попадает в доверенный pipeline;
- состояния и причины отказа наблюдаемы;
- scanner можно добавить без изменения публичного flow;
- abandoned uploads можно очищать.

Минусы:

- дополнительные состояния, transitions и cleanup job;
- server-side metadata check и независимая worker validation;
- races upload completion/cleanup/enqueue требуют тестов.

## Status

Accepted — 2026-09-03.
