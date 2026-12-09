# 00 — Overview (Tasks 1–22)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This is the detailed implementation plan for feature #88, Integration branches. It expands [the superpowers plan](../../superpowers/plans/integration-branches/plan.md), which implements [the vision](../../features/integration-branches/01-vision.md), [the behaviours](../../features/integration-branches/02-behaviours.md), [the architecture](../../features/integration-branches/03-architecture.md) and ADRs [0005](../../adr/0005-feature-base-in-parent-marker.md) to [0010](../../adr/0010-adr-numbers-across-branches.md). Read them before starting. They hold the decisions; this plan holds the exact code, text and tests.

Every task here was executed in order on a copy of `main` before this plan was published, and the whole suite passed after each one. The plan was then replayed as written, task by task, on a fresh copy of `main`: every replacement found its text exactly once, the suite passed after each task, and the result matched the first run file for file. Apply each edit exactly. "Replace" means find the first block, which occurs once, and put the second in its place. "Append" means add the block at the end of the file.

## Increments

| Increment | Behaviours | Quality attributes to respect | Tasks | File |
| --- | --- | --- | --- | --- |
| 01 — Walking skeleton: a protected project branch | B1, B2, B14, B30, B31, B32, B33 | Q1, Q6, Q7 | 1–5 | [01-walking-skeleton.md](01-walking-skeleton.md) |
| 02 — Phases on the project branch | B3, B4, B5, B6, B7, B8, B9, B11, B12, B13, B17, B39 | Q2, Q3, Q7 | 6–9 | [02-phases-on-the-project-branch.md](02-phases-on-the-project-branch.md) |
| 03 — Acceptance and landing | B22, B23, B24, B25, B26, B27, B28 | Q4, Q5 | 10–16 | [03-acceptance-and-landing.md](03-acceptance-and-landing.md) |
| 04 — Choosing and moving | B15, B16, B18, B19, B20, B21, B34 | Q1 | 17–19 | [04-choosing-and-moving.md](04-choosing-and-moving.md) |
| 05 — Keeping a project branch current | B35, B36, B37 | Q7 | 20 | [05-keeping-current.md](05-keeping-current.md) |
| 06 — Recovery and landed branches | B10, B29, B38 | Q2 | 21–22 | [06-recovery-and-landed-branches.md](06-recovery-and-landed-branches.md) |

Increment 01 is the walking skeleton. This repository has no authentication or infrastructure to stand up, and its existing `tests.yml` is the pipeline. So the skeleton is the trunk regression baseline, which Q1 needs before anything changes, plus the thinnest real slice: a protected `ProjectBranch` that `start` creates and `status` shows. Increments 02 to 05 deliver the P1 behaviours by dependency: phases must run on the branch before anything can be accepted and landed there. Choosing and moving come after landing, because a feature that cannot land is not worth moving. Increment 06 delivers the P2 behaviours.

Two placements need saying:
- B30 is P2 but sits in increment 01. It is the deletion rule and admin bypass of the same ruleset, and splitting the ruleset would leave project branches deletable.
- Task 4, in increment 01, builds `start`'s refusals for a lite feature (B21) and for a repository whose project branches cannot be protected (B34), because `start` is not safe without them. Both behaviours are completed, and counted, in increment 04, where `move` and init-repo add their halves.

Execute one increment per session. When an increment's last task is committed and CI is green, post a handoff naming the next increment, and stop.

## What changes, and where

| Path | Change |
| --- | --- |
| `installer/assets/lifecycle/scripts/feature-lib.mjs` | marker base, `projectBranchFor`, `setParentBase`, ruleset constants, landing rules (C1) |
| `installer/assets/lifecycle/scripts/feature-gh.mjs` | branches, ruleset, merged pull requests, ADR names, compare, gate re-run; `viewPr` and `loadFeature` fields (C2) |
| `installer/assets/lifecycle/scripts/feature.mjs` | `start --project/--trunk`, `move`, `record-merge`, `refresh-landing`, `pushback --from user --to user`, status lines, and the base, landing, landed-branch and sync rules in `gate-pr` (C3) |
| `installer/assets/lifecycle/workflows/feature-project.yml` | new: the `record` and `refresh` jobs (C4) |
| `installer/assets/lifecycle/skills/feature/templates/persona-common.md`, `feature`, `feature-analyze`, `feature-user`, `feature-architect` | base-aware phases; choosing, moving, syncing, landing and reopening acceptance; accepting the project branch; ADR numbers across branches (C6) |
| `installer/scripts/apply-github-settings.sh`, `installer/scripts/init-files.mjs`, `installer/assets/AGENTS.md.tmpl`, `plugins/pencils-down/skills/init-repo/SKILL.md` | the ruleset, `--branch-strategy`, the project workflow install, the fingerprint against the base, and the default question (C7) |
| `installer/tests/project-*.test.mjs`, `installer/tests/trunk-regression.test.mjs`, `installer/tests/helpers/`, `installer/tests/fixtures/trunk-golden.json` | new tests, the trunk golden file and fake gh support; small updates to `feature-gh.test.mjs` (C8) |

`feature-gate.yml` does not change (C5): a merge into the project branch is already a `synchronize` event on the landing pull request.

## Conventions for every task

- Run every test with `node --test installer/tests/*.test.mjs` on Node 20 or later. No npm install is needed; the repository has no dependencies.
- Kit scripts use Node built-ins and `gh api` only. Every GitHub call goes through `feature-gh.mjs`, against a REST endpoint.
- Tests never touch the network or GitHub: they use the fake gh in `installer/tests/helpers/fake-gh.mjs`, the scripted runner in `project-gh.test.mjs`, or a fake `gh` script on `PATH` in `project-settings.test.mjs`.
- Never run the suite from `git rebase --exec` or a git hook. A test runs `git init` in a temporary folder, and with the hook's `GIT_DIR` inherited it re-initialises the real repository instead.
- `installer/tests/fixtures/trunk-golden.json` is generated once, in Task 1, and never regenerated. If a later task changes a trunk scenario, the task is wrong, not the golden file.
- Kit skill text uses no backticked PascalCase term, because target repos run their own ontology check over it. Markdown in this repository runs through `node scripts/check-ontology-terms.mjs` before each commit that touches it.
- Each task ends with its own commit and push. Never batch two tasks into one commit.

## Notes for review

- **The record job also reads pull requests.** The architecture gives the `record` job `issues: write` and `contents: read` only. `record-merge` reads the merged pull request through `pulls/<n>`, which needs `pull-requests: read` in a private repository, so Task 7 adds that read-only scope. It does not widen what the job can write, so Q3 holds. If the reviewer would rather keep the architecture's list exactly, that is pushback to the architect, not a change here.
- **`refresh-landing` is a new subcommand.** The architecture's C4 `refresh` job "finds the feature's open landing pull request and re-runs its latest feature-gate run"; the command is how that job does it, so the rule lives in the kit with the others.
- **Unrecorded merges skip pushback sub-issues.** A sub-issue reopened by pushback still links the pull request that first closed it, so status would otherwise offer to record that old merge, and `record-merge` would close the reopened sub-issue. Status leaves those out (Task 22); `record-merge` can still be run by hand.

## After the build

These are not tasks. Once the build pull request merges:

1. Open the separate pull request that moves the init-repo pin in `plugins/pencils-down/skills/init-repo/SKILL.md`, tags that commit `installer-v<version>` and bumps the version, as `AGENTS.md` requires for any change under `installer/` (C9). Until then, target repos do not have project branches.
2. The user phase runs acceptance in a disposable public test repository, as the architecture's Environments section says: one project feature end to end, one trunk feature beside it, and the Q2, Q4 and Q5 timings and reachability.
