# Backend agent guidelines

## Sources of truth

- Read the [architecture baseline](architecture-baseline-v2.md) before architecture or scaffolding work.
- Read the relevant [architecture decision records](docs/adr/) before changing an accepted decision.
- Treat baseline statuses literally: `Accepted`, `Provisional`, `Deferred`, and `Required before production`.
- Accepted decisions may be challenged, but must not be changed silently. Explain the trade-off and update the baseline plus an ADR when the user accepts a significant change.
- Record accepted significant architecture decisions immediately. Small implementation details do not require an ADR.

## Backend structure

- Organize the application feature-first with Nest modules.
- Keep controllers limited to HTTP concerns, validation, mapping, and delegation.
- Put business operations and orchestration in injectable services/providers.
- Add models, policies, dedicated use-case classes, or other abstractions only when real behavior requires them.
- Add a repository only when a module gets persistence. Controllers and business services must not access Drizzle directly.
- Register infrastructure dependencies as Nest providers. Choose the concrete repository DI token with the first real repository rather than creating placeholder contracts.
- Export only the providers or facades that form a module's public API. Do not import another module's internal files.
- Prefer explicit module imports/exports. Do not make modules global or use `forwardRef()` merely to hide a boundary or dependency-cycle problem.
- Do not create empty architectural layers, generic repositories, or abstractions for hypothetical future requirements.

## Safety and verification

- Preserve tenant isolation and deny-by-default authorization for tenant-owned data.
- Never put medical data, OCR text, credentials, cookies, or tokens in logs, errors, URLs, fixtures, or tests.
- Use synthetic data outside production.
- Run the relevant existing lint, typecheck, and test scripts after code changes. Do not invent or add tooling solely to satisfy this instruction.

## Agent skills

### Issue tracker

Issues live as markdown files under `.scratch/<feature-slug>/` in this repo. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles, using the default label strings. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
