---
status: accepted
date: 2026-12-06
feature: 49
---

# 0003 — The catalog contract is published at version tags of this repository

Feature: docs/features/catalog-consult/

## Context

B40 needs a contract document and a JSON Schema at URLs that name the contract version and never change. B41 to B43 need a contract check a provider runs from its own CI with a pinned npx command, no network for the check itself and no change to Pencils Down (vision outcome 5). This repository is public. The installer is already run with npx from `github:` at a commit, and AGENTS.md already tags those commits (`installer-v<version>`) so a squash or rebase merge cannot orphan them. The `Plugin` folder may hold only Markdown, JSON and images, so the contract cannot live there with a script.

## Decision

- The contract lives in `installer/assets/catalog-contract/<version>/`: `contract.md`, `catalog-snapshot.schema.json` and `example-snapshot.json` (B45). Each version gets its own folder, and a published folder is never edited (0002 enforces this).
- The provider check is a new `bin` in `package.json`, `pencils-down-catalog-check`, at `installer/scripts/catalog-check.mjs`, which imports the check from `feature-catalog.mjs`.
- When a contract version merges, its commit on `main` is tagged twice: `catalog-contract-v<major>.<minor>.<patch>`, which never moves, and `catalog-contract-v<major>`, which moves to each later compatible version.
- The published URLs are GitHub URLs at the fixed tag: the rendered `contract.md` and the raw schema file. The schema's `$id` is its raw URL at that tag.
- Providers run `npx --yes --package=github:jamiemitchellconsultants/pencils-down#catalog-contract-v1 pencils-down-catalog-check <file>`. Pinning to the major tag picks up compatible improvements, which Q7 makes safe; a provider wanting exact repeatability pins the fixed tag.

## Consequences

- No new hosting: no change to the Pages workflow or the site.
- AGENTS.md gains a tagging rule for contract versions beside the installer rule, and the tags are pushed in the same release step.
- The contract version moves independently of the installer and plugin versions.
- A provider's CI needs network access to fetch the npx package, but the check itself reads only the local file.

## Alternatives considered

- **Publish on the GitHub Pages site.** Rejected: it gives cleaner URLs, but Pages serves Markdown unrendered, the workflow would need to copy files out of `installer/`, and a later deploy could overwrite a published version without any tag to show it.
- **Publish the check to the npm registry.** Rejected: this repository publishes nothing to npm today, and a registry account and release process are more than one command needs.
- **Only an immutable tag per version.** Rejected: providers would have to edit their CI for every compatible release.
