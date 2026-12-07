---
feature: 1
slug: fixture-report
phase: po
---

# Fixture report vision

## Problem

Branch managers rebuild the same sales report by hand every morning from partner orders.

## Users

- **Branch managers**, who sign in with their staff accounts to read and download the report.
- **Finance**, who receive the report by email each morning.

## Outcomes and measures

1. **The report is ready every morning.** Measure: a report for the previous day exists by 07:00 on 95% of days.
2. **Managers get it without rebuilding it.** Measure: managers stop building the report by hand within a month.

## Scope

- A nightly job builds the report from the partner's orders. It runs as a cron entry on the existing reporting virtual machine, as the current scripts do.
- Generated reports are stored and can be downloaded for a year.
- The report is emailed to finance each morning.
- Partner orders are read the way the reporting service reads them today.
- Managers reach the report from the office and from home.

## Out of scope

- Phones and offline use.
