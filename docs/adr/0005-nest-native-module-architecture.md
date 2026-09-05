# ADR-0005: Nest-native архитектура feature modules

## Context

Первоначальный baseline предписывал каждому значимому модулю слои `presentation/application/domain/infrastructure`. Этот вариант не был отдельно проверен и создаёт для команды из 1–2 разработчиков пустые каталоги, mapping и interfaces до появления соответствующей сложности.

Nest не предписывает Clean Architecture. Его базовая модель строится вокруг feature modules, controllers, providers и dependency injection. Модули инкапсулируют связанные capabilities и явно экспортируют публичные providers; controllers принимают HTTP-запросы и делегируют сложную работу providers.

Источники:

- [NestJS Modules](https://docs.nestjs.com/modules)
- [NestJS Controllers](https://docs.nestjs.com/controllers)
- [NestJS Providers](https://docs.nestjs.com/components)
- [NestJS Custom providers](https://docs.nestjs.com/fundamentals/custom-providers)

## Decision

Использовать Nest-native feature-first modular monolith.

Каждая business capability оформляется Nest module. Controller содержит HTTP concerns, validation и mapping. Injectable service/provider выполняет business operations и orchestration. Models, policies и отдельные use-case providers создаются только при появлении логики, которой становится тесно в service.

Persistence добавляется внутрь feature module по мере необходимости. Repository остаётся обязательной границей над Drizzle: controllers и business services не используют Drizzle напрямую. Способ repository DI выбирается вместе с первым реальным repository.

Модуль экспортирует только публичные providers/facades. Импорт его внутренних файлов извне запрещён. Явные imports/exports предпочтительнее global modules; `forwardRef()` не используется как обычное средство устранения циклов.

## Alternatives

- Строгая Clean Architecture: framework-free application/domain и четыре слоя в каждом модуле.
- Облегчённая Clean Architecture: feature-first, но обязательные domain/application boundaries для бизнес-модулей.
- Плоская Nest-структура без repository boundary и контроля межмодульных импортов.

## Consequences

Положительные:

- меньше boilerplate и преждевременных абстракций;
- структура следует основным механизмам Nest;
- простой модуль остаётся простым;
- business abstractions можно извлекать постепенно;
- module encapsulation сохраняет возможность будущего разделения.

Отрицательные:

- framework decorators допустимы в business services;
- архитектурные границы поддерживаются правилами modules и code review, а не отдельными compile-time слоями;
- разросшийся service нужно вовремя делить на providers, models или policies;
- строгая Clean Architecture позже потребует рефакторинга, если появится реальная потребность в полной framework independence.

## Status

Accepted — 2026-09-05.
