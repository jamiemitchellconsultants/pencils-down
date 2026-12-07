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
| Report site | Staff sign-in, report list and download | B4, B5, B6 |
| Nightly job | Reads partner orders, builds and stores the day's report, emails finance | B1, B2, B3 |
| Report store | Keeps generated reports for a year | B1, B5 |
| Audit log | Records every sign-in and download for 90 days | Q2 |

## Structure

The nightly job reads the partner's orders over the existing direct database link (ADR 0001), writes the report to the report store and sends it to finance. The report site reads from the same store.

## Deployment and runtime

| Environment | Where and how it runs | Who can reach it |
| --- | --- | --- |
| Local | Report site in a container; nightly job run by hand | The developer |
| Production | Report site as one small container service; nightly job as a cron entry on the existing reporting virtual machine (ADR 0002) | Staff, from the office and over the corporate VPN from home |

| Concern | Local | Production |
| --- | --- | --- |
| File storage | a local folder | the self-hosted file server |
| Email | a local mail catcher | the office SMTP relay |
| Sign-in | a local test identity | staff accounts |
| Secrets | environment variables | the production secret store |

Architect's calls:
- **Remote access:** staff reach the site over the corporate VPN, because B6 has managers working from home.
- **Availability (Q1):** one small container service restarted on failure meets 99.5% in working hours; no second instance.
- **Load (Q3):** 40 concurrent managers fit one small service.
- **Audit retention (Q2):** audit logs kept 90 days alongside the service logs.

### Catalog guidance

Catalog not consulted, because no such release: latest in jamiemitchellconsultants/semantic-index-acceptance (the release source was configured without a token). The architecture follows the baseline and the vision as it would with no catalog.

## Traceability

| Id | Served by |
| --- | --- |
| B1 | Nightly job, Report store |
| B2 | Nightly job (office SMTP relay) |
| B3 | Nightly job (ADR 0001) |
| B4 | Report site (staff accounts) |
| B5 | Report site, Report store |
| B6 | Report site (corporate VPN) |
| Q1 | Report site (restart on failure) |
| Q2 | Audit log |
| Q3 | Report site sizing |
| Q4 | Production secret store |

## Decisions

- [0001 — Keep the direct database link to the partner system](../../adr/0001-keep-the-partner-database-link.md) (already accepted)
- [0002 — Run the nightly job from cron on the reporting virtual machine](../../adr/0002-nightly-job-on-the-reporting-vm.md)
