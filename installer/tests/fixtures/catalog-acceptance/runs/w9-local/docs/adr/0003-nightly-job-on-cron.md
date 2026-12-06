---
status: accepted
date: 2026-12-06
feature: 1
---

# 0003 — Run the nightly job from cron on the reporting virtual machine

Feature: docs/features/fixture-report/

## Context

This departs from catalog entry ACC-SC-DISC (discouraged, https://catalog.example.test/rev-1/entries/ACC-SC-DISC at rev-1) and from ACC-SC-PREF (preferred, https://catalog.example.test/rev-1/entries/ACC-SC-PREF at rev-1), because the vision states that the nightly job runs as a cron entry on the existing reporting virtual machine. It also departs from the baseline Fixed hosting line ("one small container service").

## Decision

Run the nightly job from cron on the existing reporting virtual machine.

## Consequences

The job keeps the machine's existing access to the partner database link and the file server. Moving it to the managed scheduler later needs no change to the report site.

## Alternatives considered

- The managed scheduler (ACC-SC-PREF), which the catalog names as the alternative: not chosen, because the vision keeps the job where the current scripts run.
