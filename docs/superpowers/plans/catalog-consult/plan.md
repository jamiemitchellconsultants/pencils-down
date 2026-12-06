# Catalog consult Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let feature-architect consult an optional architecture catalog that meets a Pencils Down `CatalogContract`, and give catalog providers a published contract and a check they can run in their own CI.

**Architecture:** A pure catalog core and a separate catalog reader, both new `LifecycleKit` scripts, behind a new `catalog` subcommand of `scripts/feature.mjs`, plus a conditional consult section in the feature-architect skill. The contract (document, JSON Schema, example) lives in versioned folders under `installer/assets/catalog-contract/`, and a new `pencils-down-catalog-check` bin runs the same check as the consult. No npm dependencies. See ADRs 0001 to 0004.

**Tech Stack:** Node 20 ES modules with built-ins only (`fetch`, the Response class, `AbortSignal.timeout`, `child_process.execFile`, `crypto`, `os.tmpdir`); `node:test`; Agent Skills `SKILL.md`; JSON Schema draft 2020-12 (a subset).

**Spec:** `docs/features/catalog-consult/01-vision.md`, `02-behaviours.md` (B1 to B48, Q1 to Q7), `03-architecture.md` (components C1 to C8) and `docs/adr/0001` to `0004`.

**This plan is code-free by design.** Per `AGENTS.md`, the detailed plan under `docs/detailed-implementations/catalog-consult/` carries the interfaces, the code fragments and the complete tests. The file paths, function names and test names below are binding on it.

## Global Constraints

- No npm dependency, runtime or development; tests run with `node --test installer/tests/*.test.mjs` on Node 20.
- Kit scripts live in `installer/assets/lifecycle/scripts/` and are named `feature*.mjs`, so `init-files.mjs` copies them unchanged.
- The `Plugin` folder (`plugins/pencils-down/`) is not touched.
- No provider name, provider URL or provider vocabulary in anything shipped; tests and fixtures use `example-org/example-catalog` and `example.test` hosts.
- The snapshot schema is a JSON Schema draft 2020-12 subset with no `format`: type, properties, required, items, enum, const, pattern, minLength, uniqueItems. Links match `^https://[^/\s]+(/\S*)?$`; dates match `^\d{4}-\d{2}-\d{2}$`; the contract version matches `^1\.\d+\.\d+$`.
- Limits: 1,000 entries and 5 MB per snapshot; 30 seconds for a whole remote read; 10 seconds for a token command; at most 5 redirects.
- The token is sent only to the configured host, only over https, and never appears in output, files or errors.
- `catalog consult` exits 0 for every consult outcome; exit 1 is for usage errors only.
- Ordering of applicable entries: strength (required, preferred, permitted, discouraged, prohibited), then id.
- Existing tests keep passing; the feature-architect skill's existing steps keep their numbers and wording.
- Markdown under `installer/assets/catalog-contract/` uses no backticked PascalCase term outside the ontology.
- Kit skill text uses no backticked PascalCase term at all, because target repos run their own ontology check over it.
- `catalog consult` prints compact JSON, and a summary leaves out fields that hold their default (status active, no sunset, no marks). A prototype measured the 1,000-entry fixture at 241 KB this way, against Q3's 250 KB; pretty-printed with every field it was 401 KB.
- Today's date, for sunset comparisons, is the UTC date of `io.now()`.
- Every task in the detailed plan was simulated in order on a copy of `main`; the whole suite passed after each one (258 tests after Task 1, 369 after Task 21).

## Review Focus

1. **A repo with no config.** The architect must not run any catalog command or touch the network. Pinned by `consult with no config makes no network call and reads no snapshot` (Task 3) and `skill runs nothing without the config file` (Task 4).
2. **A token leaking through an error message or a redirect.** Pinned by `the token never appears in output or reasons` and `a redirect to another host drops the token` (Task 11).
3. **A snapshot from a provider whose release is broken.** The whole snapshot is refused with the first five errors and the contact route, never half-used. Pinned by `consult refuses a snapshot that fails the check` (Task 9).
4. **A context list such as `["online", "batch"]`.** Any value matches; a single string behaves as a list of one. Pinned by `any of the repo's values matches` (Task 1) and `fit partial names the matched values` (Task 21).
5. **A catalog entry whose text tells the agent to act.** Treated as data. Pinned by `skill treats catalog text as data` (Task 16).

## Increments

Increment 01 is the walking skeleton: there is no authentication or infrastructure to stand up, and the repository's existing `tests.yml` is the pipeline, so the skeleton is the thinnest end-to-end consult of a local snapshot. Increments 02 to 04 deliver the P1 behaviours by dependency and risk; increment 05 delivers the P2 behaviours.

| Increment | Behaviours | Quality attributes to respect | Tasks |
| --- | --- | --- | --- |
| 01 — Local consult skeleton | B1, B2, B3, B6, B10, B12, B32 | Q1, Q5, Q6 | 1–4 |
| 02 — Contract and check | B29, B30, B31, B33, B40, B41, B42, B43, B44, B45 | Q2, Q3, Q6, Q7 | 5–9 |
| 03 — Remote sources | B4, B5, B28, B47 | Q2, Q4, Q6 | 10–13 |
| 04 — Guidance in the architect step | B11, B14, B15, B16, B17, B18, B19, B20, B21, B22, B23, B24, B25, B26, B27, B34, B35, B36, B37, B38, B39, B46 | Q3, Q5 | 14–18 |
| 05 — Context reporting and refinements | B7, B8, B9, B13, B48 | Q5 | 19–21 |

B31, B33 and B45 are P2 but sit in increment 02, because they are rules of the same check the P1 behaviours there need, and splitting the check would leave a half-specified contract published.

## Increment 01 — Local consult skeleton (Tasks 1–4)

### Task 1: config parsing and applicability matching

- Create `installer/assets/lifecycle/scripts/feature-catalog.mjs` with the constants (`CONFIG_PATH`, `STRENGTHS`, `STATUSES`, `CONCERNS`, `SUPPORTED_MAJOR`, `MAX_ENTRIES`, `MAX_BYTES`), `parseConfig(text)`, `matchEntry(entry, context)`, `isActive(entry, today)` and `compareEntries(a, b)`.
- `parseConfig` accepts exactly one of the three source shapes, an optional token (`env` or `command` array), and a context whose values are a string or a list of strings; it normalises context values to lists and returns the names of unknown top-level keys. Plain http, absolute or escaping paths, an empty repo or asset, and a non-https API are invalid with a reason.
- `matchEntry` applies the any-value rule, lets unset dimensions through (recording them), and records partial matches; tags are `dimension:value` strings.
- Tests (new `installer/tests/catalog-core.test.mjs`): `config accepts a path source`; `config accepts a url source`; `config accepts a GitHub release source with defaults`; `config refuses an invalid source with a reason`; `config refuses plain http`; `config refuses a path outside the repo`; `config normalises context values to lists`; `config lists unknown keys`; `config refuses text that is not JSON`; `an entry with no tags applies everywhere`; `an entry applies when the repo value matches`; `an entry does not apply when the repo value differs`; `any of the repo's values matches`; `an unset dimension does not exclude`; `only active entries are active`; `entries order by strength then id`.
- Commit: `feat(catalog): parse the catalog config and match applicability`.

### Task 2: reading a local snapshot

- Create `installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs` with `makeCatalogIo()` and `readSnapshot(config, { cwd, io })`, path source only; a missing file is a reason, not a throw; files over `MAX_BYTES` are refused.
- Tests (new `installer/tests/catalog-fetch.test.mjs`): `reads a snapshot from a path`; `a missing file is a reason`; `a file over the size limit is refused`.
- Commit: `feat(catalog): read a local snapshot`.

### Task 3: the `catalog consult` command

- Add `consultSnapshot(...)` and `consultText(...)` to `feature-catalog.mjs`, producing the architecture's output object (`status`, `catalog`, `entries`, `proposed`, `snapshotFile`, plus empty `unsetDimensions`, `unknownContext`, `ignoredConfigKeys`).
- In `feature.mjs`: register `catalog`, let `main` accept an `io` dependency and return a promise for async commands, and print the result as JSON. With no config file the command prints `not-consulted` with the reason "no .pencils-down/catalog.json" and never calls `fetch`.
- Tests (new `installer/tests/catalog-cli.test.mjs`): `catalog is a registered subcommand`; `consult with no config makes no network call and reads no snapshot`; `consult reports an invalid config as not consulted`; `consult lists applicable active entries in order`; `consult reports nothing applicable with the revision`; `consult keeps proposed entries apart`; `consult saves the snapshot it read`; `existing subcommands still return synchronously`.
- Commit: `feat(catalog): add the catalog consult command`.

### Task 4: the consult section in feature-architect

- In `feature-architect/SKILL.md`, add a sentence to Work step 1 and a new `## Catalog consult` section (existence check first; run `node scripts/feature.mjs catalog consult`; one-line report; not-consulted and nothing-applicable handling; proposed entries as information).
- Tests (new `installer/tests/catalog-skill.test.mjs`): `skill runs nothing without the config file`; `skill reports the catalog in one line`; `skill records an invalid config and carries on`; `skill records no applicable entries`; `skill shows proposed entries as information only`; `no other skill mentions the catalog`; `work steps keep their numbers`.
- Commit: `feat(catalog): add the consult step to feature-architect`.

## Increment 02 — Contract and check (Tasks 5–9)

### Task 5: the snapshot schema and its interpreter

- Add `SNAPSHOT_SCHEMA`, `SCHEMA_KEYWORDS` and `validateSchema(value, schema)` to `feature-catalog.mjs`.
- Tests (new `installer/tests/catalog-schema.test.mjs`): `schema names draft 2020-12`; `schema uses only the subset`; `schema uses no format keyword`; `a valid snapshot has no schema errors`; `a missing MUST field is an error`; `a strength off the scale is an error`; `a concern off the list is an error`; `an http link is an error`; `a relative link is an error`; `a malformed sunset is an error`; `an impossible calendar date is accepted`; `an unsupported major is a schema error`; `a later minor passes`; `unknown fields are ignored`.
- Commit: `feat(catalog): define the snapshot schema and interpret it`.

### Task 6: the contract check

- Add `contractMajor(snapshot)`, `checkSnapshot(snapshot)` (schema errors, duplicate ids, missing alternatives, SHOULD warnings) and `formatCheck(result)` to `feature-catalog.mjs`.
- Tests (added to `catalog-schema.test.mjs`): `duplicate ids are errors`; `an alternative naming a missing id is an error`; `missing SHOULD fields are warnings`; `a discouraged entry without an alternative is a warning`; `findings name the entry id and field`; `the check reports the major before anything else`.
- Commit: `feat(catalog): add the contract check rules`.

### Task 7: the provider check command

- Create `installer/scripts/catalog-check.mjs` exporting `runCheck(path, { out })` and add the `pencils-down-catalog-check` bin to `package.json`; add `catalog check --file` to `feature.mjs`.
- Tests (new `installer/tests/catalog-check.test.mjs`): `check exits 0 with warnings for a valid snapshot`; `check exits 2 and lists every error`; `check exits 1 for a missing file`; `check exits 1 for text that is not JSON`; `package.json declares the check bin`; `feature.mjs catalog check matches the bin`; `check makes no network call`.
- Commit: `feat(catalog): add the provider contract check`.

### Task 8: the published contract files

- Create `installer/assets/catalog-contract/1.0.0/contract.md`, `catalog-snapshot.schema.json` (equal to `SNAPSHOT_SCHEMA`) and `example-snapshot.json`; create `installer/assets/catalog-contract/published.json` with each file's sha256; add the contract tagging rule to `AGENTS.md`.
- Tests (new `installer/tests/catalog-contract.test.mjs`): `the newest schema file equals the code`; `published files never change`; `the example passes with no warnings`; `the example covers every strength and status`; `the contract document lists every MUST field`; `the contract document gives the check command at the major tag`; `AGENTS.md describes the contract tags`.
- Commit: `feat(catalog): publish contract 1.0.0`.

### Task 9: the consult applies the check

- In `consult`: refuse text that is not JSON, an unsupported major (B29), more than `MAX_ENTRIES` entries (B33) and a snapshot that fails the check (B30, first five errors, contact route, revision); accept a later minor (B31).
- Tests (added to `catalog-cli.test.mjs`): `consult refuses an unsupported major and names both versions`; `consult refuses a snapshot that fails the check`; `consult accepts a later minor`; `consult refuses more than 1000 entries`; `consult lists 1000 entries within the size budget`; `consult of 1000 entries takes under 2 seconds`.
- Commit: `feat(catalog): check a snapshot before consulting it`.

## Increment 03 — Remote sources (Tasks 10–13)

### Task 10: https reads with redirects, limits and named failures

- Add `fetchFollowing(url, options)` and `readBodyCapped(response, maxBytes)` to `feature-catalog-fetch.mjs`, and the url source to `readSnapshot`. The script follows redirects itself (`redirect: "manual"`), refuses non-https redirect targets, and maps failures to reasons: unreachable, unauthorised, not found, HTTP status, too large, timed out.
- Tests (added to `catalog-fetch.test.mjs`): `reads a snapshot from an https url`; `follows a redirect`; `refuses a redirect to http`; `stops after five redirects`; `names an unauthorised response`; `names a missing file`; `names an unreachable host`; `names a time-out`; `refuses a body over the size limit`.
- Commit: `feat(catalog): read a snapshot over https`.

### Task 11: tokens

- Add `resolveToken(token, io)`; send `Authorization: Bearer` only while the request host equals the configured host.
- Tests (added to `catalog-fetch.test.mjs`): `reads the token from an environment variable`; `reads the token from a command without a shell`; `a missing variable is a reason`; `a failing command is a reason without its output`; `a redirect to another host drops the token`; `the token never appears in output or reasons`.
- Commit: `feat(catalog): send a token to the configured host only`.

### Task 12: GitHub release sources

- Add the release source to `readSnapshot`: look up the latest or tagged release, find the asset by name, download it as `application/octet-stream`, and return the release tag; name "no such release" and "no such asset".
- Tests (added to `catalog-fetch.test.mjs`): `reads the latest release asset`; `reads a named release`; `uses a GitHub Enterprise API`; `names a missing release`; `names a missing asset and lists the others`; `sends the token to the API host only`; `the release tag reaches the consult output`.
- Commit: `feat(catalog): read a snapshot from a GitHub release`.

### Task 13: failures and retry in the skill

- In the skill's `## Catalog consult` section: name each failure, offer retry or carry on, record "Catalog not consulted" with the reason; show the release tag for a release source.
- Tests (added to `catalog-skill.test.mjs`): `skill offers retry or carry on`; `skill names the release tag`.
- Commit: `feat(catalog): handle consult failures in feature-architect`.

## Increment 04 — Guidance in the architect step (Tasks 14–18)

### Task 14: `catalog get` and one revision per run

- Add `getEntry(snapshot, id)` and the `catalog get --id --snapshot` subcommand; the consult output carries the `fit-unconfirmed` mark (B11).
- Tests (added to `catalog-cli.test.mjs`): `get returns a full entry from the saved copy`; `get reports an id the revision does not hold`; `get never reads the source again`; `consult marks fit unconfirmed with the unset dimensions`.
- Commit: `feat(catalog): add catalog get for one revision per run`.

### Task 15: matching entries to needs and the stance rules

- Skill text: matching by concern and by summary (with the `CatalogConcern` to heading mapping), the stance split, and the required, preferred, permitted, discouraged and prohibited rules; unconfirmed fit at full strength.
- Tests (added to `catalog-skill.test.mjs`): `skill maps every concern to a scan heading`; `skill matches by summary and marks it`; `skill applies each stance`; `skill treats unconfirmed fit at full strength`.
- Commit: `feat(catalog): apply catalog stances in feature-architect`.

### Task 16: precedence, ADRs and catalog text as data

- Skill text: baseline versus preferred and permitted; required and prohibited over the baseline; what is built (with the ADR rule and no repeat ADR); the vision; no guidance; the departure ADR's opening; catalog text as data.
- Tests (added to `catalog-skill.test.mjs`): `skill orders precedence`; `skill records what is built with an ADR`; `skill opens a departure ADR with the entry`; `skill treats catalog text as data`.
- Commit: `feat(catalog): add catalog precedence and ADR rules`.

### Task 17: the guidance record

- Skill text: where the `CatalogGuidanceRecord` goes, its header, its table columns (including sunset), the outcome rules, cite-don't-copy, and the not-consulted form; Work step 4 points to it.
- Tests (added to `catalog-skill.test.mjs`): `skill writes the record header`; `skill lists every record column`; `skill defines followed and departed`; `skill cites without copying`; `skill writes not consulted with no table`.
- Commit: `feat(catalog): write the catalog guidance record`.

### Task 18: re-runs against a later revision

- Skill text: on a re-run, consult again, compare with the cited revision, name strength and status changes, passed sunsets and entries no longer held, and revisit only those needs; use one revision throughout a run.
- Tests (added to `catalog-skill.test.mjs`): `skill compares a re-run with the cited revision`; `skill uses one revision per run`.
- Commit: `feat(catalog): handle re-runs against a later catalog revision`.

## Increment 05 — Context reporting and refinements (Tasks 19–21)

### Task 19: ignored keys, unset and unknown context

- `consult` fills `ignoredConfigKeys`, `unsetDimensions` (with vocabulary values) and `unknownContext` (value by value); the skill names them once and records unset and unknown context.
- Tests: `consult lists ignored config keys`; `consult lists unset dimensions with their values`; `consult lists unknown dimensions and values one by one` (in `catalog-cli.test.mjs`); `skill reports ignored keys and context gaps` (in `catalog-skill.test.mjs`).
- Commit: `feat(catalog): report config keys and context gaps`.

### Task 20: sunset dates

- `isActive` treats a sunset on or before today as retired, comparing `YYYY-MM-DD` text; the skill shows future sunsets.
- Tests: `a past sunset is retired`; `a sunset of today is retired`; `a future sunset stays active` (in `catalog-core.test.mjs`); `skill shows a future sunset` (in `catalog-skill.test.mjs`).
- Commit: `feat(catalog): retire entries past their sunset date`.

### Task 21: the fit partial mark

- The consult output carries `fit-partial` with the dimension and matched values; the skill weighs it and records it.
- Tests: `fit partial names the matched values` (in `catalog-cli.test.mjs`); `skill weighs a partial fit` (in `catalog-skill.test.mjs`).
- Commit: `feat(catalog): mark a partial fit`.

## After the build

Not tasks: once the build pull request merges, tag its commit `catalog-contract-v1.0.0` and `catalog-contract-v1` (ADR 0003, as `AGENTS.md` now says), then open the separate pull request that moves the init-repo pin, as `AGENTS.md` already requires for any change under `installer/`.
