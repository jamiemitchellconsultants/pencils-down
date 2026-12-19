# Pencils Down service registry contract 1.0.0

A service team describes the services its repo offers in a service description. A registry collects those descriptions and publishes them as one registry snapshot. Pencils Down reads a snapshot that meets this contract while a feature is worked on. Pencils Down owns the contract. It names no organisation and no registry.

- Schemas: [service-description.schema.json](service-description.schema.json) and [registry-snapshot.schema.json](registry-snapshot.schema.json), in JSON Schema draft 2020-12 with no `format` keywords. Each schema holds only the rules whose breach is an error, so any draft 2020-12 validator passes and fails exactly what the check passes and fails.
- Examples: [example-description.json](example-description.json) and [example-snapshot.json](example-snapshot.json). They cover every status and every interface type, and pass the check with no warnings.

## Field levels

Levels are guidance. Only the errors listed under "The check" fail a file. A missing Must or Should field, a field of the wrong shape, a value off a list and a field this contract does not define are warnings: the file still passes, and a reader still uses it.

## The service description

`.pencils-down/services.json` in a service repo, kept beside the code and committed by the service team.

| Field | Level | Meaning |
| --- | --- | --- |
| contractVersion | Must, checked | The contract version the file meets, such as 1.0.0. |
| services | Must, checked | The services this repo offers, one object each. |

## Service fields

| Field | Level | Meaning |
| --- | --- | --- |
| id | Must, checked | Stable, never reused, and unique in the file. |
| name | Must | The service's name. |
| purpose | Must | One line on what it is for. |
| capabilities | Must | What it does, in plain words, as a list of text. |
| status | Must | One of proposed, live or deprecated. |
| owner | Must | An object: `team`, the owning team, and `contact`, how to reach it. |
| accessRequest | Must | How to request access. |
| interface | Must | An object: `type`, one of openapi, asyncapi, graphql, grpc or other, and `spec`, the path of the interface spec in the repo. |
| callers | Should | Who may call it. |
| dataClassification | Should | The classification of the data it handles, in the organisation's own terms. |
| localRun | Should | How to run against it locally, such as a sandbox or a mock. |
| replacement | Should, when deprecated | The id of the service that replaces it. |
| endDate | Should, when deprecated | When it stops, as YYYY-MM-DD. |
| agentNotes | May | Notes for coding agents, such as paging, retries and idempotency. |
| entities | May | The business entities it owns, as a list of text. |

A description never repeats what the interface spec already says: the interface version, the sign-in method and scopes, the server addresses and the deprecated operations. A reader takes those from the spec.

## The registry snapshot

One JSON file holding every service a registry collected, at one revision.

| Field | Level | Meaning |
| --- | --- | --- |
| contractVersion | Must, checked | The contract version the snapshot meets. |
| name | Must, checked | The registry's name. |
| revision | Must, checked | The revision this snapshot holds. |
| contact | Should | How to reach the registry's maintainers, for example to report a broken snapshot. |
| services | Must, checked | Every collected service, with the service fields above and the fields below. |

Each service in a snapshot also carries:

| Field | Level | Meaning |
| --- | --- | --- |
| repo | Must | The https URL of the repo the service's description came from. |
| interfaceVersion | Should | The interface version as read from the spec, or null when the spec gives none. |
| specLink | Must | An absolute https URL that resolves to the spec as it was at this revision. |
| stale | May | An object with `lastGood`, YYYY-MM-DD, when the registry kept an older description because the newest one was broken. |

### Writing spec links a private reader can follow

A reader sends its credentials only to the host it reads the snapshot from, and never to a host a redirect points at. A spec in a private repo can be read only when its link is on that same host. For a snapshot attached to a GitHub release, use the contents API URL at a commit, for example `https://api.github.com/repos/<owner>/<repo>/contents/<path>?ref=<commit>`, which returns the file's text with the `application/vnd.github.raw` media type. A spec in a public repo may be linked anywhere, at a fixed commit.

### Limits

A reader consults a snapshot of at most 1,000 services and 5 MB. The check warns about a snapshot over either limit.

## The check

Run it in the service repo's or the registry's own CI:

```
npx --yes --package=github:jamiemitchellconsultants/pencils-down#service-registry-contract-v1 pencils-down-service-registry-check description .pencils-down/services.json
npx --yes --package=github:jamiemitchellconsultants/pencils-down#service-registry-contract-v1 pencils-down-service-registry-check snapshot <snapshot.json>
```

- **Exit 0:** the file passes. Each warning is listed by service id and field.
- **Exit 2:** the file has errors, each listed by service id and field. The errors are: a contract major the check does not support, a snapshot with no name or revision, a service with no id, and an id used by more than one service.
- **Exit 1:** the file cannot be read, is not JSON, or the arguments are wrong.

The check reads only the file it is given and makes no network request. Fetching the package with npx needs network access.

## Versions

The contract follows semantic versioning. A reader ignores fields it does not know. A breaking change raises the major number, and a reader refuses a major it does not support. A file that passes the check for 1.x passes for every later 1.y.

Each version is published at a fixed tag, `service-registry-contract-v1.0.0` for this one, which never moves. The tag `service-registry-contract-v1` moves to each later compatible version, so CI pinned to it picks up improvements; pin the fixed tag for exact repeatability.
