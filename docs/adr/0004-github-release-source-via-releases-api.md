---
status: accepted
date: 2026-12-06
feature: 49
---

# 0004 — A GitHub release source is read through the releases API

Feature: docs/features/catalog-consult/

## Context

B47 lets a `CatalogConfig` name a snapshot attached to a `GitHub` release: a repository, an asset name, the latest or a named release, and optionally a GitHub Enterprise API address. The first provider's repository is private. The architect found that `GitHub` answers a private "latest release" download URL with 404 even with a valid token, while the releases API with the same token works. Its asset download redirects to a signed URL on another host, which serves the file with no token. B5 and Q4 require the token to go only to the configured host and never to a redirect target.

## Decision

`feature-catalog-fetch.mjs` reads a release source in two steps, both inside the one 30-second limit (Q2):

1. `GET <api>/repos/<owner>/<name>/releases/latest` (or `/releases/tags/<tag>` for a named release) with `Accept: application/vnd.github+json`, the token as a bearer header when one is configured, and a fixed user agent naming Pencils Down. A 404 for the release is reported as "no such release". The asset is found by exact name in the response; if it is missing, the reason is "no such asset", listing the names that exist.
2. `GET` the asset's API `url` with `Accept: application/octet-stream` and `redirect: "manual"`. The script follows up to five redirects itself, and sends the token only while the request host equals the configured API host. The body is read with the 5 MB cap (Q3).

The release's tag is returned with the snapshot, so the consult can show it and the record can name it (B35, B47). `<api>` defaults to `https://api.github.com` and must be https.

## Consequences

- The kit carries code that knows `GitHub`'s releases API. It names no catalog provider: `GitHub` is a host, as U25 records.
- Every redirect is followed by the script, not by `fetch`, so the token rule holds for any source, including plain https URLs.
- Unauthenticated API calls are rate-limited by `GitHub` (60 an hour per address); a public release consulted without a token is affected only in heavy use.
- Tests cover the two steps, the missing release and asset, and the dropped token with a fake `fetch`; the architect's manual check against the real API is the only live evidence until acceptance.

## Alternatives considered

- **The provider commits its latest snapshot to a fixed file** (a plain https URL to a raw file). Not chosen by the feature owner, who preferred to keep releases as the provider publishes them.
- **Use the `gh` command for the download.** Rejected: not every agent environment has `gh`, and the token rule would depend on another tool's redirect handling.
- **Let `fetch` follow redirects.** Rejected: B5 would then rest on the runtime's own rules for stripping headers on redirect, which a test with a fake `fetch` cannot exercise.
