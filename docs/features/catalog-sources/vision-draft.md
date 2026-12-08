# Vision draft: other catalog sources

Input for the feature-po skill on #56. A starting draft for the product owner to steer, not an accepted vision: the vision itself is `01-vision.md`, which the PO phase generates.

## Depends on

#49 (Catalog consult) goes first, and this feature is best started once #49 has been used with a real catalog, so that what it adds is driven by that use. #49 delivers the catalog contract, the repo's catalog config, reading a published contract snapshot, and the consult step in `feature-architect`. This feature adds further ways to reach a catalog and carries the guidance into later phases; it does not repeat #49, and it keeps #49's config and snapshot working unchanged.

## Problem

#49 lets feature-architect consult a catalog that publishes a contract snapshot file. Many catalogs will not: some sit behind a provider's own command line or HTTP API, some are reachable as MCP tools, and some speak their own vocabulary (a technology radar's Adopt and Hold, a TIME model's Invest and Eliminate) with no adapter. #49 also uses the catalog only in the architect phase, so the guidance an architect followed is lost by the time a developer plans the work, and nothing checks later that departures were recorded.

## Users

- **Repos whose organisation runs a catalog that cannot publish a snapshot**, or will not write an adapter.
- **Catalog providers** who would rather expose a live service than a static file.
- **Developers** planning a feature, who should apply the considerations attached to the guidance the architect followed.
- **Reviewers**, who want a check that catalog departures carry ADRs and that cited guidance has not since changed.
- **Product owners**, who may want catalog guidance when weighing build-or-buy choices.

## Outcomes and measures

1. **More catalogs can be consulted.** Measure: a repo can consult a catalog through a provider's command, an HTTP API or MCP, each shown working with a test provider.
2. **A catalog with its own words works without an adapter.** Measure: a repo maps a provider's strength words to the canonical scale in its config, and the consult behaves as if the provider used the canonical words.
3. **Guidance carries through to the plan.** Measure: the developer's detailed plan lists the agent considerations of every followed entry against the tasks that use them.
4. **Departures are checked.** Measure: feature-analyze reports a configured catalog that was not consulted, a departure from a cited entry with no ADR, and a cited entry whose strength has changed since.
5. **Existing #49 setups keep working.** Measure: a #49 config and snapshot work unchanged.

## Scope

- Further ways to reach a catalog: a provider's command, HTTP, and MCP (never the only way, since Pencils Down supports several coding agents).
- A repo-side map from a provider's strength words to the canonical ones.
- Search for a need in plain words, and "who should I ask" for a need with no entry, as additive contract versions.
- feature-analyze findings, feature-dev carrying agent considerations into plans, and feature-po citing catalog entries in research.
- An init-repo option to set up the catalog config.

## Out of scope

- Anything that makes a catalog mandatory, or blocks a phase on it.
- Provider names, URLs or vocabulary in what Pencils Down ships.
- Breaking changes to the #49 contract.

## Research

- Design doc, "Optional architecture catalog consult for pencils-down": https://claude.ai/artifact/H5x7Bwjr5sgWCCZj5qpJK6 (bindings table, other-skill changes, delivery slices).
- The reference provider is [architecture-catalog-template](https://github.com/jamiemitchellconsultants/architecture-catalog-template), a public GitHub template that publishes a sample catalog. Every release carries a `catalog-snapshot.json` asset, so the example `.pencils-down/catalog.json` source is `{ "githubRelease": { "repo": "jamiemitchellconsultants/architecture-catalog-template", "asset": "catalog-snapshot.json" } }`, with no token. Its content is invented, so it shows a consult working, not guidance to follow. An organisation starts its own catalog from the template and points the source at its own repository.
- The template has a parked agent-access feature ([#9](https://github.com/jamiemitchellconsultants/architecture-catalog-template/issues/9)) that an MCP binding could pair with.

## In the PO's own words (so far)

> split the pencils-down into 2 features: 1 minimum generalisation but only deliver necessary to work with architecture-catalog. 2 other sources
