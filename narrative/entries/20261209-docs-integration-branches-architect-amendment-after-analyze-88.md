---
date: 2026-12-09
slug: docs-integration-branches-architect-amendment-after-analyze-88
title: "docs(integration-branches): architect amendment after analyze (#88)"
summary: "- For a project feature, feature-user leaves the parent issue open; the `LandingPullRequest` closes it (B28). - The `record` job has `issues: write` and `contents: read` only."
kind: product
status: accepted
sequence: 2026-12-09T03:27:27.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/103; merge commit 31e0d83a1fe9c2fd4d8360d25f8617f9221418f7"
---

## Context

feature-analyze, run on #88 before planning, found four problems in the accepted architecture.

1. feature-user closes the parent issue when all phases are done. For a project feature that happens before landing, and both the landing check and `record-merge` need an open feature.
2. The `record` job had `pull-requests: write`, more than Q3 allows.
3. Acceptance was timed from the user sub-issue's close, which lags the merge.
4. The `refresh` job's wording would let it be skipped on issue events.

## Decision

- For a project feature, feature-user leaves the parent issue open; the `LandingPullRequest` closes it (B28).
- The `record` job has `issues: write` and `contents: read` only.
- Acceptance is timed from the merge of the latest pull request that closes the user sub-issue, not from the sub-issue's close.
- `refresh` has two independent triggers: after `record` finishes on a merge, whatever its result, and alone on a reopened or `pushback`-labelled sub-issue.

The feature owner chose to leave two findings as they are: fork merges, which do not meet Q2 automatically, and acceptance with a non-admin account to show a direct push refused.

## Consequences

- A project feature's parent stays open from acceptance to landing, so status shows it as done but not landed.
- The developer plans from these corrections.
- The landing check needs the merged pull requests into the branch with their bodies, to find the latest one that closes the user sub-issue.

---

AI-Fingerprint: sha256:0017493441e0

🤖 Generated with [Claude Code](https://claude.com/claude-code)
