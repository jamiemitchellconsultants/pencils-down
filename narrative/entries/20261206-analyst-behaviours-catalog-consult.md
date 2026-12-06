---
date: 2026-12-06
slug: analyst-behaviours-catalog-consult
title: "[Analyst] Behaviours: Catalog consult"
summary: "- An entry may carry concerns: an optional field holding values from a closed list that matches feature-architect's scan headings, plus other."
kind: product
status: accepted
sequence: 2026-12-06T19:22:04.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/67; merge commit fd0964ce0e251001336a72e76097d63526f1d5db"
---

## Context

The vision left open how an entry's applicability matches a repo, what "the strongest applicable entry for a need" means, how failures behave, what the contract check reports, and whether entries carry a field naming the architect's need they answer. architecture-catalog's #54 and Pencils Down's #56 both follow this feature's answer on that field. Repos will point at the catalog's latest release, not a fixed one.

## Decision

- An entry may carry concerns: an optional field holding values from a closed list that matches feature-architect's scan headings, plus other. An unknown value fails the contract check; a missing field is a warning, and the architect then matches by summary.
- An entry applies when every dimension it tags matches the repo's value. A dimension the repo leaves unset does not exclude it: the entry applies, marked "fit unconfirmed".
- Entries are split by stance: every required entry is proposed, otherwise the strongest of preferred and permitted gives the candidates, and discouraged and prohibited entries are never proposed and keep their ADR rule.
- Required and prohibited entries outrank the repo's baseline, with the usual baseline-departure ADR; the baseline outranks preferred and permitted.
- Building on an existing choice that conflicts with a required, discouraged or prohibited entry needs an ADR suggesting the domain authority as a reviewer, unless an accepted ADR already records it.
- The contract check is a published JSON Schema plus a pinned npx command: exit 0 passes (with warnings), 2 lists errors, 1 means the file could not be read.
- A snapshot that fails the check is not consulted at all; one run reads one revision; a token comes from an environment variable or a command; snapshots up to 1,000 entries and 5 MB are read whole.

Rejected: a required concerns field (every provider would have to classify every entry first), excluding entries on unset dimensions (a repo with little context would miss prohibited entries), and a single ranking across all strengths (a prohibited entry could be ignored when a preferred one exists).

## Consequences

The architect phase designs how the consult, the contract check and the published schema are built, against these behaviours. architecture-catalog's #54 can add concerns as an optional field. A minimum strength, a provider strength map, search and feature-analyze checks stay in #56.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)

AI-Fingerprint: sha256:1e1dde98fa90
