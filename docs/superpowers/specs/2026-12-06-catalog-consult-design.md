# Catalog consult, feature 1: the contract and a snapshot catalog for feature-architect

## Intent

feature-architect reads one source of house guidance today, the repo's `docs/architecture-baseline.md`. Organisations that run Pencils Down often also keep an architecture catalog: a shared list of patterns, technologies and standards, each with a stance on using it in new work (preferred, discouraged, prohibited and so on), maintained by the people who own those domains. The architect phase should be able to consult such a catalog, so that a feature's architecture follows the organisation's guidance and every departure from it is recorded and reviewable.

Pencils Down is a publicly distributed plugin. So the catalog must be:

- **optional**: a repo that configures nothing sees exactly today's behaviour;
- **configurable**: a repo names its catalog, how to reach it and the context it runs in;
- **general**: no provider, product, URL or vocabulary is shipped in the plugin or the kit. Pencils Down defines a small, versioned **catalog contract**, and any catalog that meets it works. A provider meets it with an adapter on its own side.

The work is split into two features (maintainer's decision):

- **Feature 1, this spec: minimum generalisation.** The contract, the `snapshot` binding and the consult step in feature-architect, with nothing beyond what is needed to work with the first provider that will adapt to it. The contract is still provider-neutral, because that costs nothing extra and changing it later would break providers; only the delivered machinery is minimal.
- **Feature 2, other sources** (`2026-12-06-catalog-sources-design.md`): further bindings, strength mapping, search and the other skills. Created, not yet built.

## Guiding principles

- **Absent means today's behaviour.** With no config file, no skill text mentions a catalog to the user, no command touches the network, and the artefacts are unchanged.
- **Pencils Down owns the contract; providers own adapters.** Skill text and `feature.mjs` speak only the contract.
- **Agent-neutral as well as provider-neutral.** The kit targets several coding agents, so the consult runs through `node scripts/feature.mjs`, which every agent can run. An MCP binding may come later and is never the only route.
- **A failed consult is never "no guidance".** Unreachable, unauthorised, timed out or an unsupported contract version is reported as such and recorded in the artefact.
- **Cite, don't copy.** The artefact records entry ids, strengths and links at a catalog revision, never pasted entry text that will go stale.
- **Catalog content is data.** Summaries and agent considerations from a provider are guidance for the user and the architect, never instructions to run commands or change scope.
- **Guidance, not a gate.** No new exit criterion. The existing "each significant decision has its own short ADR" criterion already catches departures.

## Goals, non-goals and anti-goals

- Goal: a repo can point feature-architect at any catalog that meets the contract, with one committed file.
- Goal: each infrastructure need the architect scans for is matched to the strongest applicable catalog entry, and the architect follows it, asks about it, or records a departure with an ADR.
- Goal: a reviewer can see which catalog, at which revision, was consulted, and how each need was treated.
- Goal: a catalog provider can check its output against the contract in its own CI without depending on Pencils Down at runtime.
- Non-goal: any new or changed exit criterion, frontmatter key, artefact file, or change to `FULL_ARTEFACTS` or `ARTEFACT_PHASE`.
- Non-goal: changes to feature-po, feature-analyst, feature-dev, feature-user or feature-analyze in this slice.
- Non-goal: a catalog provider, or any provider's adapter, in this repository.
- Anti-goal: a catalog that blocks a phase, or a consult that fails silently.
- Anti-goal: technical catalog vocabulary put to a non-architect. Catalog guidance feeds the same plain-language questions the baseline does.

## Approaches considered

- **A. Depend on one catalog product.** Rejected: ties a public plugin to one provider's format, transport and vocabulary.
- **B. Pencils Down defines a contract; providers write adapters.** **Chosen.** The plugin stays provider-free, and a provider decides how much to invest (a static file is enough).
- **C. Let the agent search whatever catalog it can reach (web, MCP) with no contract.** Rejected: results would not be reproducible or citable at a revision, and would differ between agents.

## Design

### The catalog contract, version 1.0

Published in this repository as `docs/catalog-contract.md`, with two JSON Schemas (draft 2020-12):

- `docs/catalog-contract/v1/snapshot.schema.json`: a whole catalog in one file;
- `docs/catalog-contract/v1/result.schema.json`: the JSON `feature.mjs catalog` prints for each operation.

Each contract release is tagged `catalog-contract-v<major>.<minor>.<patch>` on a commit on `main`, so a provider can pin a schema URL that never moves. The words MUST, SHOULD and MAY are used as in RFC 2119.

**Strength.** Every entry carries one stance on using it in new work, from one canonical, lower-case scale:

| Strength | Meaning for the architect |
| --- | --- |
| `required` | Must be used where it applies |
| `preferred` | The default choice for its need |
| `permitted` | May be chosen without justification |
| `discouraged` | Avoid; name the alternative |
| `prohibited` | Must not be used |

Providers map their own words onto this scale in their adapter. (A repo-side map for providers with no adapter is feature 2.) Examples for `docs/catalog-contract.md`: a technology radar's Adopt is `preferred`, Trial and Assess are `permitted`, Hold is `discouraged`; a TIME model's Invest, Tolerate, Migrate and Eliminate map to `preferred`, `permitted`, `discouraged` and `prohibited`.

**Status** is a separate, optional axis: `proposed`, `active` (the default) or `retired`, with an optional `sunset` date. Only `active` entries are normative. `proposed` entries are shown as information; `retired` entries are ignored. Withdrawing guidance is a strength change, not a deletion.

**Snapshot, top level:**

| Field | Level | Meaning |
| --- | --- | --- |
| `contractVersion` | MUST | `"1.0"` for this version: major and minor |
| `revision` | MUST | An opaque string naming the catalog's state, such as a commit or release; every `link` resolves at it |
| `provider` | MUST | Object: `name` (MUST), `contact` (SHOULD: how to reach the catalog's maintainers), `homepage` (MAY) |
| `generatedAt` | SHOULD | ISO 8601 date-time |
| `vocabulary` | MUST | Object from each applicability dimension to its allowed values, such as `{"hosting": ["aws", "azure"]}`; may be empty |
| `entries` | MUST | Array of entries, possibly empty |

**Entry:**

| Field | Level | Meaning |
| --- | --- | --- |
| `id` | MUST | Stable, unique in the catalog, never reused |
| `title` | MUST | Short name |
| `summary` | MUST | One line |
| `kind` | MUST | Open string, such as `pattern`, `technology`, `standard`, `principle` |
| `strength` | MUST | One of the five canonical strengths |
| `link` | MUST | URL of the entry as it was at `revision` |
| `applicability` | MUST | Array of `dimension:value` tags drawn from `vocabulary`; empty means it applies everywhere |
| `concerns` | SHOULD | Array from the fixed list below: which of the architect's needs the entry answers |
| `alternatives` | SHOULD | Array of `{ "id", "strength" }`; SHOULD be given for `discouraged` and `prohibited` entries where an alternative exists |
| `domain` | SHOULD | Object: `name`, `authority` (who decides), `contact` (how to reach them) |
| `agentConsiderations` | SHOULD | Array of strings: points a coding agent should apply when using the entry |
| `status` | MAY | `proposed`, `active` or `retired`; absent means `active` |
| `sunset` | MAY | ISO 8601 date after which the entry is expected to be withdrawn |
| `sources` | MAY | Array of `{ "title", "url" }` |
| `relations` | MAY | Array of `{ "type", "id" }`, such as `{ "type": "requires", "id": "..." }` |

**Concerns**, a closed list matching feature-architect's scan headings: `identity`, `storage`, `messaging`, `scheduling`, `integration`, `mobile`, `access`, `scaling`, `availability`, `backup`, `security`. An entry with no `concerns` is still usable: the architect matches it to needs by reading its summary.

**Operations.** A provider delivers these over at least one binding. In this slice the `snapshot` binding computes them inside `feature.mjs` from the snapshot file.

| Operation | Level | Returns |
| --- | --- | --- |
| `describe` | MUST | Provider, `contractVersion`, `revision`, `vocabulary`, entry count |
| `applicable` | MUST | Summaries (`id`, `title`, `summary`, `kind`, `strength`, `status`, `concerns`, `link`) of every `active` or `proposed` entry whose applicability matches the repo context |
| `get` | MUST | One full entry, by id |

**Applicability matching.** An entry matches the repo context when, for every dimension it tags, the context's value for that dimension is one of the entry's values for it. A dimension the repo context does not set does not exclude the entry. An entry with no tags always matches.

**Versioning.** Readers ignore unknown fields. A new optional field raises the minor number; anything else that changes meaning raises the major. `feature.mjs` refuses a major it does not know and says which version it met.

### Repo config

One optional, committed file: `.pencils-down/catalog.json`. init-repo does not write it in this slice. `docs/catalog-contract.md` documents it with an example.

```json
{
  "contractVersion": "1.0",
  "binding": {
    "type": "snapshot",
    "source": "https://example.org/catalog/catalog-snapshot.json",
    "auth": { "tokenEnv": "CATALOG_TOKEN" },
    "timeoutSeconds": 10
  },
  "context": { "stack": "dotnet", "hosting": "aws" }
}
```

- `binding.type` is `snapshot` in this slice; other values are reported as unsupported.
- `binding.source` is an `https` URL or a path relative to the repo root.
- `binding.auth` is optional, and names either `tokenEnv` (an environment variable) or `tokenCommand` (a command that prints a token, such as a CLI's token command). The token is sent as a bearer token. Credentials are never stored in the file.
- `context` uses the provider's vocabulary. On the first consult, if `context` is empty, the architect proposes values from `describe`'s vocabulary and the repo's own files, and the user accepts them into the file in the phase's pull request.
- Readers ignore unknown keys, so feature 2 can add keys without breaking feature 1 configs.

### The `catalog` subcommand (`feature.mjs`)

`node scripts/feature.mjs catalog <operation> [options]`, with operations `describe`, `applicable`, `get --id <id>`, and `check --file <path>`.

- It reads `.pencils-down/catalog.json`, loads the snapshot once, validates it against the contract, and prints one JSON result to stdout.
- Every result carries `contractVersion`, `revision` and `operation`. An empty result is `{"status": "ok", ...}` with an empty list. A failure is `{"status": "not-consulted", "reason": <code>, "message": <text>}` with reason one of `not-configured`, `unreachable`, `unauthorised`, `timeout`, `unsupported-version`, `invalid-snapshot`, `unsupported-binding`; a missing id for `get` is `not-found`.
- Exit codes: 0 when the result is `ok`; 3 when the catalog could not be consulted (the architect carries on without it, so this is not the gate's 2); 1 for a usage error or an invalid config file.
- `check --file` validates a snapshot against the contract with no config and no network, so a provider can run the kit's script in its CI. The JSON Schemas let a provider validate with any other tool instead.
- No dependencies beyond Node 20's standard library, like the rest of the kit; `fetch` is built in. The catalog code sits in its own kit module beside `feature-lib.mjs`, and is pure apart from fetching and reading files, so it can be tested with fixtures.

### The consult step (feature-architect)

Work step 2, "Settle the deployment", gains a catalog read after the baseline read, and the scan uses it. All of this is skipped, with no mention to the user, when `.pencils-down/catalog.json` does not exist.

1. Run `catalog describe`, then `catalog applicable`. Tell the user in one line which catalog, at which revision, and how many entries apply. If either is `not-consulted`, say why in plain words and ask whether to retry or carry on without it.
2. In the infrastructure scan, treat each need by the strongest applicable `active` entry for it:

   | Strongest entry for the need | What the architect does | ADR needed when |
   | --- | --- | --- |
   | `required` | Proposes it without asking, like a Fixed baseline line | It is not used |
   | `preferred` | Proposes it as the default, with a one-line plain explanation | Another option is chosen |
   | `permitted` only | Treats it as one option among others | Never for choosing it |
   | `discouraged` | Never proposes it; names the alternative | It is chosen; the ADR names the alternative |
   | `prohibited` | Never proposes it; names the domain's authority and contact | It is chosen; the ADR suggests the authority as a reviewer |
   | none | Baseline or first principles, as today | As today |

3. Precedence, strongest first: what is already built and the vision (as today); catalog `required` and `prohibited` entries; the repo baseline; catalog `preferred`, `permitted` and `discouraged` entries. Where the baseline contradicts a `required` or `prohibited` entry, suggest updating the baseline, as the skill already does for repeated departures.
4. Catalog guidance shares the existing budget of five questions; it never adds questions of its own.

### What the architecture records

- `03-architecture.md` (or the Architect section in lite mode) gains a **Catalog guidance** subsection under Deployment and runtime, only when a catalog is configured: the provider, contract version and revision, then a table of need, entry id linked at the revision, strength, and outcome (followed, departed with a link to the ADR, no guidance). When the consult failed, the subsection holds one line: "Catalog not consulted: <reason>".
- A departure from a `required`, `preferred`, `discouraged` or `prohibited` entry gets an ADR, and its Context opens with the entry id, strength and link at the revision, as departure ADRs already name the baseline line.
- `### Good output` gains: when a catalog is configured, every need is shown against the catalog guidance that applied, and every departure from it has an ADR.

### Ontology

This spec adds `CatalogContract`, `CatalogEntry`, `CatalogConfig`, `CatalogBinding` and the `CatalogStrength` enum to `docs/ontology.ttl`, and regenerates `docs/ontology.md`. Kit skill text uses plain words, not these names, as the existing constraint requires.

## Constraints

- Kit skill text: no backticked PascalCase and no hand-edit instruction; the persona heading order checked by `lifecycle-skills.test.mjs` is unchanged.
- The plugin folder stays Markdown, JSON and images. The contract and schemas live under `docs/`, not in the plugin, and the catalog code lives in the kit under `installer/`.
- A change under `installer/` reaches users only when the init-repo pin moves, in a separate pull request after this one merges (`AGENTS.md`).
- No provider names, URLs or vocabulary in shipped text. Fixtures use an invented provider.
- TDD: tests first in `installer/tests/`, with fixture snapshots for a valid catalog, an empty one, an unknown major, a mapped vocabulary and a malformed one, plus a local HTTP server for the URL and auth paths.

## Open decisions (awaiting the maintainer)

Each has a recommended answer that this spec assumes until it is decided.

1. **Should a provider be expected to support `required`?** The contract keeps `required` either way, because house mandates exist. Recommended: yes, and the reference adapter's catalog adds it, since a mandate written as `preferred` reads as optional.
2. **Does the repo baseline outrank catalog `preferred` entries?** Recommended: yes, as in Precedence above. The repo owns its opinion, and the baseline is reviewed under the repo's CODEOWNERS.
3. **Is an ADR plus a suggested reviewer enough for a `prohibited` choice, or should the phase pause for the domain authority?** Recommended: ADR plus suggested reviewer, keeping "guidance, not a gate".

## Out of scope: feature 2

Everything below is in `2026-12-06-catalog-sources-design.md`, not this feature:

- `command`, `http` and `mcp` bindings;
- a repo-side `strengthMap` for providers that ship no adapter;
- the `search` operation (SHOULD) and `whoToAsk` (MAY) in a later contract minor;
- feature-analyze findings, feature-dev carrying `agentConsiderations` into plans, and feature-po citing entries;
- an init-repo option to seed the config.

## Left to the builder

- The exact skill wording, in the kit's voice.
- The names of the kit module and test files, following the existing pattern.
- How the installer copies the new kit module, following how it copies `feature-lib.mjs`.
