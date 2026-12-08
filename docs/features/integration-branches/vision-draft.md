# Vision draft: integration branches

Input for the feature-po skill on #88. A starting draft for the product owner to steer, not an accepted vision: the vision itself is `01-vision.md`, which the PO phase generates.

## Problem

The feature lifecycle assumes every phase pull request merges straight into the default branch. That works for one person or a small team. A larger team usually branches a project (or a large feature) from `main`, merges its work into that project branch until the whole thing is complete, and only then merges the project branch into `main`.

The lifecycle cannot run that way today:

- A phase is done when its sub-issue is closed, and the sub-issue is closed by the `Closes #<sub-issue>` reference in the phase pull request. GitHub only honours a closing reference when the pull request merges into the default branch. A phase pull request merged into a project branch leaves its sub-issue open, so every later gate stays shut.
- `persona-common.md` tells every persona to open its pull request against the default branch, for exactly that reason.
- feature-analyze reads artefacts from the default branch, and feature-architect reads earlier features' architecture and ADRs from it, so neither sees work that is on a project branch.
- init-repo protects only `main`, so a project branch can be pushed to directly, skip review, and skip the required checks.
- The fingerprint instructions compute the merge base against `origin/main`. Narrative, ontology lint and the build workflow fire on merges and pushes in ways that assume `main` is the only long-lived branch.

## Users

- **Teams of several developers** who need a project's work to stay off `main` until it is complete and accepted.
- **Leads and reviewers**, who review each phase into the project branch and then review the project once more as it lands on `main`.
- **Small teams and solo users**, who should see no change: merging phases straight into `main` stays the default.

## Outcomes and measures

1. **A feature can run against a project branch end to end.** Measure: a full-mode feature started against a project branch goes from the PO vision through user acceptance with every phase pull request merged into that branch, and each gate opens as its earlier phases merge.
2. **Landing is one reviewed step.** Measure: the project reaches `main` through a single landing pull request. feature-gate fails that pull request while any phase of a feature on the branch is open, unticked or in pushback.
3. **The project branch is as protected as `main`.** Measure: init-repo can set up protection for project branches (pull request required, code-owner approval, the required checks, no force-push), and a direct push to one is refused.
4. **The project branch can be kept current.** Measure: the feature skill describes how to bring `main` into a project branch, and the ontology and frontmatter checks still pass afterwards.
5. **Trunk users see no change.** Measure: a feature started without a project branch behaves exactly as it does today, and existing features carry on unchanged.

## Scope

- Recording a feature's base branch when it starts, and showing it in `status`.
- Closing a phase's sub-issue when its pull request merges into a branch other than the default one, so that a closed sub-issue still means the phase is done.
- Persona skills that open pull requests against the feature's base, and feature-analyze and feature-architect reading from it.
- Syncing `main` into a project branch, and the landing pull request from the project branch into `main`, in the feature skill.
- A feature-gate rule for the landing pull request.
- Protection for project branches in init-repo's GitHub settings, and a branch strategy option (trunk or integration) for init-repo.
- The fingerprint, ontology lint, build and Narrative workflows working on project branches.

## Out of scope

- Changing the trunk flow, or making project branches the default.
- Release branches, hotfix branches or any other branching model.
- Deploying a project branch to an environment, beyond saying where acceptance runs.

## Open questions for the PO

- **One feature or several per project branch?** One is simpler. Several matches how large projects usually work.
- **Branch name.** It cannot be `feature/<slug>`: git refuses a branch whose name is also the folder of other branches, and phase branches are already `feature/<slug>/<phase>`. `project/<name>` is the likely choice.
- **ADR numbers.** Two project branches can each take the next ADR number. The options are to renumber when landing, to put the feature's slug in ADR file names, or to reserve numbers on `main`.
- **Narrative.** Should entries be written as each phase merges into the project branch (and carried to `main` when it lands), or once, for the landing pull request?
- **How the project lands.** A merge commit keeps each task's commit and the narrative fragments. A squash loses them.
- **Where acceptance runs.** It could run in an environment deployed from the project branch, or only after landing.

## Research

The main-branch assumptions found in the lifecycle kit, by file:

| Where | Assumption |
| --- | --- |
| `installer/assets/lifecycle/skills/feature/templates/persona-common.md` | Phase pull requests use the default branch as `base`, so that GitHub honours the closing reference. |
| `installer/assets/lifecycle/scripts/feature-lib.mjs` (`isDone`, `evaluateGate`) | A phase is done when its sub-issue is closed. |
| `installer/assets/lifecycle/skills/feature-analyze/SKILL.md` | Reads artefacts from the default branch once their pull request merges. |
| `installer/assets/lifecycle/skills/feature-architect/SKILL.md` | Reads earlier features' architecture and ADRs from what is merged, and numbers ADRs after the highest existing one. |
| `installer/assets/lifecycle/workflows/feature-gate.yml` | Checks out the pull request's base commit, so it works for any base once the kit is there. |
| `installer/scripts/apply-github-settings.sh` | Protects one branch, `main` by default. |
| `installer/assets/AGENTS.md.tmpl` | The fingerprint is computed against `origin/main`. Pushes to `main` are the only pushes the build and lint workflows check. |
| `.github/workflows/maintain-narrative.yml` | Fires on every merged pull request, whatever its base. |

## In the PO's own words (so far)

> the feature skills all seem to presume merges to main... works for a single user or small team.. but in a larger team... work happens on a project or feature branch from main  work is tehn carried out on branches from the project branch, merging back to the project branch until complete and only then merging to main.
