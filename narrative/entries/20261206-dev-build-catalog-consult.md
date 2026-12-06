---
date: 2026-12-06
slug: dev-build-catalog-consult
title: "[Dev] Build: Catalog consult"
summary: "- The build follows the plan exactly, with one addition from the increment 03 review: a `CatalogConfig` URL that carries credentials (`https://user:secret@...`) is refused, because the configured source is echoed into the consult output…"
kind: product
status: accepted
sequence: 2026-12-06T21:09:57.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/80; merge commit 4f711add33108434004a6a8fe0068a5b89d6716d"
---

## Context

The plan (PR #77) broke the feature into five increments, each replayed in simulation before it merged. The build followed it task by task, test first. A live check against architecture-catalog's private latest release (`index-a7c9806`) exercised the `GitHub` release path for real.

## Decision

- The build follows the plan exactly, with one addition from the increment 03 review: a `CatalogConfig` URL that carries credentials (`https://user:secret@...`) is refused, because the configured source is echoed into the consult output and the `CatalogGuidanceRecord` (B35).
- Increments 02 to 05 ran in one session at the feature owner's request, without a stop between them; each still ended with its tests green and a handoff on #49.

## Consequences

Target repos get the consult only after the init-repo pin moves, in a separate pull request. After this merges, tag the merge commit `catalog-contract-v1.0.0` and move `catalog-contract-v1` to it, as `AGENTS.md` now says. Side issue #79 tracks the context cost of the new skill section. Deferred minors are listed in the increment handoffs on #49.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)

AI-Fingerprint: sha256:23955a27f8f6
