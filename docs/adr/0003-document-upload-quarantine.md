# ADR-0003: Хранение и передача документов через Nest API

## Context

Для MVP нужна простая связка browser, Nest API и private S3 с единым контролем tenant-доступа. Прямая загрузка по pre-signed URL была заменена на передачу через Nest. Затем принято отделить хранение файла от OCR/extraction и отложить отдельную проверку содержимого.

## Decision

Пользовательские загрузка, просмотр и скачивание выполняются через Nest API. Nest проверяет membership, permission и resource policy и передаёт файл потоком между browser и private S3. Файл целиком не буферизуется в памяти. Browser не получает S3 credentials или прямые S3 URL.

Перед загрузкой Nest проверяет принадлежность пациента и необязательного encounter организации пользователя, назначает случайные document ID и S3 key. Nest ограничивает фактический размер и сохраняет файл в S3. Строка `documents` создаётся только после успешной загрузки, с фактическим `size_bytes`. После DB commit документ доступен независимо от OCR/extraction.

У `documents` нет upload, validation или processing статусов. Ошибка загрузки возвращается в HTTP response; незавершённая запись документа не создаётся. `mime_type` — заявленный клиентом MIME или NULL; он не доказывает формат и безопасность содержимого. Отдельные declared/detected поля не используются.

Отдельный validation job, quarantine lifecycle и malware scanner отложены. Содержимое остаётся недоверенным. Выдача по умолчанию — attachment с безопасным Content-Type; активный непроверенный контент не отдаётся на origin приложения. Встроенный viewer требует отдельного ограничения форматов и изоляции.

Удаление выставляет `deleted_at` и запрещает новые запросы файла. Объект удаляется фоновым заданием с retries по retention policy. PostgreSQL и S3 не имеют общей транзакции: прерванные загрузки, orphan objects и сбои DB commit требуют cleanup/reconciliation. Сроки хранения и судьба производных медицинских данных определяются отдельно.

Независимость OCR/extraction закреплена в [ADR-0008](0008-documents-independent-from-processing.md).

## Alternatives

- Прямые пользовательские upload/download через pre-signed S3 URL.
- Persisted upload/validation/processing lifecycle в `documents`.
- Отдельная проверка содержимого и quarantine как prerequisite доступности файла.

## Consequences

Плюсы:

- единые backend endpoints и authorization для файлов;
- документ доступен без OCR/extraction;
- меньше полей, состояний и пользовательских шагов.

Минусы:

- весь файловый трафик проходит через Nest;
- лимиты, timeout, потоковая передача и cleanup требуют реализации;
- без проверки содержимого безопасность и достоверность формата не гарантируются;
- произвольный inline preview ограничен из-за недоверенного содержимого.

## Status

Accepted — пересмотрено 2026-10-04 по согласованию с пользователем.
Заменяет первоначальный quarantine lifecycle от 2026-09-03 и промежуточный
вариант с validation перед доступом к файлу. Tenant authorization и лимит
размера сохраняются.
