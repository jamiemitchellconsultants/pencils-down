---
status: accepted
date: 2026-12-06
feature: 1
---

# 0004 — Keep generated reports in managed object storage

Feature: docs/features/fixture-report/

## Context

This departs from the baseline Fixed line for stored files ("generated files are kept on the self-hosted file server"), because catalog entry ACC-ST-PREF (required, https://catalog.example.test/rev-2/entries/ACC-ST-PREF at rev-2) is now required, and a required entry outranks the baseline. At rev-1 it was preferred, and the baseline was followed.

## Decision

Keep generated reports in managed object storage. Suggested: update docs/architecture-baseline.md so its stored files line names managed object storage.

## Consequences

The report site and the nightly job read and write reports through the object storage API instead of the file server share.

## Alternatives considered

- The self-hosted file server, as the baseline says: no longer allowed, because the catalog now requires managed object storage.
