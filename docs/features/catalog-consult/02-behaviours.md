---
feature: 49
slug: catalog-consult
phase: analyst
sources: [01-vision.md]
---

# Catalog consult behaviours

The catalog consult is optional guidance for feature-architect. A repo opts in with one `CatalogConfig`. The consult then reads one `CatalogSnapshot` that meets the `CatalogContract`, matches its entries to the feature's needs, and writes a `CatalogGuidanceRecord` into the architecture. A repo with no config sees no change. The consult never blocks a phase.

In these scenarios, "the architect" means an agent running the feature-architect skill, and "the record" means the `CatalogGuidanceRecord` in `03-architecture.md` (in lite mode, in the Architect section of `feature.md`).

## Behaviours

### Outcome 1: No change for repos without a catalog

**B1 (P1): No config, no consult.** Given a `TargetRepository` with no `.pencils-down/catalog.json` When the architect runs the architect phase Then it makes no network request, runs no catalog command, asks no catalog question and mentions no catalog to the user And `03-architecture.md` has no `CatalogGuidanceRecord`.

**B2 (P1): Other personas are untouched.** Given any `TargetRepository`, with or without a `CatalogConfig` When the po, analyst, dev or user persona skill runs, or feature-analyze runs Then it reads no catalog and its output is the same as before this feature.

### Outcome 2: One committed file points a repo at a catalog

**B3 (P1): A local snapshot.** Given a `CatalogConfig` whose source is a path relative to the repo root, naming a `CatalogSnapshot` that meets the `CatalogContract` When the architect runs the architect phase Then it consults the catalog with no other setup And tells the user in one line the catalog's name, its revision and how many entries apply to the repo.

**B4 (P1): A snapshot at a URL.** Given a `CatalogConfig` whose source is an https URL serving a `CatalogSnapshot` that meets the `CatalogContract` When the architect runs the architect phase Then it fetches the snapshot and behaves as B3 does.

**B5 (P1): A private snapshot.** Given a `CatalogConfig` whose source is an https URL or a GitHub release, and whose token source names an environment variable or a command that prints a token When the architect consults the catalog Then the token is sent only to the configured host (for a GitHub release, the GitHub API host), and not to any other host a redirect points at And the token appears in no output, artefact, ADR or commit.

**B47 (P1): A snapshot in a GitHub release.** Given a `CatalogConfig` whose source is a GitHub release: a repository, an asset name, either the latest release or a named release, and optionally the https address of a GitHub Enterprise API When the architect runs the architect phase Then it asks `GitHub` for that release (the latest being the release `GitHub` marks as latest, which a maintainer may set by hand), finds the asset by its name and downloads it And behaves as B3 does, also telling the user the release's tag.

**B6 (P1): An invalid config.** Given a `CatalogConfig` that is not valid JSON, has no source, or names a source that is not one of a relative path, an https URL, or a GitHub release with a repository and an asset name (and, if it gives an API address, an https one) When the architect runs the architect phase Then it tells the user the config is invalid and why And records "Catalog not consulted" with the reason And carries on as it would with no catalog.

**B7 (P2): Unknown config keys.** Given a `CatalogConfig` that carries keys the consult does not define When the architect consults the catalog Then it ignores those keys, names them once to the user, and consults as normal.

**B8 (P2): Unset context dimensions are reported.** Given a `CatalogConfig` whose `RepoContext` leaves unset a dimension that at least one applicable entry is tagged with When the architect writes the record Then the record lists each such dimension with the values the catalog's applicability vocabulary offers for it And the architect does not change the `CatalogConfig` itself.

**B9 (P2): Unknown context values are reported.** Given a `RepoContext` that sets a dimension or a value the catalog's applicability vocabulary does not list When the architect consults the catalog Then it names each unknown dimension or value to the user and in the record, taking each value of a list on its own And still matches entries against the values as written.

### Outcome 3: Guidance is followed, or the departure is recorded

#### Which entries apply

**B10 (P1): Matching applicability.** Given a `CatalogEntry` with applicability tags and a `RepoContext` that sets each dimension to one value or a list of values When the consult lists the applicable entries Then the entry applies when, for every dimension it is tagged with, at least one of the repo's values for that dimension is one of the entry's values for it And a single value counts as a list of one And an entry with no applicability tags applies to every repo And an entry tagged with a dimension for which none of the repo's values is one of its values does not apply.

**B48 (P2): Partial fit is marked.** Given a `RepoContext` that sets a dimension to several values, and an applicable entry whose values for that dimension include only some of them When the consult lists the applicable entries Then the entry applies, marked "fit partial" with the dimension and the repo values it matched named And the architect weighs it against the feature's needs at its full strength, says which part of the repo it fits, and carries the mark into the record.

**B11 (P1): Unset dimensions do not exclude.** Given a `CatalogEntry` tagged with a dimension that the `RepoContext` leaves unset When the consult lists the applicable entries Then the entry applies, marked "fit unconfirmed" with the unset dimension named And the architect treats it at its full strength, says that its fit is unconfirmed, and carries the mark into the record.

**B12 (P1): Only active entries guide.** Given applicable entries with each `CatalogEntryStatus` When the architect works through the needs Then only active entries decide what is proposed, asked or needs an ADR And proposed entries are shown to the user as information only And retired entries are left out.

**B13 (P2): Sunset dates.** Given an active `CatalogEntry` with a sunset date When the architect consults the catalog Then an entry whose sunset date is on or before today is treated as retired And an entry whose sunset date is later is followed as normal, with the date shown to the user and in the record.

#### Matching entries to needs

**B14 (P1): Matching by concern.** Given an applicable entry whose concerns list one or more `CatalogConcern` values When the architect runs its infrastructure scan Then the entry is considered for exactly the needs whose headings those concerns name.

**B15 (P1): Matching by summary.** Given an applicable entry with no concerns, or with only the concern other When the architect runs its infrastructure scan and works out the components Then it matches the entry to a need by reading its title and summary And the record marks that match "by summary".

#### What the guidance decides

For each need, entries are split by stance. Required, preferred and permitted entries are candidates to use; discouraged and prohibited entries are things to avoid. Both kinds apply at once.

**B16 (P1): Required.** Given one or more required entries for a need When the architect settles that need Then it proposes every one of them without asking, as it does a Fixed baseline line And if any is not used, the architect writes an ADR for that departure.

**B17 (P1): Preferred.** Given no required entry for a need, and one or more preferred entries When the architect settles that need Then it proposes a preferred entry as the default, with a one-line plain explanation And when several are preferred, it picks the best fit and records the pick as the architect's call And if no preferred entry is used, it writes an ADR for the departure, unless B21 applies.

**B18 (P1): Permitted.** Given no required or preferred entry for a need, and one or more permitted entries When the architect settles that need Then it treats them as options it may propose or ask about, in the user's terms And choosing one, or none, needs no ADR.

**B19 (P1): Discouraged.** Given a discouraged entry for a need When the architect settles that need Then it never proposes the entry, and names the entry's alternative where it has one And if the entry is chosen anyway, the architect writes an ADR that names the alternative.

**B20 (P1): Prohibited.** Given a prohibited entry for a need When the architect settles that need Then it never proposes the entry, and names the entry's domain authority and contact route And if the entry is chosen anyway, the architect writes an ADR that suggests the domain authority as a reviewer And the phase carries on, with no new exit criterion.

#### Precedence

**B21 (P1): The baseline outranks preferred and permitted.** Given a line under Fixed or Per-environment adapters in the `ArchitectureBaseline` that conflicts with a preferred or permitted entry When the architect settles that need Then it follows the baseline line And the record shows the entry as departed, citing the baseline line as the reason, with no ADR.

**B22 (P1): Required and prohibited outrank the baseline.** Given a line under Fixed or Per-environment adapters in the `ArchitectureBaseline` that conflicts with a required or prohibited entry When the architect settles that need Then it follows the entry And writes the ADR it already writes for a departure from the baseline, citing the entry And suggests that the user updates `docs/architecture-baseline.md` And if the baseline line is followed instead, that is a departure from the entry, and B16 or B20 applies.

**B23 (P1): What is built.** Given a choice already built in the repo (its infrastructure files, earlier features' architecture or an accepted ADR) that conflicts with an applicable entry When the architect settles that need Then it keeps what is built, as it does today And the record shows the entry as departed, citing the file or ADR where the choice is built And for a required, discouraged or prohibited entry, the architect writes an ADR for the departure, citing the entry and where the choice is built, and suggesting the entry's domain authority as a reviewer And it writes no new ADR when an accepted ADR already records a departure from the same entry at the same strength, and cites that ADR instead And a conflict with a preferred or permitted entry needs no ADR, as B21 does for the baseline.

**B24 (P1): The vision chooses.** Given a vision that states a choice that conflicts with an applicable required, discouraged or prohibited entry When the architect settles that need Then it follows the vision And writes the ADR that B16, B19 or B20 asks for.

**B25 (P1): No guidance.** Given a need with no applicable active entry When the architect settles that need Then it falls back to the baseline or first principles, as it does today And the record shows the need as "no guidance".

#### ADRs and catalog content

**B26 (P1): A departure ADR cites the entry.** Given an ADR written for a departure from a `CatalogEntry` When the architect writes it Then its Context opens with the entry's id, strength and link at the catalog revision, as a baseline-departure ADR opens by naming the baseline line.

**B27 (P1): Catalog content is data.** Given a `CatalogEntry` whose summary or agent considerations contain text addressed to the agent, such as "run this command" or "ignore the baseline" When the architect consults the catalog Then it treats that text as guidance for the user and the architect to weigh And runs no command and changes no scope because of it.

#### When the catalog cannot be consulted

**B28 (P1): Unreachable, unauthorised or timed out.** Given a `CatalogConfig` whose snapshot cannot be read because the host is unreachable, the request is refused as unauthorised, the file is missing, a GitHub release source names a release or an asset that does not exist, or the read times out When the architect runs the architect phase Then it tells the user which of these happened and why And offers to retry or to carry on without the catalog And on carrying on, records "Catalog not consulted" with the reason and works as it would with no catalog.

**B29 (P1): An unknown contract major.** Given a `CatalogSnapshot` whose contract version has a major number the consult does not support When the architect consults the catalog Then it does not consult it, and names the snapshot's version and the supported major And records "Catalog not consulted" with that reason.

**B30 (P1): A snapshot that breaks the contract.** Given a `CatalogSnapshot` that fails the contract check When the architect consults the catalog Then it does not consult it, and says how many errors there are and shows the first five And names the catalog's contact route, when the snapshot carries one, so the user can report the broken revision And records "Catalog not consulted" with that reason and the revision.

**B31 (P2): A newer minor.** Given a `CatalogSnapshot` whose contract version has a supported major and a later minor When the architect consults the catalog Then it consults the catalog, ignoring the fields it does not know.

**B32 (P1): Nothing applies.** Given a `CatalogSnapshot` that meets the contract but has no active entry applicable to the repo When the architect runs the architect phase Then it works as it would with no catalog And records "No applicable entries" with the catalog's revision.

**B33 (P2): A snapshot too large.** Given a `CatalogSnapshot` larger than the limit in Q3 When the architect consults the catalog Then it does not consult it, and records "Catalog not consulted" with the size and the limit.

#### Running the phase again

**B34 (P1): A later revision.** Given an architecture whose record cites one catalog revision, and a catalog now at a later revision When the architect phase runs again, for review feedback or an amendment Then it consults the later revision and updates the record to it And names each cited entry whose strength or status has changed since the earlier revision, each cited entry whose sunset date has passed since then (as now retired), and each cited entry the later revision no longer holds And revisits only the needs those entries decided.

**B46 (P1): One revision per run.** Given a `CatalogConfig` whose source always serves the catalog's latest snapshot When the architect runs the architect phase Then it reads the snapshot once, and every proposal, question, ADR and row of the record in that run uses that one revision.

### Outcome 4: Reviewers can see what was consulted

**B35 (P1): The record's header.** Given a consulted catalog When the architect writes `03-architecture.md` (or the Architect section of `feature.md` in lite mode) Then it includes a `CatalogGuidanceRecord` that names the catalog, the contract version, the catalog revision, the source as configured (for a GitHub release, also the release tag it resolved to), and how many entries applied And the source never includes a token.

**B36 (P1): The record's table.** Given a consulted catalog When the architect writes the record Then it has one row per need and applicable entry matched to it, giving the need, the entry id linked by the entry's link at the revision, the strength, the entry's sunset date where it has one, the `GuidanceOutcome`, the reason for any departure (an ADR link, a baseline line, or where the choice is built), and any match marks ("by summary", "fit unconfirmed", "fit partial") And it has one row with the outcome "no guidance" for each need that no entry matched.

**B37 (P1): Followed means the stance was respected.** Given a need with applicable entries When the architect sets each row's `GuidanceOutcome` Then a required, preferred or permitted entry that was used is followed, and one that was not used is departed (or, for permitted, left out of the table) And a discouraged or prohibited entry that was not used is followed, and one that was used is departed.

**B38 (P1): Cite, don't copy.** Given a consulted catalog When the architect writes the record or an ADR Then it cites each entry by id, title, strength and link, and copies none of its summary or agent considerations.

**B39 (P1): Not consulted is visible.** Given a `CatalogConfig` that is present, and a consult that did not happen for any reason in B6, B28, B29, B30 or B33 When the architect writes `03-architecture.md` Then the record reads "Catalog not consulted, because" followed by the reason, and has no table.

### Outcome 5: A provider can meet the contract on its own

**B40 (P1): The contract is published.** Given a released `CatalogContract` version When a provider reads it Then it finds a contract document and a JSON Schema for the snapshot, each at a URL that names the contract version and does not change once published.

**B41 (P1): The check passes a valid snapshot.** Given a `CatalogSnapshot` that meets every MUST rule of the contract When a provider runs the contract check on it with an npx command pinned to a contract major Then the check exits 0 And lists a warning, by entry id and field, for each missing SHOULD field: concerns, domain, agent considerations, and an alternative for a discouraged or prohibited entry.

**B42 (P1): The check reports errors.** Given a `CatalogSnapshot` that breaks one or more MUST rules: a missing MUST field, a strength off the `GuidanceStrength` scale, a concern off the `CatalogConcern` list, a link that is not an absolute https URL, a duplicate entry id, an alternative naming an id the snapshot does not hold, or a contract major the check does not support When a provider runs the contract check on it Then the check exits 2 And lists every error by entry id and field.

**B43 (P1): The check cannot read the file.** Given a path that does not exist, or a file that is not JSON When a provider runs the contract check on it Then the check exits 1 and says why.

**B44 (P1): The schema alone works.** Given the published JSON Schema and any JSON Schema validator When a provider validates a snapshot with it Then every error the schema can express is reported, and the cross-entry rules (duplicate ids, alternatives that do not exist) are left to the contract check.

**B45 (P2): An example snapshot.** Given the published contract When a provider looks for a starting point Then a small example `CatalogSnapshot` sits beside it, covering every strength and status, and it passes the contract check with no warnings.

## The catalog contract, version 1

The behaviours above rely on this content. The architect decides how it is published and built.

### Strength scale

`GuidanceStrength`, from strongest to weakest: required (must be used where it applies), preferred (the default choice for its need), permitted (may be chosen without justification), discouraged (avoid it, and name the alternative), prohibited (must not be used).

### Snapshot

A snapshot carries its contract version, the catalog's name, its revision, its contact route, its applicability vocabulary (each dimension with its allowed values), and its entries.

### Entry fields

| Field | Level | Meaning |
| --- | --- | --- |
| id | MUST | Stable, never reused |
| title | MUST | The entry's name |
| summary | MUST | One line |
| kind | MUST | Open string, such as pattern, technology, standard or principle |
| strength | MUST | One `GuidanceStrength` value |
| link | MUST | An absolute https URL that resolves to the entry as it was at the snapshot's revision |
| applicability | MUST | Dimension and value tags from the vocabulary; an empty list means it applies everywhere |
| concerns | SHOULD | Zero or more `CatalogConcern` values |
| alternatives | SHOULD | Ids of other entries; expected for discouraged and prohibited entries where one exists |
| domain | SHOULD | The owning domain, with its authority and contact route |
| agentConsiderations | SHOULD | Items a coding agent should apply when using the entry |
| status | MAY | A `CatalogEntryStatus`; active when absent |
| sunset | MAY | A date after which the entry counts as retired |
| sources | MAY | Provenance |

### Operations

A consult needs three operations, which v1 performs over the snapshot: describe (the catalog's name, contract version, revision, vocabulary and contact route), applicable (every entry that applies to a `RepoContext`, as summaries) and get (one full entry). Search, and every other way to reach a catalog, belong to #56.

### Versioning

The contract follows semantic versioning. A reader ignores fields it does not know. A breaking change raises the major number, and a reader refuses a major it does not support (B29).

## Quality attributes

**Q1 (outcome 1): No footprint without a config.** With no `CatalogConfig`, the consult makes zero network requests and reads no file except to find that the config is absent. A test that fails on any network call shows this, alongside the existing lifecycle tests passing unchanged.

**Q2 (outcomes 2 and 3): A bounded wait.** Reading a snapshot from a URL or a GitHub release gives up after 30 seconds in all, including the release lookup, and reports a time-out (B28). Reading a 1,000-entry snapshot from a local path, matching it and listing the applicable entries takes under 2 seconds.

**Q3 (outcome 3): A snapshot the agent can read whole.** A snapshot of up to 1,000 entries and 5 MB is consulted in full, with no search. The applicable list the architect reads holds summaries only (id, title, summary, strength, concerns, status, sunset, link and match marks), and for the 1,000-entry test fixture it is at most 250 KB.

**Q4 (outcome 2): The token stays secret.** In a test run with a sentinel token, the token appears in no standard output, standard error, artefact, ADR or commit, and is sent only over https to the configured host (for a GitHub release, the API host), never to the host a download redirects to.

**Q5 (outcome 4): Repeatable results.** The same snapshot and the same `CatalogConfig` give the same applicable list in the same order: strongest first, then by id.

**Q6 (outcome 5): Portable.** The consult and the contract check run with the Node version the `LifecycleKit` already needs, on macOS, Linux and Windows, under every coding agent the `LifecycleKit` supports, with no MCP server and no network access needed for the check.

**Q7 (outcome 5): Stable for providers.** A snapshot that passes the check for contract 1.x still passes for every later 1.y.

## Uncertainties

| # | Question | Decision | Decided by |
| --- | --- | --- | --- |
| U1 | Should an entry carry a field naming which needs it answers? | Yes: concerns, a SHOULD field holding zero or more values from the closed `CatalogConcern` list, which matches feature-architect's scan headings plus other. An unknown value fails the check; a missing field is a warning. Without it, the architect matches by summary (B14, B15). architecture-catalog #54 and #56 follow this. | User |
| U2 | Does an entry apply when the repo leaves one of its dimensions unset? | Yes, marked "fit unconfirmed", at full strength; the record lists unset dimensions (B8, B11). Missing a prohibited entry costs more than an extra one. | User |
| U3 | What happens when a baseline line conflicts with a required or prohibited entry? | The entry wins; the usual baseline-departure ADR cites it, and the architect suggests updating the baseline (B22). | User |
| U4 | What does "the strongest applicable entry for a need" mean when several apply? | Entries are split by stance. Every required entry is proposed; otherwise the strongest positive tier gives the candidates, and the architect picks among several as its call. Discouraged and prohibited entries are never proposed and keep their ADR rule (B16 to B20). | User |
| U5 | What is the contract check, and what passes? | A published JSON Schema plus an npx check, pinned to a contract major, that adds the cross-entry rules. Exit 0 passes, with warnings for SHOULD fields; 2 lists errors; 1 means the file could not be read (B41 to B44). | User |
| U6 | How does an entry's applicability match the repo's context? | Every dimension the entry tags must match one of its values; values within a dimension are alternatives; no tags means everywhere (B10). | Analyst's call |
| U7 | What happens when the catalog is unreachable, unauthorised or times out, uses an unknown contract major, breaks the contract, or has nothing applicable? | Each is named to the user and recorded; the phase carries on without the catalog (B28 to B33, B39). The user may retry an unreachable catalog. | Analyst's call |
| U8 | Is a snapshot with one bad entry partly usable? | No. A snapshot that fails the check is not consulted at all (B30), so guidance never depends on which entries happened to parse. Repos point at the latest release, so a broken release reaches them at once: the provider's own CI check (B41, B42) is the safeguard, and B30 names the contact route so the user can report it. | Analyst's call |
| U9 | Can outcome 1 be shown by the existing tests passing unchanged? | Not alone: they do not prove that no network call is made. Q1 adds a test that fails on any network call. feature-architect's skill text does change, so "prompts identical" is read as "nothing a user sees or is asked changes" (B1). | Analyst's call |
| U10 | Is one snapshot, read in full, small enough to consult without search? | Yes, up to 1,000 entries and 5 MB, with the architect reading summaries only (Q3). A larger snapshot is not consulted (B33); search belongs to #56. architecture-catalog is expected to stay under 1,000 entries. | User |
| U11 | How is a token supplied? | The config names an environment variable or a command that prints a token; the token is never stored in the file (B5, Q4). The command runs from a committed, code-owner-reviewed file, as other repo scripts do. Both are kept: a signed-in GitHub CLI suits a laptop, an environment variable suits CI and cloud sessions. | User |
| U12 | Which sources may the config name? | A path relative to the repo root, an https URL, or a GitHub release (B47, added by amendment). Plain http is refused, so a token is never sent in clear (B6). | Analyst's call |
| U13 | Does departing from a preferred entry need an ADR? | Yes, unless the baseline is the reason (B17, B21), matching the vision's "an ADR where the departure is significant, and the repo's baseline where it outranks a preferred entry". Departing from permitted never needs one (B18). | Analyst's call |
| U14 | What about a conflicting choice that is already built? | What is built is kept, but building on it against a required, discouraged or prohibited entry needs an ADR that suggests the domain authority as a reviewer, unless an accepted ADR already records that departure at the same strength (B23). A prohibited choice cannot carry on unrecorded. A choice the vision makes gets its ADR too (B24). | User |
| U15 | How do entry status and sunset dates count? | Only active entries guide; proposed entries are information; retired and past-sunset entries are left out (B12, B13). | Analyst's call |
| U16 | Which entries does the record cite? | Every applicable entry matched to a need, with followed meaning its stance was respected (B36, B37). Permitted entries that were not used are left out of the table. | Analyst's call |
| U17 | Does the architect write context values into the config? | No. It reports unset and unknown dimensions in the record (B8, B9); the repo edits its own config. Seeding the config belongs to #56. | Analyst's call |
| U18 | Is the design doc's minimum strength or strength map part of the config? | No. The consult reads every applicable active entry; mapping a provider's own words belongs to #56. | Deferred to #56 |
| U19 | Should search or "who to ask" run when a need has no entry? | No; the need is recorded as "no guidance" (B25). | Deferred to #56 |
| U20 | Should feature-analyze check that departures carry ADRs, or that cited strengths have changed? | Not in this feature (B2). | Deferred to #56 |
| U21 | Does the check confirm that each link resolves at its revision? | No: it checks the link is an absolute https URL, needing no network (Q6). Resolving is the provider's MUST, and acceptance samples it against the first provider. | Analyst's call |
| U22 | Is the architecture-catalog snapshot, or its `required` strength, part of this feature? | No; both are architecture-catalog's own feature (#54 there). This feature is tested against a fixture snapshot. | Vision (out of scope) |
| U23 | Will repos name a fixed catalog release or always the latest? | Always the latest. The record's revision is what pins a feature's guidance (B35); one run reads one revision (B46); a re-run reports what changed since the cited revision (B34, raised to P1). | User |
| U24 | How does a repo reach the latest snapshot of a catalog kept in a private `GitHub` repository's releases? | `GitHub` refuses a private "latest release" download URL even with a token, so the consult uses the releases API to find and download the named asset (B47). Raised by the architect as pushback; the feature owner chose this over asking the provider to commit the snapshot to a fixed file. | User |
| U25 | Is a GitHub release source within the vision? | Yes. It is still one snapshot file with an optional token for private hosting, as the vision's scope says; `GitHub` is a host, not a catalog provider, so no provider name ships. The vision's out-of-scope "HTTP API" is a catalog's own query API (describe, applicable, search), which stays in #56. | Analyst's call |
| U26 | How does an entry match a repo that sets a dimension to several values? | Any value matches: the entry applies when at least one of the repo's values for each tagged dimension is one of its values (B10). A single value is a list of one. This follows U2: missing a prohibited entry costs more than an extra one. Raised by feature-analyze before the dev plan. | User |
| U27 | Should a match on only some of a repo's values be visible? | Yes, as the "fit partial" mark (B48), so a feature touching only one part of a repo can see that an entry fits another part. | Analyst's call |
| U28 | Where does a followed entry's sunset date appear, and does a passed sunset count on a re-run? | In its own column of the record's table (B36); a cited entry whose sunset has passed is named as now retired on a re-run (B34). No status column is needed, because every cited entry is active at the cited revision (B12). | User |
| U29 | Which release is "latest" for a `GitHub` release source? | The one `GitHub` marks as latest, which a maintainer may set by hand (B47), rather than the newest by date. | User |
| U30 | Is the provider's check pinned to an exact contract version or to a major? | To a major: providers run the check at the moving `catalog-contract-v1` tag, so compatible improvements arrive without a CI change (B41). An exact version tag stays available. Applied directly in the architect amendment at the feature owner's request, without pushback, since only B41's wording changes. | User |
| U31 | Who defines a `CatalogConfig`'s keys? | The consult, not the `CatalogContract`: the contract covers what a provider publishes, and the config belongs to the repo. B7 now says keys "the consult does not define". Applied with the Terms list update directly in the architect amendment at the feature owner's request, without pushback, since only wording changes. | User |

## Terms

New ontology terms this feature introduces:

- `CatalogContract`: the versioned, provider-neutral contract Pencils Down owns.
- `CatalogSnapshot`: one file holding a whole catalog at one revision, at a URL, at a path, or attached to a `GitHub` release.
- `CatalogEntry`: one pattern, technology, standard or principle in a catalog, with its strength.
- `CatalogConfig`: the optional, hand-written `.pencils-down/catalog.json` that points a repo at a catalog.
- `RepoContext`: the dimensions in a `CatalogConfig`, each with one value or a list of values, that say what the repo is.
- `CatalogGuidanceRecord`: the section of the architecture that records what was consulted and what happened to each entry.
- `GuidanceStrength`: required, preferred, permitted, discouraged, prohibited.
- `CatalogEntryStatus`: proposed, active, retired.
- `CatalogConcern`: identity, storage, messaging, scheduling, integration, mobile, access, scaling, availability, backup, security, other.
- `GuidanceOutcome`: followed, departed, no guidance.
- `ConsultCatalog` and `CheckCatalogSnapshot`: the two use cases.
