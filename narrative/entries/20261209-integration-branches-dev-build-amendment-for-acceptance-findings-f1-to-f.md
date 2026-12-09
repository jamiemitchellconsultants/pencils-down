---
date: 2026-12-09
slug: integration-branches-dev-build-amendment-for-acceptance-findings-f1-to-f
title: "Integration branches: dev-build amendment for acceptance findings F1 to F4"
summary: "The `record` job takes `pull-requests: write`, the narrowest scope `GitHub` accepts for that comment."
kind: product
status: accepted
sequence: 2026-12-09T12:53:03.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/110; merge commit 8f5c0cbd2f6ed12da2610931b7c82d299a0b3504"
---

## Context

Deployed acceptance of integration branches ran in a disposable test repository against installer 1.2.0. It found that `GitHub` refuses a pull request comment without `pull-requests: write`, and refuses to re-run a workflow run that is still going. It also found that removing the pushback label refreshed nothing, and that the landing pull request's fingerprint went stale with each merge. The in-memory acceptance world enforces neither `GitHub` rule, so the local build passed.

## Decision

The `record` job takes `pull-requests: write`, the narrowest scope `GitHub` accepts for that comment. The refresh waits for a running gate and then re-runs it, rather than skipping it, because a run that started before the event may have read the old state. Keeping the landing fingerprint current is left to the feature skill, not automated, because the fingerprint attests what its author saw.

## Consequences

- The `record` token can now write to pull requests. The job still writes only issue states and comments, and still never runs on a fork's code (Q3).
- A `refresh` job can take up to five minutes while a gate run finishes.
- Target repositories get the fixes only once a new installer tag is pinned. Acceptance then reruns against it.

AI-Fingerprint: sha256:b49250e30547

🤖 Generated with [Claude Code](https://claude.com/claude-code)
