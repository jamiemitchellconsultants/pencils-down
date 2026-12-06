---
date: 2026-12-06
slug: analyst-behaviours-amendment-context-lists-sunset-column-latest-release
title: "[Analyst] Behaviours amendment: context lists, sunset column, latest release"
summary: "- Any value matches: an entry applies when, for every dimension it tags, at least one of the repo's values is one of the entry's values. A single value is a list of one."
kind: product
status: accepted
sequence: 2026-12-06T20:15:05.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/73; merge commit 35749c4f662bd9c76d8b31a2e1438bbc96b3ac63"
---

## Context

The architecture lets a `CatalogConfig` set a dimension to one value or a list, but B10 defined matching only for one value, so the dev plan would have settled the rule unreviewed. B13 asked for a followed entry's sunset date "in the record", which B36's table had no place for, and B34 did not say that a passed sunset counts on a re-run. B47 defined "latest" as the newest release by date, while `GitHub` returns the release marked Latest, which a maintainer can set by hand.

## Decision

- Any value matches: an entry applies when, for every dimension it tags, at least one of the repo's values is one of the entry's values. A single value is a list of one. This follows U2, that missing a prohibited entry costs more than an extra one.
- An entry that fits only some of several repo values applies at full strength with a "fit partial" mark (B48, analyst's call), so a feature touching one part of a repo can see that an entry fits another part.
- The record's table gains a sunset column; a re-run names a cited entry whose sunset has passed as now retired. No status column is needed, since every cited entry is active at the cited revision.
- "Latest" is the release `GitHub` marks as latest.

Rejected: single values only, which would make a repo with an API and batch jobs pick one and silently lose the other's entries; and matching only when an entry lists every repo value, which would miss a prohibited entry for one part of the repo.

## Consequences

- Added: B48.
- Changed (same ids): B9, B10, B34, B36, B47.
- Retired: none.

The architecture's config section already allows lists, so it needs no change for this. The traceability table must add B48 against the catalog core (C2) and the skill step (C6) in the architect amendment that is open for #52.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)

AI-Fingerprint: sha256:1906e777786f
