---
status: accepted
date: 2026-12-08
feature: 88
---

# 0008 — One repository ruleset protects every project branch

Feature: docs/features/integration-branches/

## Context

Project branches must be as safe as the default branch (B31, B32, Q6), init-repo must be safe to run again (B33), and where they cannot be protected, project features are refused (B34). Classic branch protection is set per branch, so it would have to be applied to each `ProjectBranch` as it is created, by someone with admin rights. Repository rulesets target branches by pattern. They are created with `POST /repos/{owner}/{repo}/rulesets`, and `GitHub` refuses them on plans that do not offer them for private repositories.

## Decision

`apply-github-settings.sh` creates or updates one ruleset, found by its name, `pencils-down project branches`:
- **Target:** `refs/heads/project/*`, enforcement active.
- **Rules:** deletion; non-fast-forward; a pull request with one approval and code-owner review; required status checks `ai-fingerprint` and `feature-gate`, not strict.
- **Bypass:** the repository admin role, always, matching `enforce_admins: false` on the default branch.

When `GitHub` refuses the rulesets API, the script reports that project branches cannot be protected and why, and carries on.

`start --project` and `move` look for an active ruleset with that name and that pattern, and refuse without it. The init-repo skill records project branches as the repository default only when the settings step reported the ruleset applied.

## Consequences

- One rule covers every project branch from the moment it is created, with no admin step per feature.
- A repository whose plan cannot protect project branches still gets trunk features, and is told why it cannot have project features.
- A test compares the ruleset's rules with the default branch protection JSON, so the two cannot drift apart unnoticed (Q6).
- An admin can delete a landed project branch, as U11 records.
- `project/*` does not cross `/`, which is enough because a slug has no `/`.

## Alternatives considered

- **Classic protection per branch, applied at start.** The feature owner would need admin rights, and branches made outside the commands would be unprotected.
- **Warning instead of refusing where rulesets are unavailable.** The feature owner chose refusal (U4).
- **Moving the default branch's protection to rulesets as well.** It is out of scope, and would change what trunk repositories get.
