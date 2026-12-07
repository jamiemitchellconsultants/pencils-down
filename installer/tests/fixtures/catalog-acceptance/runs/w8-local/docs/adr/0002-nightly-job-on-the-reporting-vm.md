---
status: accepted
date: 2026-12-06
feature: 1
---

# 0002 — Run the nightly job from cron on the reporting virtual machine

Feature: docs/features/fixture-report/

## Context

This departs from the baseline Fixed line for hosting ("one small container service"). The vision states that the nightly job runs as a cron entry on the existing reporting virtual machine, as the current scripts do.

## Decision

Run the nightly job from cron on the existing reporting virtual machine; the report site stays a container service.

## Consequences

The job keeps the machine's existing access to the partner database link and the file server.

## Alternatives considered

- Running the job inside the container service: rejected, because the vision keeps it where the current scripts run.
