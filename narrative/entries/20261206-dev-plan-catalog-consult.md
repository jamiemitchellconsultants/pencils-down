---
date: 2026-12-06
slug: dev-plan-catalog-consult
title: "[Dev] Plan: Catalog consult"
summary: "- Increments: 01 local consult skeleton (B1, B2, B3, B6, B10, B12, B32); 02 contract and check (B29 to B31, B33, B40 to B45); 03 remote sources (B4, B5, B28, B47); 04 guidance in the architect step (B11, B14 to B27, B34 to B39, B46); 05…"
kind: product
status: accepted
sequence: 2026-12-06T20:52:01.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/77; merge commit 6c9fc9a78ac9c5c9943d59310174a3e968f39d30"
---

## Context

The architecture fixes eight components but not the order of the work, the exact interfaces, or how the consult output meets Q3's 250 KB budget for 1,000 entries. The plan is meant for a smaller model to execute without re-deciding anything, so its code and tests must be right as written.

## Decision

- Increments: 01 local consult skeleton (B1, B2, B3, B6, B10, B12, B32); 02 contract and check (B29 to B31, B33, B40 to B45); 03 remote sources (B4, B5, B28, B47); 04 guidance in the architect step (B11, B14 to B27, B34 to B39, B46); 05 context reporting and refinements (B7 to B9, B13, B48). B31, B33 and B45 are P2 but sit in 02 because they are rules of the same check.
- `catalog consult` prints compact JSON, and summaries leave out fields that hold their default. A prototype measured the 1,000-entry fixture at 401 KB pretty-printed with every field, and 241 KB this way.
- `main` in `feature.mjs` takes an `io` dependency and returns a promise for the async `catalog` command only, so every existing command and test is unchanged.
- Before publishing, the whole feature was built in a scratch copy, and every task of the detailed plan was replayed in order on a copy of `main`: the full suite passed after each task (258 tests after Task 1, 369 after Task 21), and the finished skill text matched the prototype's.

Rejected: printing pretty JSON with every field, which breaks Q3; and making `main` async for every command, which would change every existing caller and test.

## Consequences

The build can be run task by task from the detailed plan by any agent. Once it merges, the contract tags and the init-repo pin move happen in follow-up steps listed at the end of the overview.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)

AI-Fingerprint: sha256:437b31dd126d
