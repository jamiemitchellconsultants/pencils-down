---
date: 2026-12-09
slug: integration-branches-user-phase-runbook-user-guide-acceptance
title: "Integration branches: user phase (runbook, user guide, acceptance)"
summary: "Acceptance runs one scenario in two worlds. The local build uses an in-memory `GitHub` with the working tree's kit. The deployed run uses a disposable public test repository with the published installer."
kind: product
status: accepted
sequence: 2026-12-09T13:52:14.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/113; merge commit 35dc4c0fb2d2f63f160635b656223d3e8160fe59"
---

## Context

Integration branches had to be accepted end to end. The test feature had to run on a project branch through every phase, reopen acceptance, and land, with a trunk feature running beside it and the Q2, Q4 and Q5 timings measured. The in-memory world could not show how `GitHub` enforces token permissions or refuses re-runs.

## Decision

Acceptance runs one scenario in two worlds. The local build uses an in-memory `GitHub` with the working tree's kit. The deployed run uses a disposable public test repository with the published installer. The first deployed run found four faults, so acceptance stopped and they went back to the build as pushback. The fixes were then released as 1.2.1 and accepted in a full deployed rerun, rather than documented as workarounds.

## Consequences

- CI runs the acceptance scenario on every pull request through the local world. A deployed rerun needs only `INTEGRATION_ACCEPTANCE=deployed`, a test repository and its clone.
- The runbook and user guide describe 1.2.1. Repositories still on 1.2.0 have F1 to F4 until they refresh their kit.
- Feature #88's parent issue closes once this merges and status reports every phase done.

AI-Fingerprint: sha256:6f25da106897

🤖 Generated with [Claude Code](https://claude.com/claude-code)
