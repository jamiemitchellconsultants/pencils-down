---
status: accepted
date: 2026-12-08
feature: 88
---

# 0005 — A feature's base lives in its parent issue marker, and the repository default in a committed file

Feature: docs/features/integration-branches/

## Context

Every command, skill and check needs to know a feature's base: the default branch for a trunk feature, or its `ProjectBranch` for a project feature (B1, B3, B7, B8). Starting a feature also needs the repository's default `BranchStrategy` (B15, B16). Issues are already the source of truth for status, and the parent issue body already carries a marker (`<!-- feature: slug=<slug> mode=<mode> -->`) that `parseParent` reads. Trunk features must not change (B14, Q1). The feature owner chose `project/<slug>` as the branch name.

## Decision

- The parent marker gains an optional `base` attribute: `<!-- feature: slug=<slug> mode=full base=project/<slug> -->`. A marker with no `base` is a trunk feature. `start --project` and `move` write it; nothing removes it.
- A `ProjectBranch` is always `project/<slug>`. The slug is already unique among open features, and `project/` is outside `feature/`, so it never clashes with phase branches.
- The repository default is `.pencils-down/lifecycle.json`, `{ "branchStrategy": "project" }`, written by `init-files.mjs --branch-strategy project` and committed. With no file, the default is trunk.

## Consequences

- A trunk feature's marker, body and gh calls are exactly what they are today, which Q1's regression test checks.
- Any command that has the parent issue knows the base with no extra call, and so does the gate.
- Changing the repository default is a reviewed pull request. It sits beside `.pencils-down/catalog.json`, so `.pencils-down/` becomes the kit's settings folder.
- Editing the marker by hand could change a feature's base. That is no worse than editing the slug today, and the gate's base rule (B7) would show it.

## Alternatives considered

- **A label such as `branch:project`.** It could be added or removed without a trace, and the branch name would still need storing somewhere.
- **A file in `docs/features/<slug>/`.** Status would then depend on a branch's content, and the feature model keeps status on issues.
- **A `GitHub` repository variable for the default.** It is invisible in review, and needs a network call and admin rights to read and set.
