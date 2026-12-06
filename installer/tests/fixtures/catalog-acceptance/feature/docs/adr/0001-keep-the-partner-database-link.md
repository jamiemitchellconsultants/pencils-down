---
status: accepted
date: 2026-11-01
feature: 1
---

# 0001 — Keep the direct database link to the partner system

Feature: docs/features/earlier-feature/

## Context

This departs from catalog entry ACC-IN-PROH (prohibited, https://catalog.example.test/rev-1/entries/ACC-IN-PROH at rev-1). The partner system offers no API yet, and the reporting service already reads its orders through a direct database link.

## Decision

Keep the direct database link until the partner publishes an API.

## Consequences

The link stays read-only and is reviewed each quarter with the Integration design authority.

## Alternatives considered

- The partner API gateway (ACC-IN-PREF): not possible until the partner publishes an API.
