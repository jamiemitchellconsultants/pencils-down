# Pencils Down catalog contract 1.0.0

A catalog that meets this contract can be consulted by the Pencils Down feature-architect skill. Pencils Down owns the contract; a provider publishes a snapshot that meets it and runs the check below in its own CI. Nothing here names or assumes any particular provider.

- Schema: [catalog-snapshot.schema.json](catalog-snapshot.schema.json) (JSON Schema draft 2020-12, no `format` keywords, so any draft 2020-12 validator gives the same verdict as the check on everything the schema expresses).
- Example: [example-snapshot.json](example-snapshot.json), which passes the check with no warnings.

## The snapshot

One JSON file holding the whole catalog at one revision, served at an https URL, attached to a GitHub release, or kept at a path in the consulting repo.

| Field | Level | Meaning |
| --- | --- | --- |
| contractVersion | MUST | The contract version the snapshot meets, such as 1.0.0. A reader refuses a major version it does not support. |
| name | MUST | The catalog's name. |
| revision | MUST | The catalog revision this snapshot holds. Every entry link resolves at this revision. |
| contact | MAY | How to reach the catalog's maintainers, for example to report a broken snapshot. |
| vocabulary | MUST | The applicability vocabulary: each dimension with the list of its allowed values. |
| entries | MUST | The catalog entries, at most 1,000. The whole file is at most 5 MB. |

## Strength

Every entry carries one strength, its stance on using it in new work, from strongest to weakest:

| Strength | Meaning for the architect |
| --- | --- |
| required | Must be used where it applies. Outranks the repo's own architecture baseline. |
| preferred | The default choice for its need. The repo's baseline outranks it. |
| permitted | May be chosen without justification. |
| discouraged | Avoid it, and name the alternative. Choosing it needs an ADR. |
| prohibited | Must not be used. Choosing it needs an ADR that suggests the domain authority as a reviewer. |

## Entry fields

| Field | Level | Meaning |
| --- | --- | --- |
| id | MUST | Stable, and never reused. |
| title | MUST | The entry's name. |
| summary | MUST | One line. |
| kind | MUST | An open string, such as pattern, technology, standard or principle. |
| strength | MUST | One of the five strengths above, in lower case. |
| link | MUST | An absolute https URL that resolves to the entry as it was at the snapshot's revision. |
| applicability | MUST | Tags of the form dimension:value, from the vocabulary. An empty list means the entry applies everywhere. |
| concerns | SHOULD | Which of the architect's needs the entry answers: identity, storage, messaging, scheduling, integration, mobile, access, scaling, availability, backup, security, or other. Any other value fails the check. |
| alternatives | SHOULD | Ids of other entries in the snapshot. Expected for discouraged and prohibited entries where one exists. |
| domain | SHOULD | The owning domain: name, authority and contact. |
| agentConsiderations | SHOULD | Items a coding agent should apply when using the entry. |
| status | MAY | proposed, active or retired; active when absent. Only active entries guide the architect; proposed entries are shown as information. |
| sunset | MAY | A date as YYYY-MM-DD. On and after it, the entry counts as retired. |
| sources | MAY | Provenance, in any shape. |

Readers ignore fields they do not know, so a provider may carry its own fields beside these.

## How a repo matches an entry

A repo sets each dimension of its context to one value or a list of values. An entry applies when, for every dimension it is tagged with, at least one of the repo's values is one of the entry's values. A dimension the repo leaves unset does not exclude an entry; the architect is told the fit is unconfirmed.

## Operations

A consult needs three operations, which this version performs over the snapshot: describe (name, contract version, revision, vocabulary and contact), applicable (every entry that applies to a repo's context, as summaries) and get (one full entry).

## Versioning

The contract follows semantic versioning. A reader ignores fields it does not know, and a breaking change raises the major version. A snapshot that passes the check for 1.x still passes for every later 1.y.

## The check

Run it in CI on every snapshot you publish:

```sh
npx --yes --package=github:jamiemitchellconsultants/pencils-down#catalog-contract-v1 pencils-down-catalog-check catalog-snapshot.json
```

- Exit 0: the snapshot passes. Warnings list missing SHOULD fields by entry id and field.
- Exit 2: the snapshot fails. Every error is listed by entry id and field.
- Exit 1: the file could not be read or is not JSON.

The check reads only the file and needs no token. It adds two rules the schema cannot express: entry ids are unique, and every alternative names an entry the snapshot holds. A consult refuses a snapshot that fails the check as a whole, so a broken snapshot leaves every consulting repo with no guidance until it is fixed.

To pin an exact version instead, use the tag catalog-contract-v1.0.0.
