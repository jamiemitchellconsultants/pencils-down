---
date: 2026-12-06
slug: analyst-behaviours-amendment-github-release-source
title: "[Analyst] Behaviours amendment: GitHub release source"
summary: "A `CatalogConfig` may name a `GitHub` release source: a repository, an asset name, the latest or a named release, and optionally a GitHub Enterprise API address."
kind: product
status: accepted
sequence: 2026-12-06T19:50:10.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/69; merge commit 0a6852c22a12f6d737fe7eca8cb23c20fd33c298"
---

## Context

The first provider, architecture-catalog, is a private `GitHub` repository that publishes its catalog as release assets, and repos always want the latest release. `GitHub` refuses a private "latest release" download URL even with a valid token (the architect got a 404), so the behaviours' two sources, a relative path and one https URL, could not reach it. The architect raised pushback rather than reinterpreting B4.

## Decision

A `CatalogConfig` may name a `GitHub` release source: a repository, an asset name, the latest or a named release, and optionally a GitHub Enterprise API address. The consult asks the releases API for the release, finds the asset by name and downloads it. The token goes only to the API host and is dropped on the redirect to the download host, which the architect confirmed serves the file without it.

The feature owner chose this over having architecture-catalog commit its latest snapshot to a fixed file, and over each repo keeping its own copy, which would lose "always latest". It stays within the vision: still one snapshot file with an optional token for private hosting, and `GitHub` is a host, not a catalog provider. A catalog's own query API stays in #56.

## Consequences

The consult carries code specific to `GitHub`'s releases API, with its own failures (no such release, no such asset). Nothing in the architecture traces to the changed items yet, because the architect phase stopped before writing it; it resumes once this merges and the pushback is cleared.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)

AI-Fingerprint: sha256:099932abfb44
