---
date: 2026-12-06
slug: docs-features-vision-draft-for-other-catalog-sources-56
title: "docs(features): vision draft for other catalog sources (#56)"
summary: "#56 goes after #49 and is best started once #49 has been used with a real catalog, so that real use drives what it adds."
kind: product
status: accepted
sequence: 2026-12-06T10:00:25.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/63; merge commit 6ec6ec0e87299d35cfc3be35c12ffecc36a3824f"
---

## Context

The catalog work was split into two features: #49 (Catalog consult) delivers the minimum needed to work with architecture-catalog through a published snapshot, and a second feature covers every other way to reach a catalog and carries catalog guidance beyond the architect phase. #56 was created for that second feature, and the PO's draft needed a home in the repo for feature-po to start from.

## Decision

#56 goes after #49 and is best started once #49 has been used with a real catalog, so that real use drives what it adds. Its draft scope is command, HTTP and MCP bindings, a repo-side map from a provider's strength words to the canonical ones, search and "who should I ask" as additive contract versions, catalog use in feature-analyze, feature-dev and feature-po, and an init-repo option. The catalog stays optional, nothing provider-specific ships, and the #49 contract does not break.

## Consequences

feature-po on #56 starts from this draft rather than from nothing, and is free to steer it. #49's config and snapshot must keep working unchanged, which constrains every binding #56 adds.

---

AI-Fingerprint: sha256:e3388367d507

🤖 Generated with [Claude Code](https://claude.com/claude-code)
