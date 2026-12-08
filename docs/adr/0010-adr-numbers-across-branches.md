---
status: accepted
date: 2026-12-08
feature: 88
---

# 0010 — ADR numbers are reserved across the default branch and every project branch

Feature: docs/features/integration-branches/

## Context

ADRs are numbered across the whole repository (`docs/adr/NNNN-<title>.md`), after the highest existing file. With project branches, two features can each write ADR 0011, one on the default branch and one on a `ProjectBranch`. Landing would then bring two different decisions with the same number, and links in `03-architecture.md` and Narrative sections would be ambiguous.

## Decision

- feature-architect numbers a new ADR after the highest number found on the default branch and on every `project/*` branch, read from the remote with `git ls-remote` and `git ls-tree`. For a repository with no project branches, this gives the number it gives today.
- As a safety net, the landing check fails when an ADR the `ProjectBranch` adds uses a number that the default branch already uses for a different file. It names both files, and the architect renumbers by re-running in amendment mode.

## Consequences

- Collisions need two architects working at once on different branches, and the landing check catches the rare one that gets through.
- A trunk feature's architect reads the project branches too, which changes nothing in a trunk-only repository (Q1).
- Gaps in the sequence can appear when a project feature is abandoned. Gaps are harmless.

## Alternatives considered

- **Numbering ADRs at landing.** Every reference would have to be rewritten as the feature lands, after review.
- **Prefixing project ADRs with the slug.** It breaks the single sequence the ADR frontmatter check and the docs assume.
- **Failing any pull request that reuses a number found on any branch.** That would add a check to trunk pull requests, against Q1.
