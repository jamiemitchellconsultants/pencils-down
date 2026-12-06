---
status: accepted
date: 2026-12-06
feature: 49
---

# 0002 — The snapshot schema is defined once in code and published as a frozen file per version

Feature: docs/features/catalog-consult/

## Context

Providers must be able to validate a `CatalogSnapshot` with any JSON Schema validator (B44), and also run a check that adds the rules a schema cannot express: duplicate ids and alternatives that name missing entries (B42). The consult in a target repo must apply the same check before it trusts a snapshot (B30). The published schema for a version must never change (B40), and a snapshot that passes 1.x must pass every later 1.y (Q7). 0001 rules out a validator dependency.

## Decision

`feature-catalog.mjs` exports the current snapshot schema as a JavaScript object, written in a small subset of JSON Schema (type, properties, required, items, enum, const, pattern, format "uri" and "date", minLength, uniqueItems, additionalProperties left open). A short interpreter in the same file evaluates that subset, then the cross-entry rules run. The published file `installer/assets/catalog-contract/<version>/catalog-snapshot.schema.json` is a copy of that object:

- a test fails if the newest version's file differs from the exported object;
- a test fails if any earlier version's file changes, by comparing it with a hash recorded when it was published;
- a test fails if the exported schema uses a keyword outside the subset.

## Consequences

- One source of truth for the rules, with no dependency in the target repo or the provider's CI.
- Any validator gives the same verdict as the check on everything the schema expresses, because both read the same rules.
- Schema features outside the subset (such as `$ref` or `oneOf`) need the interpreter extended first; the subset test makes that explicit.
- Warnings for missing SHOULD fields (B41) live in the check, not the schema, so a plain validator reports no warnings.

## Alternatives considered

- **Hand-written checks plus a separately written schema file.** Rejected: two descriptions of the same rules drift apart.
- **Generate the code from the schema file.** Rejected: a build step for every change, for no gain over checking that the file equals the object.
- **Bundle a validator library.** Rejected by 0001.
