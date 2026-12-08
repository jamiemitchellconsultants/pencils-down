---
date: 2026-12-08
slug: docs-catalog-sources-name-architecture-catalog-template-as-the-reference
title: "docs(catalog-sources): name architecture-catalog-template as the reference provider (#56)"
summary: "The draft names the template as the reference provider and its latest release as the example snapshot source."
kind: product
status: accepted
sequence: 2026-12-08T10:55:20.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/86; merge commit dab79894b0fb3af854c501fe3f6a377fd2b65ca0"
---

## Context

The toolkit that publishes architecture catalogs moved out of the private architecture-catalog repository into a public GitHub template, architecture-catalog-template, which publishes an invented sample catalog with a contract snapshot on every release. #56's draft still pointed at the private repository.

## Decision

The draft names the template as the reference provider and its latest release as the example snapshot source. Pencils Down itself still ships no provider name, URL or vocabulary, as the draft's Out of scope requires; the name lives in the feature's documents only.

## Consequences

Anyone trying #56's further sources has a public catalog to consult without a token. The sample's content is invented, so it demonstrates a consult and is not guidance. The issue body of #56 carries a copy of the draft; it can be brought in line once this merges.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)

AI-Fingerprint: sha256:249fbd59d4d9
