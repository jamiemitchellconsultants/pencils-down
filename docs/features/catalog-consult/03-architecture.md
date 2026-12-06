---
feature: 49
slug: catalog-consult
phase: architect
sources: [01-vision.md, 02-behaviours.md]
---

# Catalog consult architecture

The consult is a few new `LifecycleKit` scripts and a new step in the feature-architect skill. The `CatalogContract` is published as versioned files in this repository, together with a check that providers run with npx. Nothing runs as a service and nothing is hosted: the consult runs wherever the architect runs, and the check runs in the provider's CI.

There is no `docs/architecture-baseline.md` in this repository, no earlier feature architecture and no earlier ADR, so the deployment was settled from first principles and from the files already here: the kit scripts that `init-files.mjs` copies, the npx-at-a-tag installer, and the dependency-free `node --test` workflow.

## Components

| # | Component | Responsibility | Behaviours and qualities served |
| --- | --- | --- | --- |
| C1 | Contract files, `installer/assets/catalog-contract/1.0.0/` | `contract.md` (strength scale, snapshot content, entry fields, operations, versioning, how to run the check), `catalog-snapshot.schema.json`, and `example-snapshot.json` covering every strength and status. A published folder is never edited. | B40, B44, B45, Q7 |
| C2 | Catalog core, `scripts/feature-catalog.mjs` (kit) | No I/O. Parses and validates the `CatalogConfig`; reads the contract major first, so an unsupported one is reported as B29 rather than as a failed check; exports the snapshot schema, a draft 2020-12 subset with no `format`, and interprets it (0002); runs the cross-entry rules and the SHOULD warnings; matches applicability against the `RepoContext`, where any of a dimension's values may match, and marks fit unconfirmed or fit partial; applies status and sunset, comparing dates as text; orders entries; builds the summaries and the header; reports unset and unknown context, value by value; enforces the 1,000-entry limit. | B6, B7, B8, B9, B10, B11, B12, B13, B29, B30, B31, B32, B33, B41, B42, B48, Q3, Q5, Q7 |
| C3 | Catalog reader, `scripts/feature-catalog-fetch.mjs` (kit) | Every read: a relative path, an https URL, or a `GitHub` release (0004). Gets the token from an environment variable or a command run without a shell. Follows redirects itself and sends the token only to the configured host. Applies the 30-second limit and the 5 MB cap, and names each failure. Takes `fetch` and the command runner as arguments. | B3, B4, B5, B28, B33, B47, Q2, Q4 |
| C4 | Catalog commands in `scripts/feature.mjs` (kit) | `catalog consult` reads the snapshot once, saves it to the temp folder and prints JSON. `catalog get --id --snapshot` reads one full entry from the saved file, and reports an id the revision does not hold. `catalog check <file>` runs the check. Exits 0 for every consult outcome, because the consult is not a gate. | B3, B4, B28 to B33, B34, B39, B46 |
| C5 | Provider check, `installer/scripts/catalog-check.mjs` | The `pencils-down-catalog-check` bin in `package.json`. Runs C2's check on a file: exit 0 with warnings, 2 with errors listed by entry id and field, 1 when the file cannot be read. Never touches the network. | B41, B42, B43, Q6 |
| C6 | Consult step in `skills/feature-architect/SKILL.md` (kit) | A conditional step between reading the inputs and settling the deployment: the stance rules, the precedence, when an ADR is needed and what it opens with, weighing partial and unconfirmed fits, failure handling and retry, catalog text as data, re-runs against a later revision (including passed sunsets), and writing the `CatalogGuidanceRecord` with its sunset column. No other skill is touched: not the other persona skills, and not feature-analyze. | B1, B2, B11, B14 to B27, B34 to B39, B46, B47, B48 |
| C7 | Tests, `installer/tests/catalog-*.test.mjs` | Fixture snapshots (including a generated 1,000-entry one), a fake `fetch` and a fake command runner. Covers C2 to C6, the schema-file rules of 0002 (including that no `format` keyword is used), a test that no skill other than feature-architect mentions the catalog (B2), and a no-network guard for Q1. Runs on Linux with Node 20 only. | Q1, Q2, Q3, Q4, Q5, Q6 |
| C8 | Release step | Tags `catalog-contract-v1.0.0` and moves `catalog-contract-v1` (0003), adds the rule to AGENTS.md, and moves the init-repo pin so target repos receive C2 to C4 and C6. | B40, B41 |

### The config file

`.pencils-down/catalog.json`, written by hand and committed:

```json
{
  "source": { "githubRelease": { "repo": "example-org/example-catalog", "asset": "catalog-snapshot.json", "release": "latest" } },
  "token": { "command": ["gh", "auth", "token"] },
  "context": { "workload-type": "online" }
}
```

- `source` is exactly one of `{ "path": "<relative path>" }`, `{ "url": "https://…" }` or `{ "githubRelease": { "repo", "asset", "release"?, "api"? } }`. `release` is `"latest"` (the default) or a tag. `api` defaults to `https://api.github.com`.
- `token` is optional, and is either `{ "env": "<variable name>" }` or `{ "command": ["<program>", "<arg>", …] }`. The command is an array and runs without a shell, so there is no quoting to get wrong and no shell expansion. It must print the token within 10 seconds.
- `context` maps each dimension to one value or a list of values. An entry matches when any of the listed values is one of its values for that dimension (B10), and one that matches only some of them is marked fit partial (B48).
- Any other key is ignored and named once (B7).

### What `catalog consult` prints

One JSON object on standard output:

- `status`: `consulted`, `not-consulted` (with `reason`) or `nothing-applicable`.
- `catalog`: name, contract version, revision, contact, the source as configured, and the release tag for a `GitHub` release.
- `entries`: the applicable active entries as summaries (id, title, summary, strength, concerns, status, sunset, link, and the marks `fit-unconfirmed` with its dimensions and `fit-partial` with the dimension and matched values), strongest first, then by id.
- `proposed`: entries that are only proposed, shown as information.
- `unsetDimensions`, `unknownContext` and `ignoredConfigKeys`.
- `snapshotFile`: where the saved copy is, for `catalog get`.

The token is never part of the output.

## Structure

```mermaid
flowchart LR
  subgraph target["Target repository"]
    cfg[".pencils-down/catalog.json"]
    skill["feature-architect skill (C6)"]
    cli["feature.mjs catalog (C4)"]
    core["feature-catalog.mjs (C2)"]
    fetchm["feature-catalog-fetch.mjs (C3)"]
    tmp[("saved snapshot<br/>in temp folder")]
    arch["03-architecture.md<br/>+ docs/adr/"]
  end
  src[("Snapshot source:<br/>path, https URL<br/>or GitHub release")]
  subgraph pd["This repository, at a contract tag"]
    files["Contract files (C1)"]
    check["pencils-down-catalog-check (C5)"]
  end
  subgraph prov["Provider CI"]
    snap["Provider's snapshot"]
  end
  skill -- "config exists?" --> cfg
  skill -- "consult / get" --> cli
  cli --> core
  cli --> fetchm
  fetchm -- "token only to configured host" --> src
  cli -- "one read per run" --> tmp
  skill -- "record + departure ADRs" --> arch
  check --> core
  prov -- "npx at catalog-contract-v1" --> check
  files -. "schema equals core's object" .- core
```

The skill decides whether there is a catalog by checking whether the config file exists, so with no config nothing in the diagram runs (B1). After that, the agent reads catalog content only through `catalog consult` and `catalog get`, and treats it as data (B27). The provider runs the same check code (C2) as the consult, through the bin (C5).

## Deployment and runtime

### Infrastructure needs

| Need | What the behaviours imply | Answer |
| --- | --- | --- |
| Who signs in | Nobody signs in to Pencils Down. A private catalog needs a token. | The token comes from an environment variable or a command named in the config, and is never stored (B5). Architect's call. |
| Stored files | The config is committed. The snapshot is read on each run. | A copy of the snapshot is saved in the system temp folder for the one run (0001). Nothing is cached between runs, so "always latest" holds. Architect's call. |
| Outgoing messages | None. | None. |
| Scheduled or background work | None. | None. |
| External systems | The catalog source; `GitHub` for releases and for the npx package. | A path, an https URL or the `GitHub` releases API (0004). The feature owner chose the release source. |
| Phones, offline use | Offline use leaves the catalog unreachable. | Recorded as not consulted (B28). No offline copy. Architect's call. |
| Who must reach it, and from where | Providers must reach the contract and the check, publicly. | GitHub URLs at the contract tags; this repository is public (0003). |
| Scaling | Up to 1,000 entries and 5 MB (Q3); local work under 2 seconds (Q2). | Read whole into memory; no index, no search. |
| Availability | A catalog outage must not stop a phase. | Every failure is recorded and the phase carries on (B28). |
| Retention and recovery | The record pins a revision. | The revision and the entry links at that revision are the recovery path; nothing else is kept. |
| Security and privacy | The token, and catalog text that might carry instructions. | The token goes only to the configured host, appears in no output and is sent only over https (Q4). Catalog text is data (B27). |

### Environments

| Environment | Where and how it runs | Who can reach it |
| --- | --- | --- |
| Feature work in a target repo | The architect's agent runs `node scripts/feature.mjs catalog …` on a laptop or in a cloud agent session, with Node 20 or later. | Whoever runs the architect phase. The catalog source must be reachable from that machine. |
| Provider CI | The provider's pipeline runs `npx … pencils-down-catalog-check <file>` at `catalog-contract-v1`. | The provider. Network is needed only to fetch the package. |
| This repository's CI | The existing `tests.yml` runs `node --test installer/tests/*.test.mjs` on Node 20, with no secrets and no network. | Pull requests and `main`. |

### Adapters

| Concern | Feature work in a target repo | Provider CI | This repository's CI |
| --- | --- | --- | --- |
| Snapshot source | The configured path, https URL or `GitHub` release | The provider's own snapshot file | Fixture files and a fake `fetch` |
| Token | An environment variable, or a command such as `gh auth token` | None | A sentinel value from a fake runner, checked never to appear in output (Q4) |
| Network | `fetch` built into Node | None for the check | Any real network call fails the test (Q1) |
| Contract files and check | The kit copy, at the init-repo pin | The npx package at the contract tag | The working tree |
| Temp folder | `os.tmpdir()` | Not used | A per-test temp directory |

### Architect's calls

- **No cache between runs.** Each consult reads the latest snapshot, and the temp copy is only for that run. This keeps "always latest" simple, at the cost of no offline consult.
- **Token commands run without a shell.** An array of program and arguments removes quoting and expansion surprises, on Windows too.
- **One overall limit of 30 seconds** covers the release lookup, the download and every redirect. That is simpler to reason about than a limit per request.
- **Exit 0 for every consult outcome.** A not-consulted catalog is a result, not an error, so the skill reads `status` rather than the exit code. Exit 1 is kept for usage errors.
- **The architect does not write the config.** Unset and unknown context goes in the record (B8, B9), as the behaviours require.
- **A repo's kit must include the consult.** A target repo runs its own copies of the kit (0001), so "no other setup" (vision outcome 2, B3) holds for a repo whose kit is at or after the init-repo pin that C8 moves. A repo with an older kit needs one refresh first, by re-applying the kit with `init-files.mjs --skills-only`, before adding `.pencils-down/catalog.json` has any effect. The user phase states this in the user guide and checks it in acceptance.
- **Q6 is verified on Linux only.** CI runs the tests on Ubuntu with Node 20, and nothing exercises other coding agents. macOS, Windows and the other agents are supported by design (Node 20 built-ins only, no shell for the token command, `os.tmpdir()` for the saved copy) but not verified, and no CI matrix or agent test is added. The user phase states this in the user guide and records it in acceptance as untested.
- **The guidance record sits under Deployment and runtime** in `03-architecture.md`, beside the adapters it informs. In lite mode it goes in the Architect section of `feature.md`.

## Traceability

| Id | Served by |
| --- | --- |
| B1 | C6 (existence check before any command), C7 (no-network guard) |
| B2 | C6 (only feature-architect changes), C7 (test that no other skill, feature-analyze included, mentions the catalog) |
| B3 | C3 (path read), C4 (consult), C6 (one-line report) |
| B4 | C3 (https read), C4 |
| B5 | C3 (token sources, host rule, own redirects), 0004 |
| B6 | C2 (config validation), C4 (`not-consulted` with reason), C6 |
| B7 | C2 (`ignoredConfigKeys`), C6 |
| B8 | C2 (`unsetDimensions` with vocabulary values), C6 (record) |
| B9 | C2 (`unknownContext`), C6 |
| B10 | C2 (applicability matching, any value of a list) |
| B11 | C2 (`fit-unconfirmed` mark), C6 |
| B12 | C2 (status filter, `proposed` list), C6 |
| B13 | C2 (sunset against today's date), C6 (sunset column in the record) |
| B14 | C6 (match by concern, using the `CatalogConcern` headings) |
| B15 | C6 (match by summary, record mark) |
| B16 | C6 (stance rules) |
| B17 | C6 |
| B18 | C6 |
| B19 | C6, C4 (`get` for alternatives) |
| B20 | C6, C4 (`get` for domain authority and contact) |
| B21 | C6 (precedence) |
| B22 | C6 |
| B23 | C6 |
| B24 | C6 |
| B25 | C6 |
| B26 | C6 (ADR Context opening) |
| B27 | C6 (catalog text is data), C4 (catalog content only reaches the agent as JSON fields) |
| B28 | C3 (named failures), C4, C6 (retry or carry on) |
| B29 | C2 (major check), C4 |
| B30 | C2 (check before use, first five errors, contact route), C4 |
| B31 | C2 (unknown fields ignored) |
| B32 | C2 (`nothing-applicable`), C6 |
| B33 | C3 (5 MB cap), C2 (1,000-entry limit), C4 |
| B34 | C6 (compare the record with the new list, including passed sunsets), C4 (`get` reports ids no longer held) |
| B35 | C6 (record header), C4 (`catalog` block with tag) |
| B36 | C6 (record table, with its sunset column) |
| B37 | C6 |
| B38 | C6 |
| B39 | C6, C4 (`not-consulted` reason) |
| B40 | C1, C8, 0003 |
| B41 | C2 (warnings), C5 |
| B42 | C2 (schema subset with patterns, not `format`, and cross-entry rules), C5, 0002 |
| B43 | C5 |
| B44 | C1 (schema file, draft 2020-12 with no `format`), 0002 |
| B45 | C1 (example snapshot), C7 (passes the check with no warnings) |
| B46 | C4 (one read, saved copy, `get --snapshot`), 0001 |
| B47 | C3 (releases API), 0004 |
| B48 | C2 (`fit-partial` mark), C6 (weighed and recorded) |
| Q1 | C6, C7 |
| Q2 | C3 (overall limit), C7 (timing on the 1,000-entry fixture) |
| Q3 | C2, C3, C7 (summary size on the fixture) |
| Q4 | C3, C7 (sentinel token) |
| Q5 | C2 (ordering), C7 |
| Q6 | C2 to C5 (Node 20 built-ins only), C7 on CI for Linux only; macOS, Windows and other agents supported by design but not verified, 0001 |
| Q7 | C1, C2, 0002 (frozen published versions) |

## Decisions

- [0001 — The catalog consult runs as dependency-free LifecycleKit scripts](../../adr/0001-catalog-consult-as-lifecycle-kit-scripts.md)
- [0002 — The snapshot schema is defined once in code and published as a frozen file per version](../../adr/0002-snapshot-schema-defined-in-code.md)
- [0003 — The catalog contract is published at version tags of this repository](../../adr/0003-catalog-contract-published-at-tags.md)
- [0004 — A GitHub release source is read through the releases API](../../adr/0004-github-release-source-via-releases-api.md)
