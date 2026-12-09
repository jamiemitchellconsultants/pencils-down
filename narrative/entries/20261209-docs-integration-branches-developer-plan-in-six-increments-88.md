---
date: 2026-12-09
slug: docs-integration-branches-developer-plan-in-six-increments-88
title: "docs(integration-branches): developer plan in six increments (#88)"
summary: "Build integration branches in six increments. The first is a walking skeleton: a recorded baseline of trunk behaviour, which every later task must leave unchanged (Q1), plus a protected project branch that `start --project` creates."
kind: product
status: accepted
sequence: 2026-12-09T03:58:07.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/105; merge commit b2eb4f9c02a4984e4197e0b135aa7e08f93192ff"
---

## Context

The architecture for project branches (ADRs 0005 to 0010) was merged and amended after analysis. The developer's plan step had to turn it into increments that each leave the kit buildable and tested, and into tasks a small local model can execute without re-deciding anything.

## Decision

Build integration branches in six increments. The first is a walking skeleton: a recorded baseline of trunk behaviour, which every later task must leave unchanged (Q1), plus a protected project branch that `start --project` creates. Then come phases on the project branch, acceptance and landing, choosing and moving, syncing, and the P2 recovery behaviours. The detailed plan carries exact replacements and complete tests, proved by building it and then replaying the written plan on a fresh copy of `main`.

## Consequences

- The build can stop safely after any increment. Target repositories get nothing until the init-repo pin moves after the build.
- The trunk golden file freezes today's trunk behaviour. A later change that alters trunk output must update it deliberately, in review.
- The `record` job reads pull requests as well as writing to issues, and `refresh-landing` joins the command set. Both are flagged for the reviewer, against the architecture's wording.
- The plan's steps are exact text replacements. A change to `main` in the same files before the build starts may need the plan regenerated.

AI-Fingerprint: sha256:a9a4596d7fc2

🤖 Generated with [Claude Code](https://claude.com/claude-code)
