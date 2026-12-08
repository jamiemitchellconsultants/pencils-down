---
status: accepted
date: 2026-12-08
feature: 88
---

# 0009 — A feature lands with a merge commit, asked for rather than enforced

Feature: docs/features/integration-branches/

## Context

`ProjectNarrative` entries for phases merged into a `ProjectBranch` cite merge commits on that branch. Those commits stay reachable from the default branch only if landing keeps the branch's history (B28, Q5). A squash or rebase landing would orphan them. The feature owner set the principle that Pencils Down is supportive, not prescriptive.

## Decision

- The feature skill's landing step opens the `LandingPullRequest` with a line in its body asking the reviewer to merge it with a merge commit.
- It checks the repository's `allow_merge_commit` setting. When merge commits are not allowed, it warns that landing will orphan the evidence decision history entries cite, and says how to allow them.
- It never refuses to open the pull request, and nothing checks the method at merge time.

## Consequences

- With a merge commit, every commit on the branch, and every citation, stays reachable from the default branch.
- A team that squashes anyway loses those citations, and has been told so.
- Acceptance checks reachability on a landed test feature (Q5).

## Alternatives considered

- **Enforcing merge commits through a ruleset on the default branch.** It would change how every trunk pull request merges.
- **Refusing to land when merge commits are disallowed.** That is prescriptive, against the feature owner's principle.
