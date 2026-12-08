---
date: 2026-12-08
slug: docs-integration-branches-analyst-behaviours-88
title: "docs(integration-branches): analyst behaviours (#88)"
summary: "The behaviours set these rules. A trunk feature can move to a project branch between phases, including after its build, and the move says what is already on `main`. A project feature never moves back."
kind: product
status: accepted
sequence: 2026-12-08T20:52:42.000Z
evidence: "https://github.com/jamiemitchellconsultants/pencils-down/pull/99; merge commit 8283d1f85f7db4f2a4ad65bc89bdba0d2094d050"
---

## Context

The vision for #88 lets a full-mode feature run on its own project branch, then land on `main` through one reviewed pull request after acceptance. It left open how a feature moves between trunk and a project branch, what the landing pull request checks, whether lite mode can use a project branch, and what happens where project branches cannot be protected.

## Decision

The behaviours set these rules. A trunk feature can move to a project branch between phases, including after its build, and the move says what is already on `main`. A project feature never moves back. Project branches are for full mode only. Where the `GitHub` plan cannot protect them, project features are refused. The landing pull request fails while any phase is unfinished or in pushback. It also fails when anything other than a sync or a decision-history proposal has merged into the project branch since acceptance, so what lands is what was accepted. Teammates' fixes merge into a project branch as they would into `main` on trunk. Syncing from `main` is described, never forced or scheduled. Project branches cannot be deleted, as `main` cannot, and an admin removes landed ones. Abandoning a feature is left to the team, because Pencils Down is supportive, not prescriptive.

## Consequences

The architect has to design a way to record a phase merge into a project branch, a landing check that is re-run when pushback is raised or the branch changes, and a ruleset in init-repo. A sync pull request that carries other changes after acceptance is an accepted gap: its reviewer is the safeguard. Landed project branches stay until an admin removes them. The branch name, ADR numbering across parallel branches, the landing merge method (which must keep the branch's commits) and where the repository's default is stored are passed to the architect.

---

AI-Fingerprint: sha256:d69a4f6fd770

🤖 Generated with [Claude Code](https://claude.com/claude-code)
