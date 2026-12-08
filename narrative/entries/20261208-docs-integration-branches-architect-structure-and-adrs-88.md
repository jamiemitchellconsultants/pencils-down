---
date: 2026-12-08
slug: docs-integration-branches-architect-structure-and-adrs-88
title: "docs(integration-branches): architect structure and ADRs (#88)"
summary: "The work is changes to the `LifecycleKit` and init-repo; nothing is hosted. - A feature's base is an optional `base=project/<slug>` in its parent issue marker."
kind: product
status: accepted
sequence: 2026-12-08T21:07:23.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/101; merge commit 47bde2ab3a79cdb31176233add3dbcc128d03be2"
---

## Context

The behaviours for #88 need a feature to run end to end on its own `ProjectBranch`. `GitHub` ignores closing references outside the default branch. The landing pull request must fail while anything is unfinished or has changed since acceptance. Project branches must be protected like `main`. Trunk features must not change. `GitHub` now blocks `pull_request_target` workflows by default in public repositories.

## Decision

The work is changes to the `LifecycleKit` and init-repo; nothing is hosted.

- A feature's base is an optional `base=project/<slug>` in its parent issue marker. The repository default is a committed `.pencils-down/lifecycle.json` ([0005](https://github.com/jamiemitchellconsultants/pencils-down/blob/main/docs/adr/0005-feature-base-in-parent-marker.md)).
- A new `feature-project.yml` workflow, on `pull_request` closed, runs `record-merge` to close the sub-issues a merge into a project branch names. `status` recovers any merge it misses ([0006](https://github.com/jamiemitchellconsultants/pencils-down/blob/main/docs/adr/0006-record-phase-merges-on-pull-request-closed.md)).
- The landing check is part of `feature-gate`. Syncs and decision-history proposals are recognised by their branch names, and acceptance is reopened with `pushback --from user --to user`. The check re-runs when the branch moves or pushback is recorded ([0007](https://github.com/jamiemitchellconsultants/pencils-down/blob/main/docs/adr/0007-landing-check-in-feature-gate.md)).
- One ruleset protects `project/*` with the same rules as `main`, and `start` refuses a project feature without it ([0008](https://github.com/jamiemitchellconsultants/pencils-down/blob/main/docs/adr/0008-project-branch-ruleset.md)).
- Landing asks for a merge commit, warning rather than refusing ([0009](https://github.com/jamiemitchellconsultants/pencils-down/blob/main/docs/adr/0009-land-with-a-merge-commit.md)).
- ADR numbers are reserved across `main` and every project branch, and the landing check catches a collision ([0010](https://github.com/jamiemitchellconsultants/pencils-down/blob/main/docs/adr/0010-adr-numbers-across-branches.md)).

## Consequences

- Trunk features keep today's marker, commands and checks, and a regression test holds them to it.
- Merges from forks into a project branch are not recorded automatically; the feature owner runs `record-merge` from `status`.
- A sync branch that carries other changes gets past the acceptance rule, as U20 accepts.
- Repositories whose plan refuses rulesets cannot have project features.
- A team that squashes the landing pull request orphans the commits decision history cites, and is warned.
- Acceptance needs a disposable public test repository.

---

AI-Fingerprint: sha256:0ebe37eb0bfa

🤖 Generated with [Claude Code](https://claude.com/claude-code)
