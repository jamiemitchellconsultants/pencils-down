---
feature: 88
slug: integration-branches
phase: user
sources: [01-vision.md, 02-behaviours.md, 03-architecture.md]
---

# Integration branches acceptance

Every behaviour (B1 to B39) has a scripted walkthrough and an executable acceptance test, and every quality attribute (Q1 to Q7) has an acceptance check. One scenario runs in two environments. It covers one project feature, alpha, end to end: started on a project branch, every phase merged into it, acceptance, reopening, landing. Beside it run one trunk feature, bravo, and short-lived features for moving and refusals. The results are recorded below with the date and who did it.

## How acceptance is run

- **One scenario, two worlds.** `installer/tests/acceptance/integration-branches/scenario.mjs` holds the eleven walkthroughs and their expected results. `run.mjs` runs them against a world and prints only the misses, then `PASS` or `FAIL (n misses)` for each walkthrough.
- **Local build.** `memory-world.mjs` is an in-memory `GitHub`: issues, sub-issues, branches, pull requests, the ruleset, and the two workflows' effects (`record-merge` and `refresh-landing` on a merge into `project/*`, `refresh-landing` on a reopened or `pushback`-labelled issue). It runs this working tree's `scripts/feature.mjs` in process.
- **Deployed.** `github-world.mjs` drives the real test repository: it commits and pushes in a clone, opens and merges real pull requests, waits for the real `feature-gate` and `feature-project` runs, and reads their logs. The kit there is the one the published installer put in.
- **Approving tests.** James approved the executable tests from the plain-language summary in [What each executable test checks](#what-each-executable-test-checks), not from the code.
- **Failures are not fixed here.** A miss in the product is raised as pushback to the build. A miss in the test driver is fixed in the driver and the walkthrough re-run; such fixes are listed under [Deployed environment notes](#deployed-environment-notes).

## Environments

| Environment | Kit source | Where it runs | `GitHub` |
| --- | --- | --- | --- |
| Local build | This repository's working tree at `8503351` or later, which includes the fixes in #110 (`installer/` is byte-identical to `8f5c0cb`) | James's Mac; also CI (Linux, Node 20) for the executable test | In memory; no network |
| Deployed | The published installer at `installer-v1.2.1` (`8f5c0cb`). The test repository was set up from `installer-v1.2.0` (`320c2de`): `npx --yes --package=github:jamiemitchellconsultants/pencils-down#320c2de518f154ef00debf8a3ecc7e15ffdcc49c pencils-down-init --target <clone> --stack none`, then `pencils-down-github-settings --repo jamiemitchellconsultants/pencils-down-acceptance-88 --stack none` from the same pin. Its kit was then refreshed with `pencils-down-init --target <clone> --skills-only` from `8f5c0cb`, in its pull request #94 | James's Mac for the commands; `GitHub` Actions (Ubuntu, Node 20) for the workflows | The public, disposable repository `jamiemitchellconsultants/pencils-down-acceptance-88` |

## The test feature on its project branch (B22)

In the deployed run of 2026-12-09, the test feature alpha (#96 in `jamiemitchellconsultants/pencils-down-acceptance-88`) ran on `project/alpha`:
- Its user phase accepted `project/alpha` at `e3845e9`, merged as #125 (`480a80e`).
- After W8 reopened acceptance twice, it was accepted again by #126 (`5468ca6`), then by #129 (`2f90c9a`). #129 is the acceptance the landing check measured from.
- It landed through #121 with the merge commit `dbf1e4f`, which closed #96.

## Walkthroughs

Each walkthrough runs once in each environment. "Gate" means the pull request's `feature-gate` check. "Status" means `node scripts/feature.mjs status --feature <n>`. Steps marked *deployed only* need the real `GitHub`.

### W1: Settings and the repository default (B16, B31, B32, B33; Q6)

1. Read the `pencils-down project branches` ruleset. Expected: exactly one, active, for `refs/heads/project/*`, requiring a pull request with one code-owner approval, the `ai-fingerprint` and `feature-gate` checks, no force-push and no deletion, with repository admins as the only bypass.
2. Compare it with the default branch's protection. Expected: the same approval, code-owner, check, force-push and deletion rules (Q6).
3. Run the settings script with `--dry-run`, then again for real. Expected: the dry run prints the ruleset and changes nothing; the second run updates the same ruleset and creates no other.
4. Run init-repo with `--branch-strategy project`, then again with no option. Expected: `.pencils-down/lifecycle.json` records `project`, and the second run keeps it. *Deployed:* the pull request that commits it is not a phase pull request.

### W2: Starting a project feature (B1, B2, B15, B21, B32, B34)

1. Start alpha with no option. Expected: the repository default is used; `project/alpha` is created from `main` and exists on `GitHub`; the parent marker reads `base=project/alpha`; there is one sub-issue per phase.
2. Status. Expected: `branch strategy: project, on project/alpha`, up to date with `main`, current phase PO.
3. Start beta when `project/beta` already exists. Expected: refused, naming the branch; no issue created.
4. Start gamma as lite with `--project`. Expected: refused, `lite features run on trunk`; no issue created.
5. Disable the ruleset and start delta. Expected: refused, `project branches cannot be protected here`, offering trunk; no branch and no issue.
6. *Deployed only:* push directly to a project branch as an admin, and read its branch rules. Expected: `GitHub` reports the push as bypassing the rules, and applies the pull request, status check, force-push and deletion rules to the branch.

### W3: A trunk feature beside it (B14, B15, B17)

1. Start bravo with `--trunk`. Expected: no branch, no strategy line, and a marker with no base.
2. Status. Expected: no strategy line; current phase PO.
3. Merge bravo's PO pull request into `main`. Expected: its gate passes, `GitHub` closes its PO sub-issue, and alpha's PO sub-issue stays open.

### W4: Phases into the project branch (B3, B4, B5, B7, B8, B11, B12, B13; Q2)

1. Open alpha's PO pull request into `main`. Expected: the gate fails, `targets main, but the feature runs on project/alpha. Change its base to project/alpha.`
2. Open it into `project/alpha`, as the skills do from the base status names. Expected: the gate passes. *Deployed:* `feature-gate`, `ai-fingerprint` and the ontology check run on it, and the fingerprint computed against `origin/project/alpha` passes.
3. Merge it. Expected: the PO sub-issue closes within 5 minutes, with a comment naming the pull request; status names the analyst phase.
4. *Deployed only:* Project Narrative proposes the PO entry as a pull request into `project/alpha`.
5. Close the analyst pull request without merging. Expected: its sub-issue stays open.
6. Expected: the vision is on `project/alpha` and not on `main`, and persona-common tells every persona to read from, branch from and fingerprint against `origin/<base>`.
7. Merge the analyst phase into `project/alpha`. Expected: as step 3.

### W5: Pushback and amendment (B9)

1. Record pushback from the architect to the analyst. Expected: the analyst sub-issue reopens with the `pushback` label.
2. Gate for the architect. Expected: closed, naming the pushback.
3. Merge `feature/alpha/analyst-amend` into `project/alpha`. Expected: its gate passes, and the merge closes the analyst sub-issue again.
4. `clear-pushback`. Expected: the label goes, and the architect gate opens.

### W6: Other pull requests into the project branch (B6, B17, B39)

1. Merge a pull request into `project/alpha` whose body closes an unrelated issue. Expected: its gate passes; the issue stays open; a comment on the pull request names the ignored reference and why.
2. Merge a teammate's fix. Expected: gated as an ordinary pull request (`not a phase PR`); it closes no sub-issue, and the architect phase is still current.
3. Expected: bravo's sub-issues are untouched by alpha's merges.

### W7: Build, a missed recording, syncing and acceptance (B10, B22, B23, B24, B36, B38; Q2)

1. Merge the architect phase, with ADR 0001.
2. Open the landing pull request. Expected: the repository allows merge commits; it goes from `project/alpha` into `main`, starts `Closes #<parent>`, ends with the AI-Fingerprint footer, and has no `narrative-required` label.
3. Expected: the landing check fails, naming the plan, build and user phases as not done.
4. Disable `feature-project` and merge the plan phase. Expected: its gate passes; its sub-issue stays open; status names the unrecorded merge and the `record-merge` command; `record-merge` closes it; running it again changes nothing.
5. Merge bravo's analyst phase into `main`, then sync. Expected: status says how many commits `project/alpha` is behind `main`; the sync merges cleanly; its gate reads `sync pull request into project/alpha: not a phase pull request` with `frontmatter: ok`; afterwards the branch is up to date and bravo's vision is on it.
6. Merge the build phase. Expected: gated as before the sync.
7. Merge the user phase. Expected: `05-acceptance.md` names `project/alpha` and the accepted commit.
8. Expected: the landing check passes; status says all phases are done and names the landing pull request.

### W8: Changes after acceptance (B25, B26, B27, B37; Q4)

1. Reopen acceptance with `pushback --from user --to user`. Expected: the landing check is re-run by the project workflow and fails within 5 minutes, naming the user phase's pushback; `GitHub` shows the landing pull request as blocked.
2. Merge a user-phase amendment and run `clear-pushback`. Expected: the amendment passes its gate and closes the user sub-issue again; removing the label re-runs the landing check, which passes.
3. Merge a teammate's fix. Expected: it passes its own gate; the landing check fails within 5 minutes, naming it as merged after acceptance.
4. Expected: the landing pull request is blocked from merging.
5. Reopen acceptance and amend again, as steps 1 and 2.
6. Merge the narrative proposal for the first amendment into `project/alpha`. Expected: the landing check still passes.
7. Merge bravo's architect phase into `main`. Expected: with `project/alpha` behind `main`, the landing check still passes.
8. Sync again. Expected: the sync passes its own gate, and the landing check still passes.

### W9: Moving a trunk feature (B18, B19, B20, B21)

1. Start charlie on trunk and merge its PO phase into `main`.
2. With its analyst pull request open, move it. Expected: refused, naming the open pull request.
3. Close that pull request and move it. Expected: `project/charlie` is created from `main`; the move says the PO vision is already on `main` and not part of the landing; the marker and status show the new base.
4. Open its next phase into `main`. Expected: the gate fails, naming `project/charlie`.
5. Move alpha. Expected: refused, saying a project feature does not move back to trunk and can be landed or abandoned.
6. Move echo, a lite feature. Expected: refused, told to promote it first.
7. Move foxtrot, whose build is done. Expected: it moves, and says the feature's code is already on `main`.

### W10: Landing (B23, B28, B29, B30; Q5)

1. Recompute the landing pull request's fingerprint. Expected: `ai-fingerprint` and the landing check pass.
2. Merge it with a merge commit. Expected: the parent issue closes; status reports `landed: every commit on project/alpha is on main, and the feature is done`.
3. Expected: `project/alpha` has no commit that `main` lacks; its last commit is reachable from `main`; *deployed:* the landing was a merge commit.
4. Open a pull request into `project/alpha`. Expected: the gate fails with `project/alpha takes no more work`.
5. Expected: `project/alpha` still exists and still has its deletion rule.

### W11: Inspections (Q3, Q7)

1. Read the installed `feature-project.yml`. Expected: no `pull_request_target`; `permissions: {}` at the top; `record` has only `contents: read`, `issues: write`, `pull-requests: write` (for its comment), and runs only for a merged pull request into `project/*`; `refresh` has only `actions: write` and read access.
2. Record the platform, Node and `gh` versions.

## Quality attribute checks

| Id | Kind | Expected result |
| --- | --- | --- |
| Q1 | Executable (existing suite) | The trunk regression test in `installer/tests/` (start, status, gate, tick, handoff, pushback and gate-pr for a trunk feature make the same calls and print the same output) and every earlier lifecycle test pass unchanged; W3 shows a trunk feature beside a project one |
| Q2 | Executable (W4.3, W4.7, W5.3, W7.4) | A sub-issue closes within 5 minutes of its phase merge; recording a merge twice changes nothing |
| Q3 | Executable (W11.1) and inspection | The recording job can write only issues and comments, runs only for merged pull requests into `project/*`, and uses `pull_request`, so a fork's pull request runs with a read-only token |
| Q4 | Executable (W8.1, W8.3) | After pushback, or after a fix merges after acceptance, the landing check fails within 5 minutes |
| Q5 | Executable (W10.3) | After landing, every commit on `project/alpha` is reachable from `main`, by a merge commit |
| Q6 | Executable (W1.2) | The ruleset and the default branch's protection have the same rules |
| Q7 | Inspection (W11.2) | Record the OS, Node and `gh` for each environment. CI covers Linux and Node 20 |

## What each executable test checks

James approved these summaries on 2026-12-09. The test is `installer/tests/integration-acceptance.test.mjs`. In CI it runs the local build. With `INTEGRATION_ACCEPTANCE=deployed`, `ACCEPTANCE_REPO` and `ACCEPTANCE_CLONE`, it runs the same scenario against the test repository.

| Test | What it checks |
| --- | --- |
| W1 settings and default | There is exactly one active ruleset for `project/*`. It requires a pull request with one code-owner approval, the `ai-fingerprint` and `feature-gate` checks, no force-push and no deletion, and only admins can bypass it. These rules match `main`'s protection. A dry run changes nothing, and a second run creates no second ruleset. `--branch-strategy project` records the default, and a later run without the option keeps it. |
| W2 starting | With the project default and no option, `start` creates `project/alpha` from `main`, records it on the parent issue, and status shows it. `start` refuses an existing branch, a lite feature, and a repo whose ruleset is off, and in each case creates nothing. Deployed only: a direct push to a project branch is reported as bypassing its rules. |
| W3 trunk beside it | A `--trunk` feature gets no branch and no strategy line. Its phase merges into `main`, closes only its own sub-issue, and leaves alpha's alone. |
| W4 phases | A phase PR into `main` fails the gate, naming `project/alpha`. A phase PR into `project/alpha` passes. Its merge closes the sub-issue within 5 minutes, with a comment, and status moves to the next phase. Closing a PR without merging closes nothing. Artefacts exist only on the project branch. Deployed only: all three checks run on the PR and the fingerprint passes, and the Narrative proposal targets `project/alpha`. |
| W5 pushback | Pushback reopens the analyst phase and shuts the architect gate. The amendment into `project/alpha` closes the sub-issue again, and `clear-pushback` reopens the gate. |
| W6 other PRs | A PR that names an unrelated issue leaves that issue open and gets a comment saying why. A teammate's fix passes as an ordinary PR, closes nothing and moves no gate. |
| W7 build and acceptance | The landing PR has the right head, base, closing line, footer and no label, and it fails while phases are unfinished. With the recorder off, status finds the unrecorded merge and gives the command, and `record-merge` closes it, then changes nothing on a second run. Status shows how far behind the branch is. A sync PR passes as frontmatter-only. Acceptance names the accepted commit, and then the landing check passes. |
| W8 after acceptance | Reopening acceptance makes the landing check fail within 5 minutes. A teammate's fix merged after acceptance does the same, naming the PR. A new user amendment makes it pass again. Merging a Narrative proposal or a sync afterwards does not fail it, and being behind `main` doesn't either. |
| W9 moving | `move` refuses while a phase PR is open, then moves the feature and says which phases are already on `main`. Later PRs into `main` then fail. A project feature cannot move back to trunk, and a lite feature cannot move. A feature whose build is done can move, with a warning. |
| W10 landing | The landing PR merges with a merge commit, the parent issue closes and status says landed. `project/alpha` has nothing that `main` lacks. A later PR into it fails with "takes no more work". The branch stays, still protected from deletion. |
| W11 inspections | The project workflow uses `pull_request`, not `pull_request_target`. It grants nothing at the top level, and each job has only the permissions the architecture lists. It also records the OS, Node and gh versions. |

## Results

"Walk" is the walkthrough result and "Exec" the executable test result. The local build ran on 2026-12-09 and was walked by James. The deployed run of 2026-12-09 used `installer-v1.2.1` and ran all eleven walkthroughs in one pass. Claude ran it at James's request, and James reviews its output in this pull request. An earlier deployed run against `installer-v1.2.0` stopped in W8 on F1 to F4: see [Findings](#findings).

### Behaviours

| Ids | Walkthrough | Local walk | Local exec | Deployed walk and exec | Date | Walked by |
| --- | --- | --- | --- | --- | --- | --- |
| B16, B31, B32, B33 | W1 | PASS | PASS | PASS | 2026-12-09 | Local: James. Deployed: Claude |
| B1, B2, B15, B21, B32, B34 | W2 | PASS | PASS | PASS | 2026-12-09 | Local: James. Deployed: Claude |
| B14, B15, B17 | W3 | PASS | PASS | PASS | 2026-12-09 | Local: James. Deployed: Claude |
| B3, B4, B5, B7, B8, B11, B12, B13 | W4 | PASS | PASS | PASS | 2026-12-09 | Local: James. Deployed: Claude |
| B9 | W5 | PASS | PASS | PASS | 2026-12-09 | Local: James. Deployed: Claude |
| B6, B17, B39 | W6 | PASS | PASS | PASS (failed against 1.2.0: F3) | 2026-12-09 | Local: James. Deployed: Claude |
| B10, B22, B23, B24, B36, B38 | W7 | PASS | PASS | PASS | 2026-12-09 | Local: James. Deployed: Claude |
| B25, B26, B27, B37 | W8 | PASS | PASS | PASS (stopped against 1.2.0: F1, F4) | 2026-12-09 | Local: James. Deployed: Claude |
| B18, B19, B20, B21 | W9 | PASS | PASS | PASS | 2026-12-09 | Local: James. Deployed: Claude |
| B23, B28, B29, B30 | W10 | PASS | PASS | PASS. For step 1 the driver read the checks before the re-run started and reported the earlier failure. The `ai-fingerprint` run that followed the edit (148346819630) passed, and the driver now waits for it. | 2026-12-09 | Local: James. Deployed: Claude |
| Q3, Q7 | W11 | PASS | PASS | PASS | 2026-12-09 | Local: James. Deployed: Claude |

### Quality attributes

| Id | Check | Local | Deployed | Date | Run by |
| --- | --- | --- | --- | --- | --- |
| Q1 | Executable | PASS (full suite: 587 pass, 9 skipped, 0 fail, including the trunk regression test) | not applicable | 2026-12-09 | Claude, approved by James |
| Q2 | Executable | PASS | PASS: sub-issues closed 15 to 18 seconds after their merges, across the PO, analyst, analyst amendment, architect, build and user phases | 2026-12-09 | Claude |
| Q3 | Executable and inspection | PASS | PASS: `record` has `contents: read`, `issues: write` and `pull-requests: write`, and uses `pull_request`. Every `feature-project` run in the deployed run succeeded or was skipped as intended. | 2026-12-09 | Claude |
| Q4 | Executable | PASS | PASS: the landing check failed 13 seconds after pushback and 17 seconds after a merge after acceptance. It passed again 28 and 22 seconds after `clear-pushback`. | 2026-12-09 | Claude |
| Q5 | Executable | PASS | PASS: `project/alpha` has nothing `main` lacks, and #121 landed as the merge commit `dbf1e4f` | 2026-12-09 | Claude |
| Q6 | Executable | PASS | PASS | 2026-12-09 | Local: James. Deployed: Claude |
| Q7 | Inspection | PASS: macOS (darwin arm64), Node 26.7.0, gh 2.104.0 on James's Mac. CI covers Linux and Node 20. | Actions: Ubuntu 26.04 runner image, Node 20 requested (forced to Node 24 for the actions themselves). Windows and other agents are unverified, as the user guide says. | 2026-12-09 | Claude |

### Findings

| Id | Date | Walkthrough | Finding | Outcome |
| --- | --- | --- | --- | --- |
| F1 | 2026-12-09 | W8 step 2, deployed (1.2.0) | `clear-pushback` removes the `pushback` label, which triggered nothing, so the landing check kept reporting the pushback until it was re-run by hand. | Pushback to the build. Fixed in #110 (`issues: unlabeled`), released as 1.2.1, and passed in the deployed rerun. |
| F2 | 2026-12-09 | W10 step 1 | Every merge into the project branch changes the landing diff, so the landing pull request's AI-Fingerprint footer goes stale, and the feature skill did not say to recompute it. | Pushback to the build. Fixed in #110 (the feature skill's landing section), released as 1.2.1, and passed in the deployed rerun. |
| F3 | 2026-12-09 | W6 step 1, deployed (1.2.0) | `record-merge` could not comment on a pull request. The `record` job had `pull-requests: read`, so the comment failed with HTTP 403 and failed the job. | Pushback to the build. Fixed in #110 (`pull-requests: write`; C4 and ADR 0006 corrected), released as 1.2.1, and passed in the deployed rerun. |
| F4 | 2026-12-09 | W7 and W8, deployed (1.2.0) | `refresh-landing` failed with `This workflow is already running` when a `feature-gate` run on the landing pull request was in progress. | Pushback to the build. Fixed in #110 (it waits for the run to finish, up to five minutes; ADR 0007 corrected), released as 1.2.1, and passed in the deployed rerun with no failed `feature-gate` re-runs. |

### Deployed environment notes

- The test repository was set up from `installer-v1.2.0` on 2026-12-09. Its kit was refreshed to `installer-v1.2.1` for the final run, and its recorded branch-strategy default was removed so that W1 could record it again.
- Between runs, the earlier runs' issues and pull requests were closed as not planned and their branches deleted. `main` keeps the trunk feature's files from earlier attempts, because its protection refused a reset. The final run does not depend on it.
- Six stops or misses came from the test driver or the network, not the kit. Each was fixed in `github-world.mjs`, and the walkthrough was run again. The driver now:
  - reads job logs that contain terminal escape codes;
  - puts the AI-Fingerprint footer on its own pull requests;
  - marks Project Narrative's draft proposals ready before merging them;
  - retries network failures and read errors;
  - waits for a gate run in progress before re-running it;
  - waits for the check run that follows an edit.

  The local world now uses its own clock for every time it compares.
- Project Narrative's proposal pull requests are opened by `github-actions[bot]`, so no checks run on them, and they were merged with the admin bypass. This is existing behaviour, not part of this feature.
- The deployed run's single-account limits:
  - B27's approval clause, and B32 for a user without the bypass, are checked by inspection of the ruleset: the only bypass actor is the repository admin role.
  - Q3's fork case is checked by inspection: the workflow uses `pull_request`, which gives forks a read-only token.
  - B35's conflict path is checked by reading the feature skill's text: the syncs in W7 and W8 merged cleanly.
