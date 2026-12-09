# Integration branches Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a full-mode `Feature` run on its own `ProjectBranch`: every phase merges into it, acceptance happens on it, and the feature reaches the default branch through one checked `LandingPullRequest`, while trunk features behave exactly as before.

**Architecture:** Changes to the `LifecycleKit` and init-repo only. The parent issue's marker gains an optional `base=project/<slug>`. `feature.mjs` learns `start --project`, `move`, `record-merge`, `refresh-landing` and the base, landing, landed-branch and sync rules in `gate-pr`. A new `feature-project.yml` workflow records merges into `project/*` and keeps the landing check fresh. The persona skills read their base from `status`, and one repository ruleset protects every project branch. See ADRs 0005 to 0010.

**Tech Stack:** Node 20 ES modules with built-ins only; the `gh` CLI, REST endpoints only; bash for `apply-github-settings.sh`; GitHub Actions; `node:test`; Agent Skills `SKILL.md`.

**Spec:** `docs/features/integration-branches/01-vision.md`, `02-behaviours.md` (B1 to B39, Q1 to Q7), `03-architecture.md` (components C1 to C9) and `docs/adr/0005` to `0010`.

**This plan is code-free by design.** Per `AGENTS.md`, the detailed plan under `docs/detailed-implementations/integration-branches/` carries the interfaces, the code and the complete tests. The file paths, function names, command names and test names below are binding on it.

## Global Constraints

- No npm dependency, runtime or development; tests run with `node --test installer/tests/*.test.mjs` on Node 20.
- Every GitHub call goes through `feature-gh.mjs` as `gh api` against a REST endpoint; nothing uses GraphQL or `gh pr`/`gh issue` porcelain.
- A trunk feature's marker, commands, output and GitHub calls are unchanged. `installer/tests/fixtures/trunk-golden.json` is recorded in Task 1, before any change, and every later task must leave it passing (Q1).
- `pull_request_target` is never used. The `feature-project` workflow grants nothing at the top level, and each job names its own permissions (Q3).
- Nothing syncs, records or refreshes on a timer; every workflow is event-driven (B37).
- The lifecycle never merges or deletes a branch or a pull request.
- Supportive, not prescriptive: the only hard refusals are those the behaviours name (an existing branch, lite mode, no protection, moving back to trunk, a landed branch, and the landing rules). The merge-commit request is a warning (0009).
- Kit skill text uses no backticked PascalCase term at all, because target repos run their own ontology check over it.
- Every task in the detailed plan was simulated in order on a copy of `main`, and the whole suite passed after each one: 430 tests after Task 1, 579 after Task 22. The written plan was then replayed task by task on a fresh copy, with the same result.

## Review Focus

1. **A trunk feature that behaves differently.** Pinned by the 15 `trunk … is unchanged` tests against the golden file (Task 1), which record every fake gh call, reads included.
2. **A merge closing another feature's issue.** Pinned by `record-merge ignores another feature's issue and says so on the pull request` and `record-merge only closes issues of the feature on that branch` (Task 6).
3. **A fix merged in the minute between the user merge and the sub-issue's close.** Pinned by `a fix merged between the user merge and the sub-issue's close counts` (Task 10).
4. **A landing check that goes stale.** Pinned by `refresh runs after record whatever its result, and on its own for issues` and the `refresh-landing` tests (Task 14).
5. **A sync that fails because it brings other features' files.** Pinned by `gate-pr checks a sync's frontmatter only, each file against its own feature` (Task 20).
6. **Status offering to record a pushback sub-issue's old merge, which would close it.** Pinned by `status does not offer to record a pushback sub-issue's earlier merge` (Task 22).

## Increments

Increment 01 is the walking skeleton: there is no authentication or infrastructure to stand up, and `tests.yml` is the pipeline, so the skeleton is the trunk baseline plus a protected project branch that `start` creates. Increments 02 to 05 deliver the P1 behaviours by dependency, and increment 06 the P2 behaviours.

| Increment | Behaviours | Quality attributes to respect | Tasks |
| --- | --- | --- | --- |
| 01 — Walking skeleton: a protected project branch | B1, B2, B14, B30, B31, B32, B33 | Q1, Q6, Q7 | 1–5 |
| 02 — Phases on the project branch | B3, B4, B5, B6, B7, B8, B9, B11, B12, B13, B17, B39 | Q2, Q3, Q7 | 6–9 |
| 03 — Acceptance and landing | B22, B23, B24, B25, B26, B27, B28 | Q4, Q5 | 10–16 |
| 04 — Choosing and moving | B15, B16, B18, B19, B20, B21, B34 | Q1 | 17–19 |
| 05 — Keeping a project branch current | B35, B36, B37 | Q7 | 20 |
| 06 — Recovery and landed branches | B10, B29, B38 | Q2 | 21–22 |

B30 is P2 but sits in increment 01: it is the deletion rule of the same ruleset, and splitting the ruleset would leave project branches deletable. Task 4 builds `start`'s refusals for B21 and B34 because `start` is not safe without them; both behaviours are completed and counted in increment 04. B13 needs no code: `ProjectNarrative` already proposes against the merged pull request's base, and the user phase's acceptance run proves it.

## Increment 01 — Walking skeleton: a protected project branch (Tasks 1–5)

### Task 1: record trunk behaviour before anything changes

- Create `installer/tests/helpers/trunk-scenarios.mjs` (`SCENARIOS`, `runScenario`, `runAll`) with 14 trunk scenarios covering `start`, `status`, `gate`, `tick`, `handoff`, `pushback`, `clear-pushback` and `gate-pr`, recording every fake gh call in order.
- Create `installer/tests/helpers/record-trunk.mjs`, run it once to write `installer/tests/fixtures/trunk-golden.json`, and never again.
- Tests (new `installer/tests/trunk-regression.test.mjs`): `the golden file covers every trunk scenario`; `trunk <scenario> is unchanged`, once per scenario.
- Commit: `test(lifecycle): record trunk feature behaviour before integration branches`.

### Task 2: the parent marker's base

- In `feature-lib.mjs`: the marker accepts an optional `base=project/<slug>`; `renderParentBody` takes `base`; `parseParent` returns it only when present; add `projectBranchFor(slug)` and `setParentBase(body, base)`; `setParentMode` keeps the base.
- Tests (new `installer/tests/project-lib.test.mjs`): `a trunk marker reads as it did before`; `a project marker carries the base`; `a base outside project/ is not a feature marker`; `the project branch is project/<slug>`; `setParentBase adds the base and keeps the rest of the body`; `setParentMode keeps the base`.
- Commit: `feat(lifecycle): record a feature's base in its parent marker`.

### Task 3: branches and the project ruleset in the GitHub adapter

- In `feature-lib.mjs`: `PROJECT_RULESET` and `PROJECT_REF_PATTERN`. In `feature-gh.mjs`: `defaultBranch()`, `branchExists(branch)`, `createBranch(branch, from)`, `projectRuleset()`; `loadFeature` returns `base`.
- Tests (new `installer/tests/project-gh.test.mjs`): `defaultBranch reads the repository's default branch`; `branchExists matches the exact branch only`; `createBranch points a new branch at the head of another`; `projectRuleset finds the active ruleset by name`; `projectRuleset reports a missing ruleset`; `projectRuleset reports a ruleset that is not active`; `projectRuleset reports a ruleset that does not cover project branches`; `projectRuleset turns GitHub's refusal into a reason`; `loadFeature returns a project feature's base`. `feature-gh.test.mjs`'s every-operation test lists the new operations.
- Commit: `feat(lifecycle): read and create branches and check the project ruleset`.

### Task 4: start --project and the branch in status

- In `feature.mjs`: `LIFECYCLE_CONFIG`; `start --project`/`--trunk`, else the repository default, else trunk; refusals for both options, lite with `--project`, an unreadable or unknown default, an unprotected repository and an existing branch, all before anything is created; the branch is created before the issues. `status` prints the strategy line and lists a project feature with its branch. Fake gh gains `ruleset`, `branches`, `defaultBranch` and `createBranch`.
- Tests (new `installer/tests/project-cli.test.mjs`): `start --project creates the branch before any issue and records the base`; `start --project branches from the repository's default branch`; `start uses the repository default when no option is given`; `start --trunk overrides a project default`; `start with no option and no default runs on trunk`; `start refuses --project with --trunk`; `start refuses an unreadable default`; `start refuses an unknown default`; `start refuses a branch that already exists`; `start refuses a lite project feature`; `a lite start runs on trunk even when the default is project`; `start refuses a project feature where branches cannot be protected`; `status shows a project feature's branch`; `status lists a project feature with its branch`.
- Commit: `feat(lifecycle): start a feature on its own project branch`.

### Task 5: one ruleset protects every project branch

- In `apply-github-settings.sh`: the `pencils-down project branches` ruleset for `refs/heads/project/*`, found by name and created or updated, with the default branch's rules and admin bypass; a refusal is reported on a `project-branch ruleset:` line and everything else is still applied.
- Tests (new `installer/tests/project-settings.test.mjs`): `the ruleset covers every project branch by name`; `project branches get the default branch's protection`; `dry run shows the ruleset and changes nothing`; `a first run creates the ruleset`; `a second run updates the ruleset it finds by name`; `where rulesets are refused it says why and applies everything else`; `a refused create is reported the same way`.
- Commit: `feat(init-repo): protect every project branch with one ruleset`.

## Increment 02 — Phases on the project branch (Tasks 6–9)

### Task 6: record-merge

- In `feature-gh.mjs`: `viewPr` returns `base`, `defaultBranch`, `merged`, `mergedAt`; add `commentBodies(number)`. In `feature.mjs`: `record-merge --pr <n>`, closing only the sub-issues of the open feature whose base is the pull request's base, commenting once about ignored references, idempotent.
- Tests (added to `project-cli.test.mjs`): `record-merge closes the feature's sub-issue a merged pull request names`; `record-merge twice changes nothing`; `record-merge does nothing for a pull request closed without merging`; `record-merge leaves merges into the default branch to GitHub`; `record-merge ignores another feature's issue and says so on the pull request`; `record-merge comments about ignored references only once`; `record-merge only closes issues of the feature on that branch`; `record-merge says when no open feature runs on the branch`; `record-merge closes a reopened sub-issue when its amendment merges`.
- Commit: `feat(lifecycle): record phase merges into a project branch`.

### Task 7: the feature-project workflow's record job

- Create `installer/assets/lifecycle/workflows/feature-project.yml` with the `record` job; `init-files.mjs` installs it beside `feature-gate.yml`.
- Tests (new `installer/tests/project-workflow.test.mjs`): `the project workflow never uses pull_request_target`; `the workflow grants nothing by default`; `record runs only for merged pull requests into a project branch`; `record can write only to issues`; `record runs record-merge from the merge commit`; `init-repo installs the project workflow`.
- Commit: `feat(lifecycle): add the feature-project workflow's record job`.

### Task 8: the base rule in gate-pr

- In `gate-pr`: a phase pull request whose base is not its feature's base fails, naming the expected base.
- Tests (added to `project-cli.test.mjs`): `gate-pr passes a phase pull request into its project branch`; `gate-pr fails a project feature's phase pull request into the default branch`; `gate-pr fails a trunk feature's phase pull request into a project branch`; `gate-pr passes a teammate's fix into a project branch as it does on trunk`.
- Commit: `feat(lifecycle): fail a phase pull request aimed at the wrong base`.

### Task 9: phases read from and target the feature's base

- In `persona-common.md`, `feature-analyze/SKILL.md` and `AGENTS.md.tmpl`: the base from status, branches from `origin/<base>`, pull requests into `<base>`, reading from it, and the fingerprint against it.
- Tests (new `installer/tests/project-skills.test.mjs`): `persona-common takes the base from status`; `phase pull requests branch from and target the base`; `amendments branch from and target the base`; `lite pull requests are unchanged`; `feature-analyze reads from the feature's base`; `the fingerprint is computed against the pull request's base`; `<workflow> runs on pull requests into every branch`, for the three installed workflows; `the fingerprint check compares against the pull request's own base`.
- Commit: `feat(lifecycle): phases read from and target the feature's base`.

## Increment 03 — Acceptance and landing (Tasks 10–16)

### Task 10: the landing rules

- In `feature-lib.mjs`: `isExemptHead`, `acceptanceTime`, `adrCollisions`, `landingReasons`.
- Tests (added to `project-lib.test.mjs`): `sync and narrative heads are exempt`; `acceptance is the latest merge that closes the user sub-issue`; `landing passes when every phase is done and nothing merged after acceptance`; `landing names each phase that is not done or in pushback`; `a merge after acceptance blocks landing`; `a fix merged between the user merge and the sub-issue's close counts`; `a user-phase amendment after the merge clears it`; `syncs and narrative proposals after acceptance do not block landing`; `acceptance with no merged user pull request is not known`; `an added ADR that reuses a number on the default branch is a collision`; `landing reports ADR collisions`.
- Commit: `feat(lifecycle): add the landing rules`.

### Task 11: what landing reads from GitHub

- In `feature-gh.mjs`: `mergedPullsInto`, `openPullFrom`, `adrNames`, `compare`, `rerunGate`; `viewPr` returns `added`; `loadFeature` returns `closed` for a project feature. Fake gh gains `merged`, `openPulls`, `adrs`, `compare` and `runs`.
- Tests (added to `project-gh.test.mjs`): `mergedPullsInto lists merged pull requests into a branch`; `openPullFrom finds a same-repository pull request only`; `adrNames lists the ADR files on a branch`; `adrNames is empty where there is no docs/adr folder`; `adrNames passes on other errors`; `compare says how far one branch is ahead of and behind another`; `rerunGate re-runs the newest feature-gate run for a commit`; `rerunGate returns null when there is no run`; `loadFeature says whether a project feature's parent is closed`.
- Commit: `feat(lifecycle): read merges, ADRs and runs for landing`.

### Task 12: the landing check in gate-pr

- In `gate-pr`: recognise a landing pull request and apply `landingReasons`; the override label passes it.
- Tests (added to `project-cli.test.mjs`): `gate-pr passes a landing pull request once everything is accepted`; `gate-pr fails landing while a phase is unfinished`; `gate-pr fails landing after an unaccepted merge, naming it`; `gate-pr ignores a sync merged after acceptance`; `gate-pr fails landing on an ADR number the default branch already uses`; `gate-pr lets the override label through a landing`; `being behind the default branch fails nothing`; `a project branch into a branch other than the default is not a landing`.
- Commit: `feat(lifecycle): check a landing pull request in feature-gate`.

### Task 13: reopening acceptance

- In `pushback`: `--from user --to user` reopens and labels a project feature's user sub-issue; refused for trunk.
- Tests (added to `project-cli.test.mjs`): `pushback from user to user reopens a project feature's acceptance`; `pushback from user to user is refused for a trunk feature`; `pushback to the same phase is still refused for other phases`.
- Commit: `feat(lifecycle): reopen a project feature's acceptance with pushback`.

### Task 14: keeping the landing check fresh

- In `feature.mjs`: `refresh-landing --branch | --issue`. In `feature-project.yml`: the `issues` trigger and the `refresh` job.
- Tests: in `project-cli.test.mjs`, `refresh-landing re-runs the landing pull request's gate after a merge`; `refresh-landing finds the branch from a reopened sub-issue`; `refresh-landing does nothing for a trunk feature's sub-issue`; `refresh-landing does nothing for an issue that is not a sub-issue`; `refresh-landing does nothing without a landing pull request`; `refresh-landing says when the gate has not run yet`; `refresh-landing needs a branch or an issue`. In `project-workflow.test.mjs`, `the workflow also runs when an issue is reopened or labelled`; `refresh runs after record whatever its result, and on its own for issues`; `refresh can write only to Actions`; `refresh runs refresh-landing from the default branch`.
- Commit: `feat(lifecycle): keep the landing check fresh after merges and pushback`.

### Task 15: status after acceptance and after landing

- In `status`: a closed project feature is reported landed (or closed without landing); an accepted one points at landing or names its open landing pull request.
- Tests (added to `project-cli.test.mjs`): `status reports a landed project feature as done`; `status says when a project feature was closed without landing`; `status points an accepted project feature at landing`; `status names an open landing pull request`.
- Commit: `feat(lifecycle): report landing and a landed feature in status`.

### Task 16: accepting, landing and ADR numbers in the skills

- feature-user accepts the project branch, names the commit and leaves a project feature's parent open; the feature skill gains Landing a project feature and Reopening acceptance; feature-architect numbers ADRs across `origin/project/*`.
- Tests (added to `project-skills.test.mjs`): `feature-user accepts the project branch and names the commit`; `feature-user leaves a project feature's parent open`; `the feature skill opens a landing pull request and never merges it`; `the feature skill reopens acceptance with pushback from user to user`; `the feature skill's description names landing`; `feature-architect numbers ADRs across project branches`.
- Commit: `feat(lifecycle): describe landing, reopening acceptance and shared ADR numbers`.

## Increment 04 — Choosing and moving (Tasks 17–19)

### Task 17: the repository's default branch strategy

- In `init-files.mjs`: `--branch-strategy trunk|project` writes `.pencils-down/lifecycle.json`; without it an existing file is kept.
- Tests (new `installer/tests/project-init.test.mjs`): `--branch-strategy project records the default`; `no option writes no default`; `an existing default is kept without an option`; `a new choice updates the default`; `the same choice is kept`; `dry run writes no default`; `an unknown strategy is refused`.
- Commit: `feat(init-repo): record the repository's default branch strategy`.

### Task 18: move

- In `feature.mjs`: `move --feature <n>`, with its refusals, and `refuseProjectBranch` taking the trunk hint to print.
- Tests (added to `project-cli.test.mjs`): `move creates the branch and records the base on the parent`; `move after the build says the code is already on the default branch`; `move is refused while a phase pull request is open`; `move is refused for a project feature`; `move is refused for a lite feature`; `move is refused when every phase is done`; `move is refused when the branch exists`; `move is refused where project branches cannot be protected`.
- Commit: `feat(lifecycle): move a trunk feature to a project branch`.

### Task 19: choosing and moving in the skills

- The feature skill asks trunk or project branch at start and gains Moving a feature to a project branch; init-repo asks for the default after the settings step and names the project workflow.
- Tests (added to `project-skills.test.mjs`): `the feature skill asks where a full-mode feature runs, recommending the repository default`; `the feature skill moves a feature with the move command`; `init-repo offers project branches only when the ruleset applied`; `init-repo names the project workflow`.
- Commit: `feat(lifecycle): choose trunk or a project branch, and move between them`.

## Increment 05 — Keeping a project branch current (Task 20)

### Task 20: sync pull requests

- In `gate-pr`: a `feature/<slug>/sync-*` pull request into `project/<slug>` gets the frontmatter check only, each ADR against its own feature; `checkAdr` words an empty feature list. The feature skill gains Keeping a project branch current.
- Tests: in `project-cli.test.mjs`, `gate-pr checks a sync's frontmatter only, each file against its own feature`; `gate-pr fails a sync that brings invalid frontmatter`; `a sync head into another feature's branch is not a sync`; `a phase pull request into a branch behind the default branch passes`. In `project-skills.test.mjs`, `the feature skill syncs only when asked, and leaves conflicts to people`; `no kit workflow runs on a schedule`.
- Commit: `feat(lifecycle): sync the default branch into a project branch`.

## Increment 06 — Recovery and landed branches (Tasks 21–22)

### Task 21: a landed branch takes no more work

- In `gate-pr`: any pull request into a `project/*` branch that no open feature runs on fails.
- Tests (added to `project-cli.test.mjs`): `gate-pr fails any pull request into a landed project branch`; `gate-pr fails a sync into a landed project branch`.
- Commit: `feat(lifecycle): refuse new work on a landed project branch`.

### Task 22: how far behind, and merges the workflow missed

- In `status`: how far the project branch is behind the default branch, and a merged but unrecorded phase pull request with the `record-merge` command, skipping sub-issues in pushback.
- Tests (added to `project-cli.test.mjs`): `status says how far the project branch is behind the default branch`; `status says when the project branch is up to date`; `status finds a merge the workflow did not record and gives the command`; `status does not offer to record a pushback sub-issue's earlier merge`; `status never reports unrecorded merges for a trunk feature`.
- Commit: `feat(lifecycle): show how far behind a project branch is, and unrecorded merges`.
