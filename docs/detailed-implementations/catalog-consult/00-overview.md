# 00 — Overview (Tasks 1–21)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This is the detailed implementation plan for feature #49, Catalog consult. It expands [the superpowers plan](../../superpowers/plans/catalog-consult/plan.md), which implements [the vision](../../features/catalog-consult/01-vision.md), [the behaviours](../../features/catalog-consult/02-behaviours.md), [the architecture](../../features/catalog-consult/03-architecture.md) and ADRs [0001](../../adr/0001-catalog-consult-as-lifecycle-kit-scripts.md) to [0004](../../adr/0004-github-release-source-via-releases-api.md). Read them before starting. They hold the decisions; this plan holds the exact code, text and tests.

Every task here was executed in order on a copy of `main` before this plan was published, and the whole suite passed after each one. Each task's code is the code that passed. Copy it exactly; where a step says "replace", replace the whole function, including its comment.

## Increments

| Increment | Behaviours | Quality attributes to respect | Tasks | File |
| --- | --- | --- | --- | --- |
| 01 — Local consult skeleton | B1, B2, B3, B6, B10, B12, B32 | Q1, Q5, Q6 | 1–4 | [01-local-consult-skeleton.md](01-local-consult-skeleton.md) |
| 02 — Contract and check | B29, B30, B31, B33, B40, B41, B42, B43, B44, B45 | Q2, Q3, Q6, Q7 | 5–9 | [02-contract-and-check.md](02-contract-and-check.md) |
| 03 — Remote sources | B4, B5, B28, B47 | Q2, Q4, Q6 | 10–13 | [03-remote-sources.md](03-remote-sources.md) |
| 04 — Guidance in the architect step | B11, B14 to B27, B34 to B39, B46 | Q3, Q5 | 14–18 | [04-guidance-in-the-architect-step.md](04-guidance-in-the-architect-step.md) |
| 05 — Context reporting and refinements | B7, B8, B9, B13, B48 | Q5 | 19–21 | [05-context-reporting-and-refinements.md](05-context-reporting-and-refinements.md) |

Increment 01 is the walking skeleton. This repository has no authentication or infrastructure to stand up, and its existing `tests.yml` is the pipeline, so the skeleton is the thinnest end-to-end consult of a local snapshot. Increments 02 to 04 deliver the P1 behaviours by dependency and risk. B31, B33 and B45 are P2 but sit in increment 02, because they are rules of the same check, and splitting it would publish a half-specified contract. Increment 05 delivers the remaining P2 behaviours.

Execute one increment per session. When an increment's last task is committed and CI is green, post a handoff naming the next increment, and stop.

## What changes, and where

| Path | Change |
| --- | --- |
| `installer/assets/lifecycle/scripts/feature-catalog.mjs` | new: config, schema, check, matching, consult result (C2) |
| `installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs` | new: path, https and GitHub release reads, token, saved copy (C3) |
| `installer/assets/lifecycle/scripts/feature.mjs` | the `catalog` subcommand (`consult`, `get`, `check`); `main` takes `io` and may return a promise (C4) |
| `installer/scripts/catalog-check.mjs`, `package.json` | the `pencils-down-catalog-check` bin (C5) |
| `installer/assets/lifecycle/skills/feature-architect/SKILL.md` | a sentence in Work steps 1 and 4; the `## Catalog consult` section (C6) |
| `installer/assets/catalog-contract/1.0.0/`, `installer/assets/catalog-contract/published.json` | contract 1.0.0, frozen by hash (C1) |
| `AGENTS.md` | the contract tagging rule (C8) |
| `installer/tests/catalog-*.test.mjs`, `installer/tests/helpers/catalog-fixtures.mjs` | new tests and fixtures (C7) |

`init-files.mjs` already copies every file in `installer/assets/lifecycle/scripts/`, so the new kit scripts need no installer change.

## Conventions for every task

- Run every test with `node --test installer/tests/*.test.mjs` on Node 20 or later. No npm install is needed; the repository has no dependencies.
- Kit scripts use Node built-ins only: `fetch`, the Response class, `AbortSignal.timeout`, `child_process.execFile`, `crypto`, `fs`, `os`, `path`.
- Tests never touch the network: they pass a fake `io` from `installer/tests/helpers/catalog-fixtures.mjs`, whose `fetch` fails the test unless a handler is given.
- Fixtures use `example.test` hosts and the repo `example-org/example-catalog`; nothing shipped names a real provider.
- Kit skill text uses no backticked PascalCase term. Markdown in this repository runs through `node scripts/check-ontology-terms.mjs` before each commit that touches it.
- Each task ends with its own commit and push. Never batch two tasks into one commit.

## After the build

These are not tasks. Once the build pull request merges:

1. Tag its merge commit on `main` `catalog-contract-v1.0.0`, move `catalog-contract-v1` to the same commit, and push both tags, as `AGENTS.md` now says.
2. Open the separate pull request that moves the init-repo pin in `plugins/pencils-down/skills/init-repo/SKILL.md`, tags that commit `installer-v<version>`, and bumps the version, as `AGENTS.md` already requires for any change under `installer/`. Until then, target repos do not have the consult.
