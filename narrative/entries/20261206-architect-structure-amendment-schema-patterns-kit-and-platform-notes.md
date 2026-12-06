---
date: 2026-12-06
slug: architect-structure-amendment-schema-patterns-kit-and-platform-notes
title: "[Architect] Structure amendment: schema patterns, kit and platform notes"
summary: "- The schema is a draft 2020-12 subset with no `format`, named in `$schema`. Links, sunset dates and the contract major are patterns, so every validator enforces what the check enforces."
kind: product
status: accepted
sequence: 2026-12-06T20:29:14.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/75; merge commit fc892ec84d5a7d3e1fa6c8433b57b06bff9b1993"
---

## Context

ADR 0002's schema subset used `format` "uri" and "date". JSON Schema validators treat `format` differently (most only annotate it, Ajv in strict mode refuses it, and `uri` allows http), so a provider validating with the schema alone could publish a snapshot the check rejects. Repos always use the latest release and reject a failing snapshot whole, so every repo would lose its guidance while the provider's CI was green. The architecture also did not say that a target repo needs a kit that includes the consult, or that Q6 is tested only on Linux.

## Decision

- The schema is a draft 2020-12 subset with no `format`, named in `$schema`. Links, sunset dates and the contract major are patterns, so every validator enforces what the check enforces. Impossible calendar dates such as 2026-02-30 are accepted and compared as text, so the check adds no rule beyond the cross-entry rules.
- "No other setup" holds for a repo whose kit is at or after the init-repo pin that includes the consult; an older repo re-applies the kit with `--skills-only` first. The user phase documents and checks this.
- Q6 is verified on Linux with Node 20 only; macOS, Windows and other agents are supported by design but not verified, and the user phase says so. No CI matrix is added.
- Providers run the check pinned to a contract major (the moving `catalog-contract-v1` tag), so B41's "pinned" means pinned to a major (feature-analyze finding 2, second run).
- B48's fit-partial mark is produced by the catalog core and weighed and recorded by the skill step; the record gains a sunset column.

Rejected: keeping `format` with format assertion declared (validator support varies and `uri` cannot say https only), keeping `format` and asking providers to also run the check (a schema-only provider would still pass bad snapshots), and rejecting impossible dates in the check (a rule the schema could not express).

## Consequences

The contract's published schema is enforceable by any draft 2020-12 validator, which architecture-catalog's #54 can rely on. Two limits are now explicit for the user phase: older repos need a kit refresh, and only Linux is tested. B41 and U5 now say the provider's check is pinned to a contract major, matching ADR 0003's moving tag; U30 records that this behaviour wording was changed here at the feature owner's request, without reopening the analyst phase. In the same way, the behaviours' Terms list now matches the ontology for `CatalogSnapshot` and `RepoContext`, and B7 says the consult, not the contract, defines config keys (U31).

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)

AI-Fingerprint: sha256:36424404ce61
