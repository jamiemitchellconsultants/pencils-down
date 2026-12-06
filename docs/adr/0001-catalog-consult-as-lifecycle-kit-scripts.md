---
status: accepted
date: 2026-12-06
feature: 49
---

# 0001 — The catalog consult runs as dependency-free LifecycleKit scripts

Feature: docs/features/catalog-consult/

## Context

feature-architect must consult a catalog under every coding agent the `LifecycleKit` supports (Claude Code, Codex, OpenCode, Kiro), with no MCP server (Q6) and no footprint when no `CatalogConfig` exists (B1, Q1). One architect run must use one catalog revision (B46), even though the architect reads the applicable list first and full entries later. The kit already ships `scripts/feature.mjs`, which every persona skill calls, with its GitHub access kept in `feature-gh.mjs` behind an injected client so tests run without a network. The repository has no runtime or development dependencies, and its tests run with `node --test` and no install step.

## Decision

The consult is three new subcommands of `scripts/feature.mjs`, backed by two new kit scripts, with no npm dependencies:

- `feature-catalog.mjs` holds every rule that needs no I/O: reading and validating the config, the snapshot schema and its check, applicability matching, status and sunset, ordering and summaries.
- `feature-catalog-fetch.mjs` holds every read: a path, an https URL or a `GitHub` release, the token, redirects, the time-out and the size cap. Like `feature-gh.mjs`, it takes its `fetch` and command runner as arguments, so tests inject fakes.
- `catalog consult` reads the snapshot once, saves it to a file in the system temp folder named by its revision, and prints the header, the applicable summaries and that file's path as JSON. `catalog get --id <id> --snapshot <file>` reads one full entry from that saved file, so later reads in the run cannot see a newer revision. `catalog check <file>` runs the contract check.

The skill, not the script, checks whether `.pencils-down/catalog.json` exists, so with no config the architect runs no catalog command at all.

## Consequences

- The consult reaches target repos the way every kit script does: `init-files.mjs` already copies `scripts/feature*.mjs`, so no installer change is needed, but users get it only when the init-repo pin moves.
- Every agent runs the same code, and the tests cover it with fake fetches and no network.
- The scripts must stay within Node 20's built-ins: global `fetch`, `AbortSignal.timeout`, `child_process.execFile`, `os.tmpdir`.
- A saved snapshot in the temp folder may outlive the run; it holds only catalog content, never a token.

## Alternatives considered

- **An MCP server for the consult.** Rejected: not every supported agent has MCP, and the behaviours forbid making it a requirement.
- **A separate npm package fetched with npx at consult time.** Rejected: it adds a network call and a second pin to every consult, and target repos already carry the kit scripts.
- **Separate describe, applicable and get calls that each read the source.** Rejected: with "always latest", two reads in one run could see two revisions (B46).
- **Using a JSON Schema library such as Ajv.** Rejected: it would be the repository's first dependency and would have to be installed into every target repo; see 0002.
