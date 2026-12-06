---
date: 2026-12-06
slug: po-vision-catalog-consult
title: "[PO] Vision: Catalog consult"
summary: "Pencils Down owns a versioned, provider-neutral catalog contract. It has five strengths (required, preferred, permitted, discouraged and prohibited), the entry fields a consult needs, and the describe, applicable and get operations."
kind: product
status: accepted
sequence: 2026-12-06T09:57:28.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/64; merge commit d6748d7a6e11eec69a0e5ae3e1d903531d223366"
---

## Context

feature-architect takes house guidance only from the repo's architecture baseline, so a feature can ignore an organisation's architecture catalog without anyone noticing. Pencils Down is publicly distributed, so it cannot depend on any one organisation's catalog: support must be optional, configurable and general. The first provider, architecture-catalog, already publishes nearly everything a consult needs, but in its own format, and it has no Required strength yet. Its own feature, catalog contract snapshot, is waiting on a contract to publish to.

## Decision

Pencils Down owns a versioned, provider-neutral catalog contract. It has five strengths (required, preferred, permitted, discouraged and prohibited), the entry fields a consult needs, and the describe, applicable and get operations. This feature delivers only what architecture-catalog needs:
- one snapshot file at a URL or path, with an optional token;
- a hand-written repo config file;
- a contract check a provider can run;
- the consult step in feature-architect;
- a Catalog guidance record in the architecture.

The repo's baseline outranks a catalog entry that is only preferred. Choosing a prohibited entry needs an ADR that suggests the entry's domain authority as a reviewer, and the phase carries on: the catalog is guidance, not a gate.

Rejected: pausing the phase for the domain authority on a prohibited choice, because that adds a gate. Seeding the config through init-repo in this feature is deferred to #56, which keeps the installer unchanged here.

## Consequences

#49 goes first. #25 was trimmed to ranked recommendations and diagrams, and #56 holds other ways to reach a catalog, mapping a provider's strength words, init-repo seeding and the other skills. architecture-catalog's snapshot work depends on this feature publishing the contract and its schema. Left open for the analyst and architect:
- the contract's exact fields and its version;
- how an entry's applicability matches a repo's context, given that the provider's vocabulary is seeded only with workload type;
- whether entries need a field naming the architect's need they answer.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)

AI-Fingerprint: sha256:71a5d94b14fe
