---
status: accepted
date: 2026-12-06
feature: 1
---

# 0002 — Send the morning report through the managed email API

Feature: docs/features/fixture-report/

## Context

This departs from the baseline Fixed line for outgoing email ("sent through the office SMTP relay"), because catalog entry ACC-MS-PROH (prohibited, https://catalog.example.test/rev-1/entries/ACC-MS-PROH at rev-1) rules out an unauthenticated SMTP relay, and a prohibited entry outranks the baseline.

## Decision

Send the morning report through the managed email API (ACC-MS-PREF, preferred). Suggested: update docs/architecture-baseline.md so its outgoing email line no longer names the relay.

## Consequences

The nightly job needs credentials for the email API, kept in the managed vault. The Messaging design authority (messaging@catalog.example.test) is the right reviewer for this change.

## Alternatives considered

- The office SMTP relay, as the baseline says: rejected, because the catalog prohibits it.
