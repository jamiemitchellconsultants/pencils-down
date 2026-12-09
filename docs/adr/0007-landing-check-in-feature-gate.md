---
status: accepted
date: 2026-12-08
feature: 88
---

# 0007 — The landing check is part of feature-gate

Feature: docs/features/integration-branches/

## Context

The `LandingPullRequest` must fail while any phase is unfinished or in pushback (B24). It must also fail while anything other than a sync or a `ProjectNarrative` proposal has merged since acceptance (B25, B26), and it must never be stale (B27, Q4). The feature owner chose to reopen acceptance with a command rather than automatically. `feature-gate` is already a required check on the default branch, and runs `gate-pr` from the base commit.

## Decision

- `gate-pr` recognises a landing pull request when its head is `project/<slug>`, its base is the default branch, and an open feature has that base. It then checks four things:
  1. Every phase is done and free of pushback.
  2. No pull request merged into the branch after the latest merged pull request that closes the user sub-issue (the user phase pull request, or a later user-phase amendment) has a head other than `feature/<slug>/sync-*` or `automation/narrative-pr-*`. Acceptance is timed from that merge, not from the sub-issue's close, which follows it by a minute or two.
  3. No ADR number the branch adds is already used on the default branch (0010).
  4. Each failure names the phase or the pull request, and gives the command that fixes it.
- Acceptance is reopened with `feature.mjs pushback --feature <n> --from user --to user`, allowed only for a project feature. The user-phase amendment then merges into the branch, which moves the acceptance time past the change, and `clear-pushback` ends it.
- Freshness:
  - Every merge into the `ProjectBranch` moves the landing pull request's head, so `GitHub` sends `synchronize` and the check re-runs.
  - The `refresh` job in `feature-project.yml` re-runs the landing pull request's latest `feature-gate` run. It has two independent triggers: on a merged pull request into `project/*` it runs once `record` has finished, whatever its result, and on a sub-issue reopened, or gaining or losing the `pushback` label, it runs alone. It has `actions: write` only, with read access to the rest. It waits for a `feature-gate` run still in progress to finish before re-running it, because `GitHub` refuses to re-run a run that is still going (found in acceptance, 2026-12-09).
- For a project feature, feature-user leaves the parent issue open when all phases are done. The landing pull request is recognised, and `record-merge` finds the feature, only while the parent is open; the landing pull request's `Closes #<parent>` closes it (B28).

## Consequences

- No new required check, so no change to the default branch's protection.
- A sync branch not named `feature/<slug>/sync-*` counts as a change after acceptance. The skill always uses that name.
- A sync that carries other changes is let through, which is the gap U20 accepts.
- The refresh job is a second job with a write permission, separate from `record`, so Q3's scope for `record` holds.
- `gate-override` still bypasses the landing check, with its reason in the Narrative sections, as it does for any gate.

## Alternatives considered

- **A separate required check, `feature-landing`.** It would need adding to the default branch's protection in every repository, and would run, and pass, on every trunk pull request.
- **Reopening acceptance automatically when a fix merges.** The feature owner chose the command.
- **Recognising syncs by their content (only commits already on the default branch).** That is more exact, but it needs git history in the gate job and is fragile around conflict resolutions. U20 accepted the simpler rule.
