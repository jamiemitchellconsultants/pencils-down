---
feature: 88
slug: integration-branches
phase: user
sources: [01-vision.md, 02-behaviours.md, 03-architecture.md]
---

# Integration branches runbook

Integration branches run no service and host nothing. They ship in the `LifecycleKit` and init-repo, and run in three places:

| What | Where it runs | Who operates it |
| --- | --- | --- |
| The feature commands (`scripts/feature.mjs start`, `move`, `status`, `record-merge`, `refresh-landing`, `pushback --from user --to user`) and the skills that call them | Wherever a phase runs in an adopting repo: a laptop or a cloud agent session, with Node 20 or later and a signed-in `gh` | The adopting repo's feature owner |
| `.github/workflows/feature-gate.yml` and `.github/workflows/feature-project.yml` | `GitHub` Actions in the adopting repo, Ubuntu, Node 20, with the repository's `GITHUB_TOKEN` only | `GitHub`, on pull request and issue events |
| The `pencils-down project branches` ruleset and `.pencils-down/lifecycle.json` | The adopting repo's `GitHub` settings, and its default branch | A repository admin, through init-repo |

## Deployed environment for acceptance

Acceptance runs in two environments.

- **Local build:** this repository's working tree at `8502166` or later, with an in-memory `GitHub` standing in for the API and the workflows, run by `node installer/tests/acceptance/integration-branches/run.mjs` and by `node --test installer/tests/*.test.mjs`.
- **Deployed:** the public, disposable test repository `jamiemitchellconsultants/pencils-down-acceptance-88`, set up with the published installer at `installer-v1.2.1` (`8f5c0cb`), not from a working tree:

  ```sh
  npx --yes --package=github:jamiemitchellconsultants/pencils-down#8f5c0cbd2f6ed12da2610931b7c82d299a0b3504 pencils-down-init --target <clone> --stack none
  npx --yes --package=github:jamiemitchellconsultants/pencils-down#8f5c0cbd2f6ed12da2610931b7c82d299a0b3504 pencils-down-github-settings --repo jamiemitchellconsultants/pencils-down-acceptance-88 --stack none
  ```

  The same scenario runs there with `--world github`, against real issues, pull requests, Actions runs and the ruleset.

## Deploy

### Pencils Down maintainers: releasing integration branches

This was done for installer 1.2.0, and again for 1.2.1, which fixed what acceptance found. Repeat it for any later change.

1. Merge the change to `main`. For this feature, the build was #107 and its amendment #110.
2. Tag the merge commit `installer-v<version>` and open the pull request that moves every installer pin in `plugins/pencils-down/skills/init-repo/SKILL.md` to it and bumps `version` in `package.json` and `plugins/pencils-down/.claude-plugin/plugin.json`. For this feature that was #109 (pin `320c2de`, version 1.2.0), then #112 (pin `8f5c0cb`, version 1.2.1).

### Adopting repo: turning project branches on

1. **Refresh the kit.** A new repo gets it from `/init-repo`. A repo set up before installer 1.2.1 refreshes its kit once, from its root:

   ```sh
   npx --yes --package=github:jamiemitchellconsultants/pencils-down#8f5c0cbd2f6ed12da2610931b7c82d299a0b3504 pencils-down-init --target . --skills-only
   ```

   Confirm that `.github/workflows/feature-project.yml` now exists and that `scripts/feature.mjs` prints `move` in its usage. Commit the refreshed kit through a pull request.
2. **Apply the settings**, as an admin of the repository:

   ```sh
   npx --yes --package=github:jamiemitchellconsultants/pencils-down#8f5c0cbd2f6ed12da2610931b7c82d299a0b3504 pencils-down-github-settings --repo <owner/name> --dry-run
   npx --yes --package=github:jamiemitchellconsultants/pencils-down#8f5c0cbd2f6ed12da2610931b7c82d299a0b3504 pencils-down-github-settings --repo <owner/name>
   ```

   The dry run prints the ruleset and changes nothing. The real run's last ruleset line is `project-branch ruleset: applied`. Running it again updates the same ruleset rather than adding a second one. If it prints `project-branch ruleset: not available: <why>`, the plan does not offer rulesets for this repository, and every feature there stays on trunk.
3. **Allow merge commits** in the repository's settings (Settings, General, Pull Requests), if they are off. A landing that is squashed or rebased drops the branch's commits and the merge commits its decision history cites. The feature skill warns when they are off, but carries on.
4. **Optionally make project branches the default** for new features. Only after step 2 printed `applied`:

   ```sh
   npx --yes --package=github:jamiemitchellconsultants/pencils-down#8f5c0cbd2f6ed12da2610931b7c82d299a0b3504 pencils-down-init --target . --skills-only --branch-strategy project
   ```

   This writes `.pencils-down/lifecycle.json` as `{ "branchStrategy": "project" }`. Commit it through a pull request; later runs without the option keep it. Each feature can still choose trunk when it starts.

## Operate

- **When it runs.** Only for features whose parent issue marker has a `base`. A trunk feature's marker has none, and every command, gate and check behaves as it did before installer 1.2.0.
- **What runs on each event:**

  | Event | Workflow and job | What it does | Permissions |
  | --- | --- | --- | --- |
  | Any pull request opened, updated or reopened | `feature-gate` | `gate-pr` from the base commit: phase, amendment, sync, landing, landed-branch or ordinary | read |
  | A pull request merged into `project/*` | `feature-project` / `record` | `record-merge --pr <n>`: closes the sub-issues it names that belong to the branch's own feature, and comments on any it ignored | `contents: read`, `issues: write`, `pull-requests: write` (for the comment only) |
  | The same merge, after `record` | `feature-project` / `refresh` | `refresh-landing --branch <base>`: re-runs the open landing pull request's latest `feature-gate` run | `actions: write`, read for the rest |
  | An issue reopened, or gaining or losing the `pushback` label | `feature-project` / `refresh` | `refresh-landing --issue <n>`; it waits for a `feature-gate` run still in progress to finish, up to five minutes, then re-runs it | as above |

- **Timings measured in acceptance.** A sub-issue closed 14 to 22 seconds after its phase pull request merged (Q2 allows 5 minutes). The landing check turned red 40 seconds after pushback (Q4 allows 5 minutes). See `05-acceptance.md` for the recorded figures.
- **Nothing runs on a timer.** Syncing happens only when the feature owner asks for it, and being behind the default branch fails no check.
- **Platforms.** CI verifies the kit on Linux with Node 20. Acceptance ran the commands on macOS with Node 26 and the workflows on Ubuntu with Node 20. Windows and coding agents other than Claude Code are supported by design but not verified.

### Health checks

Run these from the adopting repo's root.

| Check | Command | Healthy result |
| --- | --- | --- |
| The kit knows project branches | `node scripts/feature.mjs status --feature <n>` for a project feature | A line `branch strategy: project, on project/<slug>` and a line saying how far behind the default branch it is |
| The ruleset is active | `gh api 'repos/{owner}/{repo}/rulesets' --jq '.[] \| select(.name=="pencils-down project branches") \| .enforcement'` | `active` |
| The branch is protected | `gh api 'repos/{owner}/{repo}/rules/branches/project/<slug>' --jq '.[].type'` | `deletion`, `non_fast_forward`, `pull_request` and `required_status_checks` |
| Merges are being recorded | `node scripts/feature.mjs status --feature <n>` | No `unrecorded merge:` line |
| Landing readiness | The landing pull request's `feature-gate` check | `landing feature #<n> from project/<slug>: ready` |

## Recover

| Symptom | Cause | Action |
| --- | --- | --- |
| `start --project` or `move` prints `project branches cannot be protected here: …` | No active ruleset for `refs/heads/project/*`: never applied, disabled, or the plan does not offer rulesets | Re-run the settings script (Deploy, step 2), or start on trunk with `--trunk`. |
| `branch project/<slug> already exists; nothing created` | A branch from an earlier, abandoned feature with the same slug | Start with another `--slug`, or ask an admin to remove the old branch first. |
| `status` prints `unrecorded merge: #<pr> has merged, but <phase> (#<sub>) is still open` | `feature-project` did not run or failed (Actions outage, fork pull request, workflow disabled) | Run the command `status` gives: `node scripts/feature.mjs record-merge --pr <pr>`. Running it twice changes nothing. |
| The `feature-gate` check on a phase pull request says `this pull request targets <base>, but the feature runs on <expected>` | The pull request was opened against the wrong base | Change the pull request's base to the named branch. |
| The landing check still says `<phase> (#<n>) has pushback` a few minutes after `clear-pushback` | The `feature-project` run for the label's removal failed or did not run | Re-run it: `node scripts/feature.mjs refresh-landing --issue <n>`, or re-run the `feature-gate` run on the landing pull request in the Actions tab. |
| A `feature-project` / `refresh` run fails with `feature-gate run <id> is still in_progress after 5 minutes` | A gate run on the landing pull request took longer than the refresh waits | Re-run the `feature-gate` run on the landing pull request from the Actions tab once it finishes. |
| The landing check says `#<pr> (<head>) merged into project/<slug> after acceptance` | A teammate's fix, or any non-exempt pull request, merged after the user phase | Reopen acceptance with `pushback --from user --to user`, then merge a user-phase amendment into the project branch. |
| The landing check says `… reuses ADR number <n>` | Another feature took the same ADR number on the default branch | Renumber the ADR on the project branch, in a pull request into it. |
| The `ai-fingerprint` check fails on the landing pull request | Every merge into the project branch changes the landing diff, so the footer computed when it was opened goes stale | Ask the feature skill to land the feature: it recomputes the footer. Or recompute it over `origin/<default>` to `origin/project/<slug>`, as AGENTS.md describes, and edit the pull request's body. |
| A sync pull request stops on conflicts | The default branch and the project branch changed the same lines | Resolve them in the sync branch, by the people who own the files, then push. The sync never reopens acceptance. |
| A pull request into a landed branch fails with `takes no more work` | The feature has landed or been closed | Start a new feature for the new work. |

### Rollback

- **One feature:** a project feature cannot move back to trunk. Land it, or abandon it by closing its parent issue; an admin can then remove its branch.
- **Turn the repository default back to trunk:** delete `.pencils-down/lifecycle.json`, or set `"branchStrategy": "trunk"`, in a pull request. Features already on project branches are not affected.
- **Remove the protection:** delete the `pencils-down project branches` ruleset in the repository's settings. `start --project` and `move` then refuse, and existing project branches lose their protection, so land or abandon them first.
- **Return a repo to the previous kit:** re-apply the earlier installer pin with `--skills-only` (`4f711add33108434004a6a8fe0068a5b89d6716d`, `installer-v1.1.0`), and delete `.github/workflows/feature-project.yml`. Do this only with no open project feature: the older kit does not read a marker's `base`.
- **Return Pencils Down to the previous installer:** revert the latest pin-move pull request (#112 for 1.2.1, #109 for 1.2.0); target repositories then get the previous kit on their next `/init-repo`. Do not return to 1.2.0 for project features: its `record` job cannot comment on pull requests, and its landing refresh fails while a gate run is in progress.
