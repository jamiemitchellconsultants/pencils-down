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

`feature-catalog.mjs` exports the current snapshot schema as a JavaScript object. It is written in a small subset of JSON Schema draft 2020-12 (type, properties, required, items, enum, const, pattern, minLength, uniqueItems, with additionalProperties left open) and names that draft in `$schema`. A short interpreter in the same file evaluates that subset, then the cross-entry rules run.

The subset has no `format`. JSON Schema validators treat `format` differently: most only annotate it unless told to assert it, Ajv in strict mode refuses an unknown format, and `uri` allows http. A provider validating with the schema alone could then pass a snapshot that the check and the consult reject, and B30 would leave every repo on the latest release with no guidance while the provider's CI was green. Rules that might use `format` are written as patterns instead, so every validator enforces exactly what the check enforces:

- a link is `pattern: "^https://[^/\\s]+(/\\S*)?$"`, an absolute https URL with a host;
- a sunset date is `pattern: "^\\d{4}-\\d{2}-\\d{2}$"`;
- the contract version is a pattern on its major number, so an unsupported major is a schema error (B42).

A date that matches the pattern but is not on the calendar, such as 2026-02-30, is accepted, and the consult compares sunset dates as text, which orders YYYY-MM-DD correctly. The check adds no rule the schema lacks other than the cross-entry rules, so B44 holds as written.

The published file `installer/assets/catalog-contract/<version>/catalog-snapshot.schema.json` is a copy of that object:

- a test fails if the newest version's file differs from the exported object;
- a test fails if any earlier version's file changes, by comparing it with a hash recorded when it was published;
- a test fails if the exported schema uses a keyword outside the subset.

## Consequences

- One source of truth for the rules, with no dependency in the target repo or the provider's CI.
- Any validator that supports draft 2020-12 gives the same verdict as the check on everything the schema expresses, because both read the same rules and none of them depends on how a validator treats `format`.
- Schema features outside the subset (such as `$ref`, `oneOf` or `format`) need the interpreter extended first; the subset test makes that explicit, and adding `format` would reopen the gap this ADR closes.
- Impossible calendar dates pass. A provider that writes one gets a sunset that compares oddly, never a rejected snapshot.
- Warnings for missing SHOULD fields (B41) live in the check, not the schema, so a plain validator reports no warnings.

## Alternatives considered

- **Hand-written checks plus a separately written schema file.** Rejected: two descriptions of the same rules drift apart.
- **Generate the code from the schema file.** Rejected: a build step for every change, for no gain over checking that the file equals the object.
- **Bundle a validator library.** Rejected by 0001.
- **Keep `format` and declare format assertion in the schema.** Rejected: validator support for asserting `format` varies, and `uri` still cannot say https only, so providers' verdicts could still differ from the check.
- **Keep `format` and tell providers to run the npx check as well.** Rejected: a provider that validates with the schema alone, as architecture-catalog's #54 plans to, would still pass snapshots the consult rejects.
- **Reject impossible calendar dates in the check.** Rejected: it would be a rule the schema cannot express, recreating a small version of the same gap for little gain.
