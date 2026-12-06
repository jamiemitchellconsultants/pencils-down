---
feature: 49
slug: catalog-consult
phase: po
---

# Catalog consult vision

## Problem

feature-architect takes house guidance from one place: the repo's own `docs/architecture-baseline.md`. Many organisations also keep an architecture catalog. It is a shared list of patterns, technologies and standards, each with a stance on using it in new work (required, preferred, discouraged, prohibited), and the people who own those domains maintain it. Today a feature's architecture can ignore that guidance without anyone noticing, and a reviewer cannot tell whether anyone consulted it. Pencils Down is a publicly distributed plugin, so it cannot depend on one organisation's catalog: any catalog support has to be optional, configurable and general.

## Users

- **Feature owners without architecture skills**, who run feature-architect. They should end up with an architecture that follows their organisation's guidance, without needing to know that guidance themselves.
- **Reviewers and code owners**, who need to see which guidance applied and where a feature departed from it.
- **Catalog maintainers and domain authorities**, who want their guidance followed, and any departure from it visible and justified.
- **Catalog providers**, the teams or vendors who run a catalog and need a clear, stable target to publish to.
- **Pencils Down adopters who have no catalog**, for whom nothing should change.

## Outcomes and measures

1. **No change for repos without a catalog.** Measure: with no catalog configured, feature-architect's prompts, network use and artefacts are identical to today's. The existing tests passing unchanged shows this.
2. **One committed file points a repo at a catalog.** Measure: a repo that adds the config file gets the consult on its next architect phase, with no other setup.
3. **Guidance is followed, or the departure is recorded.** Measure: in a feature run against a catalog, the architecture shows, for every need with applicable guidance, either the entry it followed or the recorded reason for departing. That reason is an ADR where the departure is significant, and the repo's baseline where it outranks a preferred entry.
4. **Reviewers can see what was consulted.** Measure: the architecture records the catalog, its revision and each entry cited, with a link that resolves at that revision.
5. **A provider can meet the contract on its own.** Measure: the first provider, architecture-catalog, publishes a catalog that passes the contract check in its own CI, with no change to Pencils Down.

## Scope

- A small, versioned, provider-neutral **catalog contract** that Pencils Down owns. Providers adapt to it; Pencils Down never adapts to a provider. It sets:
  - one canonical strength scale (required, preferred, permitted, discouraged, prohibited);
  - the fields an entry must carry;
  - the operations a consult needs: describe the catalog, list the entries that apply to this repo, and get one entry.
- Only what the first provider needs: **one snapshot file** of the catalog, at a URL or a path, with an optional token for private hosting. Providers are expected to support `required`, and architecture-catalog is adding it.
- An optional repo config file, written by hand, naming the catalog and the repo's context (such as stack and hosting).
- A way for a provider to check its snapshot against the contract.
- The consult step in feature-architect. For each need, the strongest applicable entry decides what is proposed, what is asked, and what needs an ADR. Two rules are already decided:
  - the repo's baseline outranks a catalog entry that is only preferred, because the repo owns its opinion;
  - choosing a prohibited entry needs an ADR, which suggests the entry's domain authority as a reviewer. The phase carries on.
- A Catalog guidance record in the architecture, and a clear "catalog not consulted, because..." when the catalog cannot be reached.
- Guidance, not a gate: no new exit criterion.
- This feature goes first. Feature #25 (recommendations and diagrams) and feature #56 (other catalog sources) build on it.

## Out of scope

- Any other way to reach a catalog (a provider's command line, an HTTP API or MCP), mapping a provider's own strength words, and search. These belong to #56.
- An init-repo option to set up the catalog config. Seeding is wanted, but it belongs to #56.
- Changes to feature-po, feature-analyst, feature-dev, feature-user or feature-analyze. These also belong to #56.
- Ranked recommendations and architecture diagrams. These belong to #25.
- Any provider's adapter, or any provider name, URL or vocabulary in what Pencils Down ships. architecture-catalog's side, including its new `required` strength and the snapshot it publishes, is its own feature in its own repository.
- Blocking a phase on catalog guidance.

## Research

- **The earlier design already settles most of the contract.** It sets out the five-level scale with what each level means for the architect, plus the following:
  - entry fields, each marked MUST, SHOULD or MAY;
  - the describe, applicable and get operations;
  - four ways to reach a catalog, of which the snapshot is the lowest bar for a provider;
  - an order of precedence;
  - behaviour when the catalog is unreachable.

  It splits delivery into slices, and this feature is the first: the contract, the snapshot consult and the feature-architect step, tested against a fixture snapshot with no real provider. Its other open questions are answered in this vision. Source: [Optional architecture catalog consult for pencils-down](https://claude.ai/artifact/H5x7Bwjr5sgWCCZj5qpJK6).
- **architecture-catalog already publishes nearly everything a consult needs.** Its latest release, `index-a7c9806` (2026-12-06), carries `semantic-index.json`, with a format version and the catalog revision. Each entry has an id, a strength, applicability tags, domains (with authority and contact route) and a link to the entry at that revision. Its strengths are still Preferred, Permitted, Discouraged and Prohibited, so `required` has not landed. Its applicability vocabulary is seeded only with workload type, and its seed values are marked as illustrative. Sources: [semantic index format](https://github.com/jamiemitchellconsultants/architecture-catalog/blob/main/docs/semantic-index-format.md), [ADR 0004](https://github.com/jamiemitchellconsultants/architecture-catalog/blob/main/docs/adr/0004-semantic-index-format-and-publication.md), [applicability vocabulary](https://github.com/jamiemitchellconsultants/architecture-catalog/blob/main/catalog/applicability-vocabulary.yml).
- **The provider side is under way.** architecture-catalog's feature #54, Catalog contract snapshot, is in its product owner phase. It would:
  - publish a contract snapshot beside its index on every release, at the same revision;
  - validate the snapshot in CI against the schema Pencils Down publishes;
  - add a Required strength for house mandates such as Entra ID for sign-in to live applications.

  It depends on this feature publishing the contract and its schema. Sources: [its draft vision](https://github.com/jamiemitchellconsultants/architecture-catalog/blob/claude_james/beautiful-faraday-t7f0bd/docs/features/catalog-contract-snapshot/01-vision.md), [architecture-catalog PR #61](https://github.com/jamiemitchellconsultants/architecture-catalog/pull/61).
- **The five-level scale is general enough.**
  - The RFC 2119 requirement words map one to one onto it: MUST, SHOULD, MAY, SHOULD NOT and MUST NOT, which RFC 8174 limits to their upper-case forms.
  - The Thoughtworks Technology Radar's rings are Adopt, Trial, Assess and Caution (formerly Hold). They are maturity advice with no mandatory or prohibited ring, so they map onto preferred, permitted and discouraged.
  - The TIME model (Tolerate, Invest, Migrate, Eliminate) sorts existing applications by business value and technical fit rather than taking a stance on new work, so mapping it is loose. No primary Gartner source was found, and the vendor write-ups differ on Migrate and Eliminate.

  Mapping a provider's own words is left to #56. Sources: [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119), [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174), [Thoughtworks Radar FAQ](https://www.thoughtworks.com/radar/faq), [SAP LeanIX on the TIME model](https://www.leanix.net/en/wiki/ea/gartner-time-model), [Xebia on application portfolios](https://xebia.com/articles/how-to-assess-and-improve-the-quality-of-your-application-portfolio/).
- **Existing technology radar formats cannot meet the contract without an adapter.**

  | Format | How it is published | Gaps against the contract |
  | --- | --- | --- |
  | Zalando tech radar | A JavaScript config inside a page | No entry ids and no links |
  | Backstage Tech Radar | JSON with entry ids, links and a dated timeline, loaded from git or a custom API | No catalog revision, applicability or owning authority |
  | Thoughtworks Build Your Own Radar | CSV, JSON or a Google Sheet, with name, ring, quadrant, isNew and description | No ids and no links |

  None of them has a catalog revision, applicability to a repo's context, or an owning authority. The JSON forms do match "one snapshot file at a URL", which supports the snapshot as the first and lowest bar for providers. Sources: [Zalando tech radar](https://github.com/zalando/tech-radar), [Backstage Tech Radar plugin](https://github.com/backstage/community-plugins/tree/main/workspaces/tech-radar/plugins/tech-radar), [Build Your Own Radar](https://github.com/thoughtworks/build-your-own-radar).

## In the PO's own words

This section records what was said, not what was decided. The sections above it are the vision.

- How can I shape a feature in Pencils Down to consult the architecture catalogue? Pencils Down is a publicly deployed plug-in, a set of skills, so any dependency must be optional, configurable and general. Consider what a general architecture catalog developed by an independent provider might or must deliver in place of the architecture-catalog specified here.
- Split the Pencils Down work into two features: one, the minimum generalisation, delivering only what is needed to work with architecture-catalog; two, other sources.
- Create a feature to deliver this product owner vision (the draft `feature-catalog-consult-vision.md`).
- Trim feature 25 to remove the elements this feature, 49, covers. 49 will go first, before 25.
- The repo's own baseline should outrank a catalog's preferred entries (decided on the question "whose view should feature-architect follow?").
- An ADR with the domain authority suggested as a reviewer is enough when a prohibited entry is chosen (decided on the question "what should happen?").
- init-repo can seed it. There is work going into architecture-catalog (its catalog contract snapshot vision), and also a follow-up feature here, #56 (said on the question "should init-repo be able to write the catalog config file?").
