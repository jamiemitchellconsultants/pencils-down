---
date: 2026-12-08
slug: docs-features-vision-draft-for-integration-branches-88
title: "docs(features): vision draft for integration branches (#88)"
summary: "#88 adds an optional project-branch flow alongside the existing trunk flow, which stays the default."
kind: product
status: accepted
sequence: 2026-12-08T17:29:08.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/95; merge commit f2481fb91acf06cab1dee504048270d588ebbd52"
---

## Context

The feature lifecycle assumes every phase pull request merges straight into the default branch. Larger teams branch a project from `main`, merge work into that branch until it is complete, and only then merge it into `main`. The lifecycle cannot run that way: GitHub only honours a `Closes #<sub-issue>` reference when a pull request merges into the default branch, so a phase merged into a project branch leaves its sub-issue open and every later gate stays shut. feature-analyze, feature-architect, init-repo's branch protection and the fingerprint instructions also assume `main`. #88 was started to fix this, and the PO needed a draft to start from.

## Decision

#88 adds an optional project-branch flow alongside the existing trunk flow, which stays the default. The draft scope is recording a feature's base branch, closing a phase's sub-issue when its pull request merges into a non-default branch, persona skills that target the feature's base, syncing `main` into a project branch, a single reviewed landing pull request with a feature-gate rule, protection for project branches in init-repo, and the CI workflows working on project branches. Release and hotfix branches, and deploying a project branch, are out of scope.

## Consequences

feature-po on #88 starts from this draft and is free to steer it. Six questions are left open for the PO: one or several features per project branch, the branch name (it cannot be `feature/<slug>`, because phase branches already sit under that name), ADR numbering across parallel branches, when Narrative entries are written, how the project lands, and where acceptance runs. Trunk users must see no change, which constrains every part of the design.

---

AI-Fingerprint: sha256:5b7cec4b4f22

🤖 Generated with [Claude Code](https://claude.com/claude-code)
