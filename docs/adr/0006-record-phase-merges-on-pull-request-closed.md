---
status: accepted
date: 2026-12-08
feature: 88
---

# 0006 — Phase merges into a project branch are recorded by a pull_request closed workflow

Feature: docs/features/integration-branches/

## Context

`GitHub` ignores closing references on pull requests that merge into any branch other than the default one, so a phase merged into a `ProjectBranch` leaves its sub-issue open and the next gate shut (B4). The recording must be prompt (Q2), idempotent, scoped to the branch's own feature (B6) and least-privileged, and nothing from a fork may run with write access (Q3). A missed recording must be recoverable (B10).

`GitHub` changed `pull_request_target` from 8 December 2025 to always run the default branch's workflow, and from 2 December 2026 blocks it by default in public repositories unless an Actions event policy allows it ([changelog, 2025-11-07](https://github.blog/changelog/2025-11-07-actions-pull_request_target-and-environment-branch-protections-changes/), [changelog, 2026-11-02](https://github.blog/changelog/2026-11-02-pull_request_target-blocked-by-default-december-2)).

## Decision

A new kit workflow, `.github/workflows/feature-project.yml`, has a `record` job:
- It runs on `pull_request` `closed`, only when the pull request merged and its base starts with `project/`.
- It checks out the merge commit and runs `node scripts/feature.mjs record-merge --pr <n>`.
- Its permissions are `issues: write`, `pull-requests: write` and `contents: read`. A comment on a pull request is an issue comment, but `GitHub` refuses it without `pull-requests: write` (found in acceptance, 2026-12-09). The job writes nothing to pull requests except that comment (Q3).

`record-merge` works like this:
1. It finds the open feature whose marker `base` equals the pull request's base.
2. It closes each sub-issue of that feature that the body closes with a closing keyword.
3. It comments once on the pull request for any reference it ignored.

Closing an issue that is already closed does nothing, so running it again is safe.

`status` lists linked pull requests that merged into the feature's `ProjectBranch` while their sub-issue is still open, and prints the `record-merge` command to run.

## Consequences

- Phases close within a minute or two of merging, for pull requests from branches in the repository.
- A pull request from a fork gets a read-only token, so its merge is not recorded automatically. `status` finds it, and the feature owner runs `record-merge` by hand. That is the price of Q3.
- The workflow runs from the merged commit on the `ProjectBranch`. That commit has passed review into a protected branch, and the job never runs code from an unmerged head.
- No repository needs an Actions event policy for `pull_request_target`.

## Alternatives considered

- **`pull_request_target`.** It gets write access for fork pull requests too, but it is now blocked by default in public repositories, and it is the event `GitHub` warns about.
- **`push` to `project/**`.** A push does not say which pull request it came from without extra lookups, and direct pushes are refused anyway.
- **Recording only on demand, with no workflow.** Every phase would need a manual step, which breaks B4's "the next gate opens as the phase merges".
- **Changing the gate to treat a merged linked pull request as done, without closing the issue.** Status would then disagree with the issue list, and the feature model keeps status on issues.
