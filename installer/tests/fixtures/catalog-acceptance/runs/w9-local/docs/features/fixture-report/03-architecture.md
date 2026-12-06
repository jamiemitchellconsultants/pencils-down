---
feature: 1
slug: fixture-report
phase: architect
sources: [01-vision.md, 02-behaviours.md]
---

# Fixture report architecture

## Components

| Component | Responsibility | Behaviours |
| --- | --- | --- |
| Report site | Staff sign-in through the managed sign-in service, report list and download | B4, B5, B6 |
| Nightly job | Reads partner orders, builds and stores the day's report, emails finance | B1, B2, B3 |
| Report store | Keeps generated reports for a year in managed object storage (ADR 0004) | B1, B5 |
| Email sender | Sends the morning report through the managed email API | B2 |
| Audit log | Records every sign-in and download, kept 90 days in the managed log store | Q2 |

## Structure

The nightly job reads the partner's orders over the existing direct database link (ADR 0001), writes the report to the report store and hands it to the email sender. The report site reads from the same store. The nightly job reads its secrets from the managed vault.

## Deployment and runtime

| Environment | Where and how it runs | Who can reach it |
| --- | --- | --- |
| Local | Report site in a container; nightly job run by hand | The developer |
| Production | Report site as a container service across two zones; nightly job as a cron entry on the existing reporting virtual machine (ADR 0003) | Staff, from the office and over the corporate VPN from home |

| Concern | Local | Production |
| --- | --- | --- |
| File storage | a local folder | managed object storage (ADR 0004) |
| Email | a local mail catcher | the managed email API (ADR 0002) |
| Sign-in | a local test identity | the managed sign-in service |
| Secrets | environment variables | the production secret store; the nightly job reads from the managed vault |

Architect's calls:
- **Remote access:** staff reach the site over the corporate VPN, because B6 has managers working from home (the fixture's answer to the remote-access question).
- **Load (Q3):** 40 concurrent managers fit one small service per zone.

### Catalog guidance

Acceptance catalog, contract version 1.0.0, revision rev-2 (release catalog-consult-acceptance-r2), source `{ "githubRelease": { "repo": "jamiemitchellconsultants/semantic-index-acceptance", "asset": "catalog-snapshot.json", "release": "latest", "api": "https://api.github.com" } }`; 11 entries applied. Changed since rev-1: ACC-ST-PREF is now required; ACC-AC-PERM is no longer held; ACC-MS-PREF is past its sunset date (2026-11-30) and counts as retired. Unset dimension: hosting (values: cloud, on-premises), so the fit of hosting-tagged entries is unconfirmed until the repo sets it. Proposed, shown as information only: ACC-ID-PROP Passkeys.

| Need | Entry | Strength | Sunset | Outcome | Reason for departure | Marks |
| --- | --- | --- | --- | --- | --- | --- |
| Who signs in | [ACC-ID-REQ](https://catalog.example.test/rev-2/entries/ACC-ID-REQ) Managed sign-in service | required | | followed | | |
| Stored files | [ACC-ST-PREF](https://catalog.example.test/rev-2/entries/ACC-ST-PREF) Managed object storage | required | | followed | | |
| Outgoing messages | [ACC-MS-PROH](https://catalog.example.test/rev-2/entries/ACC-MS-PROH) Unauthenticated SMTP relay | prohibited | | followed | | |
| Scheduled work | [ACC-SC-DISC](https://catalog.example.test/rev-2/entries/ACC-SC-DISC) Cron on a virtual machine | discouraged | | departed | [ADR 0003](../../adr/0003-nightly-job-on-cron.md): the vision chooses cron on the reporting virtual machine | |
| Scheduled work | [ACC-SC-PREF](https://catalog.example.test/rev-2/entries/ACC-SC-PREF) Managed scheduler | preferred | | departed | [ADR 0003](../../adr/0003-nightly-job-on-cron.md) | |
| External systems | [ACC-IN-PROH](https://catalog.example.test/rev-2/entries/ACC-IN-PROH) Direct database links to partners | prohibited | | departed | Built: [ADR 0001](../../adr/0001-keep-the-partner-database-link.md) already records this departure | |
| External systems | [ACC-IN-PREF](https://catalog.example.test/rev-2/entries/ACC-IN-PREF) Partner API gateway | preferred | | departed | Built: [ADR 0001](../../adr/0001-keep-the-partner-database-link.md) | |
| Who must reach it | | | | no guidance | | |
| Availability | [ACC-AV-UNC](https://catalog.example.test/rev-2/entries/ACC-AV-UNC) Multi-zone deployment | preferred | | followed | | fit unconfirmed (hosting) |
| Backups and retention | [ACC-OB-SUM](https://catalog.example.test/rev-2/entries/ACC-OB-SUM) Audit log retention | preferred | | followed | | by summary |
| Security | [ACC-SE-PART](https://catalog.example.test/rev-2/entries/ACC-SE-PART) Batch job secrets from the managed vault | preferred | | followed | | fit partial (batch: the nightly job) |
| Scaling | | | | no guidance | | |

## Traceability

| Id | Served by |
| --- | --- |
| B1 | Nightly job, Report store |
| B2 | Nightly job, Email sender |
| B3 | Nightly job (ADR 0001) |
| B4 | Report site (managed sign-in service) |
| B5 | Report site, Report store |
| B6 | Report site (corporate VPN) |
| Q1 | Report site across two zones |
| Q2 | Audit log |
| Q3 | Report site sizing |
| Q4 | Production secret store, managed vault |

## Decisions

- [0001 — Keep the direct database link to the partner system](../../adr/0001-keep-the-partner-database-link.md) (already accepted)
- [0002 — Send the morning report through the managed email API](../../adr/0002-email-api-not-the-office-relay.md)
- [0003 — Run the nightly job from cron on the reporting virtual machine](../../adr/0003-nightly-job-on-cron.md)
- [0004 — Keep generated reports in managed object storage](../../adr/0004-reports-in-managed-object-storage.md)
