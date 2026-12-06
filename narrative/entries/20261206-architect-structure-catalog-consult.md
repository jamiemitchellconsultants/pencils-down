---
date: 2026-12-06
slug: architect-structure-catalog-consult
title: "[Architect] Structure: Catalog consult"
summary: "- [0001](https://github.com/jamiemitchellconsultants/pencils-down/blob/feature/catalog-consult/architect/docs/adr/0001-catalog-consult-as-lifecycle-kit-scripts.md): the consult is `catalog consult`, `catalog get` and `catalog check`…"
kind: product
status: accepted
sequence: 2026-12-06T19:57:26.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/71; merge commit 2570f9a6113151e54f7b08567b8626df4185f40a"
---

## Context

The behaviours need a consult that runs under every supported coding agent with no MCP server, changes nothing when no `CatalogConfig` exists, uses one catalog revision per run although repos always point at the latest, and keeps a token away from every host but the configured one. Providers need a contract and a check at URLs that never change, runnable from their own CI. This repository has no runtime dependencies, its kit scripts are copied into target repos by `init-files.mjs`, and its installer is already run with npx at tagged commits. There is no architecture baseline here, so the deployment was settled from first principles.

## Decision

- [0001](https://github.com/jamiemitchellconsultants/pencils-down/blob/feature/catalog-consult/architect/docs/adr/0001-catalog-consult-as-lifecycle-kit-scripts.md): the consult is `catalog consult`, `catalog get` and `catalog check` subcommands of `feature.mjs`, backed by a pure rules module and a separate reader with injected `fetch`, with no npm dependencies. Each run reads the snapshot once and saves it to the temp folder.
- [0002](https://github.com/jamiemitchellconsultants/pencils-down/blob/feature/catalog-consult/architect/docs/adr/0002-snapshot-schema-defined-in-code.md): the snapshot schema is a JavaScript object in a small JSON Schema subset that the code interprets; the published schema file must equal it, and published versions are frozen by test.
- [0003](https://github.com/jamiemitchellconsultants/pencils-down/blob/feature/catalog-consult/architect/docs/adr/0003-catalog-contract-published-at-tags.md): the contract lives in `installer/assets/catalog-contract/<version>/`, is published at a fixed tag `catalog-contract-v1.0.0` and a moving tag `catalog-contract-v1`, and providers run `pencils-down-catalog-check` with npx at the moving tag.
- [0004](https://github.com/jamiemitchellconsultants/pencils-down/blob/feature/catalog-consult/architect/docs/adr/0004-github-release-source-via-releases-api.md): a `GitHub` release source is read through the releases API, and the script follows redirects itself so the token goes only to the API host.

Rejected: an MCP server, a validator dependency, a separately written schema, hosting on the Pages site or npm, and letting `fetch` follow redirects.

## Consequences

Target repos get the consult only when the init-repo pin moves, in the separate pull request AGENTS.md already requires. AGENTS.md gains a tagging rule for contract versions. The consult has no cache, so there is no offline consult. The kit now carries code that knows `GitHub`'s releases API. architecture-catalog's #54 can target `catalog-contract-v1` once it is tagged.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)

AI-Fingerprint: sha256:3112693658fa
