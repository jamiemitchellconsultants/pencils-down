# Catalog consult, feature 2: other catalog sources

**Status: created, not started.** This is the second of two features the maintainer split the catalog consult into. Feature 1 (`2026-12-06-catalog-consult-design.md`) delivers the catalog contract, the `snapshot` binding and the consult step in feature-architect: the minimum needed to work with the first provider. This feature widens that to other sources and other skills. Design it only after feature 1 has merged and been used with a real catalog, so that what it adds is driven by that use.

## Intent

Let a repo consult a catalog that does not publish a contract snapshot, or that speaks its own vocabulary, and let the rest of the lifecycle use the guidance the architect consulted.

## Candidate scope

To be confirmed when this feature starts:

- **More bindings.** `command` (a provider's CLI that takes an operation and prints contract JSON), `http` (`GET /describe`, `/applicable`, `/entries/{id}`, `/search`), and `mcp` (the same operations as MCP tools, never the only route, since the kit is agent-neutral).
- **A repo-side strength map** (`strengthMap` in `.pencils-down/catalog.json`) for providers that ship no adapter, such as a technology radar or a TIME model.
- **More operations.** `search` (SHOULD, keyword ranking is enough for a snapshot) and `whoToAsk` (MAY), in a contract minor release.
- **Other skills.** feature-analyze advisory findings (configured but not consulted; a departure from a cited entry with no ADR; a cited entry whose strength changed since the cited revision); feature-dev carrying the `agentConsiderations` of followed entries into the detailed plan; feature-po citing entries in research.
- **Setup.** An init-repo option to seed `.pencils-down/catalog.json`.

## Constraints carried from feature 1

- Absent config means today's behaviour; no provider names, URLs or vocabulary in shipped text.
- New config keys and contract fields are additive (a contract minor), so feature 1 configs and providers keep working.
