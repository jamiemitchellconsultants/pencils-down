---
date: 2026-12-08
slug: po-vision-integration-branches
title: "[PO] Vision: Integration branches"
summary: "A feature can run on its own project branch, end to end."
kind: product
status: accepted
sequence: 2026-12-08T17:40:08.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/97; merge commit 4d19c7ef5bab9a81d5b0a79188ebe16acf41ace7"
---

## Context

The feature lifecycle assumes every phase pull request merges into `main`. Larger teams keep a feature's work off `main` until it is complete and accepted, merging each step into a branch of its own. The lifecycle cannot run that way: GitHub ignores closing references on pull requests that merge into any branch other than the default one, so a phase merged into a project branch never closes its phase issue and the next gate stays shut. The skills also open pull requests against `main`, read earlier work from it, and protect only `main`.

## Decision

A feature can run on its own project branch, end to end. The product owner chose one feature per project branch (starting the feature creates the branch, and landing it finishes the feature), a choice made per feature when it starts with a repository default (so a team repository can still send a small fix straight to `main`), and acceptance on the project branch before a single reviewed landing pull request (rather than landing first and accepting afterwards, which would leave unaccepted work on `main`). Several features per branch, release and hotfix branches, how a repository deploys its project branch, and feature flags are out of scope. Trunk stays the default, and trunk features must not change.

## Consequences

Pencils Down has to record a phase's completion itself when its pull request merges into a project branch, because GitHub will not. Acceptance on the project branch means each repository's architecture must say how that branch is deployed for acceptance. Protection for project branches depends on rulesets, whose availability on private repositories by GitHub plan is not yet confirmed. Decision history entries for phases will reach `main` only when the feature lands, and their evidence stays reachable only if landing keeps the branch's history. Branch naming, ADR numbering across parallel branches and the landing merge method are passed to the architect.

---

AI-Fingerprint: sha256:c6301dce9c9a

🤖 Generated with [Claude Code](https://claude.com/claude-code)
