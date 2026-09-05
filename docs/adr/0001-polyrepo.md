# ADR-0001: Сохранение polyrepo

## Context

Проект состоит из SvelteKit frontend, NestJS backend, будущего Python worker и общей инфраструктуры. Команда первого года — 1–2 разработчика. Monorepo упростил бы атомарные изменения, но важны явная изоляция компонентов, независимая история и возможность разделить ownership.

## Decision

Сохранить репозитории `medved-front`, `medved-back`, будущие `medved-docproc` и `medved-infra`.

Каждый runtime repository имеет собственный CI/CD, Docker image и release lifecycle. Межрепозиторные contracts всегда versioned. Shared-contracts repository на старте не создаётся.

Публикация OpenAPI artifact и release flow определяются отдельно до первой межрепозиторной генерации frontend client.

## Alternatives

- Единый monorepo.
- Monorepo только для TypeScript frontend/backend.
- Shared-contracts repository с первого дня.

## Consequences

Плюсы:

- независимые история, ownership, pipelines и permissions;
- Python и infra не навязывают tooling TypeScript-проектам.

Минусы:

- связанные изменения нельзя сделать одним атомарным commit;
- нужны schema artifacts, compatibility checks и release discipline;
- локальная инфраструктура должна иметь одного владельца;
- больше CI и repository maintenance для маленькой команды.

Независимый deployment не является самостоятельным обоснованием: он возможен и в monorepo.

## Status

Accepted — 2026-09-03.
