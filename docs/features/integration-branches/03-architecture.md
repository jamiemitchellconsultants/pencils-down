---
feature: 88
slug: integration-branches
phase: architect
sources: [01-vision.md, 02-behaviours.md]
---

# Integration branches architecture

Integration branches are built from changes to the `LifecycleKit` and init-repo. There is no service and nothing is hosted.
- The feature commands learn a feature's base branch from the parent issue's marker.
- The `feature-gate` check learns the landing rules.
- One new workflow records phase merges into a `ProjectBranch` and keeps the landing check fresh.
- The persona skills read their base branch from status instead of assuming `main`.
- init-repo adds one ruleset that protects every `ProjectBranch`.

A trunk feature's marker has no base, so every path it takes is the path it takes today (Q1).

There is no `docs/architecture-baseline.md` in this repository. What is built decides the shape:
- the gh-only `GitHub` adapter in `feature-gh.mjs`;
- the `feature-gate` workflow, which runs from the base commit;
- `apply-github-settings.sh`;
- the dependency-free `node --test` suite;
- ADRs 0001 to 0004, from the catalog consult.

The feature owner decided the `ProjectBranch` name and how acceptance is reopened. Everything else is the architect's call, listed below so it can be overturned in review.

## Components

| # | Component | Responsibility | Behaviours and qualities served |
| --- | --- | --- | --- |
| C1 | Feature model, `scripts/feature-lib.mjs` (kit) | The parent marker gains an optional `base`: `<!-- feature: slug=<slug> mode=full base=project/<slug> -->`. With no `base` the feature is trunk, and the marker reads exactly as it does today (0005). `parseParent` returns the base; `setParentBase` adds it. `projectBranchFor(slug)` returns `project/<slug>`. The landing rules are pure functions over the feature state and a list of merged pull requests: which phases block landing, which merges since acceptance count, which heads are exempt (`feature/<slug>/sync-*`, `automation/narrative-pr-*`), and which added ADR numbers collide (0007, 0010). Acceptance is measured from the merge time of the latest pull request merged into the `ProjectBranch` that closes the user sub-issue: the user phase pull request, or a later user-phase amendment. | B4, B7, B14, B17, B21, B24, B25, B26, B29, B36, B39, Q1 |
| C2 | `GitHub` adapter, `scripts/feature-gh.mjs` (kit) | New REST calls, all through `gh api`: the default branch; whether a branch exists; creating a branch from the default branch's head (`POST git/refs`); whether an active ruleset protects `refs/heads/project/*` (0008); pull requests merged into a base since a time; an open pull request from a head into a base; how far one branch is behind another (`compare`); whether the repository allows merge commits; and re-running a pull request's latest `feature-gate` run. `viewPr` also returns `base`, `merged` and `mergedAt`, and `loadFeature` returns the base. | B1, B2, B4, B6, B10, B18, B23, B27, B28, B34, B38, Q7 |
| C3 | Feature commands, `scripts/feature.mjs` (kit) | `start` takes `--project` or `--trunk`. With neither, it reads the repository default from `.pencils-down/lifecycle.json`, and with no file it uses trunk. A project start in lite mode is refused. A project start checks that the ruleset exists and that the branch does not, before anything is created. It then creates the branch, then the issues with the marker's `base` (0005). New `move --feature <n>` (B18 to B21). New `record-merge --pr <n>` closes the sub-issues a merged pull request names, but only those of the feature whose `ProjectBranch` is its base, and comments on any reference it ignores. It is idempotent (0006). `status` adds the strategy, the branch, how far it is behind, any merged but unrecorded phase pull request with the `record-merge` command to run, and "landed" for a closed project feature. `pushback` also accepts `--from user --to user` for a project feature, which is how acceptance is reopened (0007). `gate-pr` gains the base rule, the sync and teammate classification, the landed-branch rule and the landing check (0007). | B1, B2, B4, B5, B6, B7, B10, B14, B15, B17 to B21, B24 to B29, B34, B36, B37, B38, B39 |
| C4 | Project workflow, `.github/workflows/feature-project.yml` (kit) | Runs on `pull_request: [closed]` and `issues: [reopened, labeled, unlabeled]`; it never uses `pull_request_target` (0006). Job `record` runs only for a merged pull request whose base starts with `project/`: it checks out the merge commit and runs `feature.mjs record-merge`, with `issues: write`, `pull-requests: write` and `contents: read` only. `GitHub` needs `pull-requests: write` for the comment on a pull request whose references it ignored (B6); acceptance found that `issues: write` alone is refused. Job `refresh` has two independent triggers, and neither depends on `record` succeeding or running. On a merged pull request into `project/*`, it runs once `record` has finished, whatever its result. On a sub-issue reopened, or gaining or losing the `pushback` label (so `clear-pushback` refreshes it too), it runs on its own, with no `record` job in that run. Either way it finds the feature's open `LandingPullRequest` and re-runs its latest `feature-gate` run, with `actions: write` and read access to the rest. A run still in progress cannot be re-run, and may have read the old state, so it waits for that run to finish (up to five minutes) and then re-runs it. | B4, B5, B6, B27, Q2, Q3, Q4 |
| C5 | Gate workflow, `.github/workflows/feature-gate.yml` (kit) | Unchanged triggers. Because the `LandingPullRequest`'s head is the `ProjectBranch`, every merge into that branch is a `synchronize` event on it, so the landing check re-runs on its own. C4's `refresh` covers pushback and recorded merges. | B24, B25, B27, Q4 |
| C6 | Skills (kit): `feature/templates/persona-common.md`, `feature`, `feature-analyze`, `feature-user`, `feature-architect` | persona-common: read the base from `feature.mjs status`, make the phase branch from `origin/<base>`, open the pull request with `base=<base>`, and compute the fingerprint against `origin/<base>`. The trunk wording stays as it reads today. feature: ask trunk or project branch at start, recommending the repository default; describe moving, syncing (`feature/<slug>/sync-<yyyymmdd>` from the `ProjectBranch`, merge `origin/<default>`, open a `SyncPullRequest`, leave conflicts to people) and landing. Landing opens the `LandingPullRequest` with `Closes #<parent>`, no narrative-required label and a line asking for a merge commit, warns when the repository does not allow merge commits, and stops (0009). It also says how to reopen acceptance. feature-analyze: read from the feature's base. feature-user: accept the `ProjectBranch` and name the accepted commit in `05-acceptance.md`; for a project feature, leave the parent issue open when all phases are done, because the `LandingPullRequest` closes it (B28), and the landing check and `record-merge` need an open feature. feature-architect: number a new ADR after the highest number on the default branch and on every `project/*` branch (0010). | B3, B8, B9, B12, B15, B18, B22, B23, B28, B35, B37 |
| C7 | init-repo: `installer/scripts/apply-github-settings.sh`, `installer/scripts/init-files.mjs`, `installer/assets/AGENTS.md.tmpl`, `plugins/pencils-down/skills/init-repo/SKILL.md` | The settings script creates or updates one ruleset named `pencils-down project branches` for `refs/heads/project/*`. Its rules match the default branch's protection: a pull request with one code-owner approval, `ai-fingerprint` and `feature-gate` required, no force-push, no deletion, and repository admins as the bypass (0008). It finds the rule by name, so a second run updates it. `--dry-run` prints it. When `GitHub` refuses rulesets, it says so and why, and carries on with the rest. `init-files.mjs --branch-strategy project` writes `.pencils-down/lifecycle.json`, and an existing file is kept when no option is given. The init-repo skill asks for the default after the settings step, and passes `project` only when the settings step reported the ruleset applied. The `SteeringFile` template's fingerprint recipe uses `origin/<base>`, where base is the pull request's base. | B11, B12, B16, B30, B31, B32, B33, B34, Q6 |
| C8 | Tests, `installer/tests/` | Fake-gh tests for every new command and gate rule. A trunk regression test records the gh calls and output of `start`, `status`, `gate`, `tick`, `handoff`, `pushback` and `gate-pr` for a trunk feature, before and after, and requires them to be identical. The ruleset JSON and the default branch protection JSON are compared field by field. A workflow test checks that C4 never uses `pull_request_target` and that each job's permissions are as listed. Node 20, Linux, no network, as today. | Q1, Q3, Q6, Q7 |
| C9 | Release | Moves the init-repo pin so target repositories receive C1 to C7, as the catalog consult did. | B11, B31 |

## Structure

```mermaid
flowchart LR
  subgraph dev["Developer or agent"]
    skills["Skills (C6)"]
    cli["feature.mjs (C3)<br/>feature-lib (C1), feature-gh (C2)"]
  end
  subgraph gh["GitHub"]
    issues[("Parent issue marker<br/>base=project/slug<br/>+ phase sub-issues")]
    main[["default branch"]]
    proj[["project/slug<br/>ruleset (C7)"]]
    phasepr["phase / amendment PR"]
    syncpr["SyncPullRequest"]
    fixpr["teammate fix PR"]
    landpr["LandingPullRequest"]
    gate["feature-gate (C5)"]
    projwf["feature-project.yml (C4)"]
  end
  skills --> cli
  cli -- "start / move: create branch" --> proj
  cli -- "marker, pushback, status" --> issues
  phasepr --> proj
  syncpr --> proj
  fixpr --> proj
  main -. "merged into a sync branch" .-> syncpr
  proj --> landpr --> main
  proj -- "merged PR closed event" --> projwf
  projwf -- "record-merge: close sub-issue" --> issues
  issues -- "reopened / pushback" --> projwf
  projwf -- "re-run" --> gate
  gate -- "checks" --> phasepr
  gate -- "landing rules" --> landpr
```

### What gate-pr does with each pull request

| Pull request | How it is recognised | What the check does |
| --- | --- | --- |
| Landing | Head is `project/<slug>`, base is the default branch, and an open feature has that base | Fails while any phase is not done or is in pushback (B24). Fails for each pull request merged into the branch after the latest merged pull request that closes the user sub-issue, whose head is not exempt (B25, B26). Fails when an ADR the branch adds reuses a number on the default branch (0010). Otherwise passes. |
| Into a landed branch | Base is `project/<slug>` and no open feature has that base | Fails: the feature has landed or closed, and new work needs a new `Feature` (B29). |
| Sync | Head starts `feature/<slug>/sync-` and base is `project/<slug>` | Not a phase pull request. Runs the frontmatter check only (B36). |
| Phase or amendment | Closes a sub-issue, or touches `docs/features/<slug>/`, as today | As today, plus: fails when the base is not the feature's base (B7). |
| Anything else, including a teammate's fix | None of the above | Passes, as today (B39). |

Being behind the default branch fails nothing (B37).

## Deployment and runtime

### Infrastructure needs

| Need | What the behaviours imply | Answer |
| --- | --- | --- |
| Who signs in | The feature owner and teammates, with their own `GitHub` accounts; workflows use the repository's token. | No new accounts. `gh` as signed in on the machine; `GITHUB_TOKEN` in Actions with per-job permissions (Q3). Architect's call. |
| Stored files | The repository default; the base of each feature. | The default lives in a committed `.pencils-down/lifecycle.json`, reviewed like any other change; each feature's base lives in its parent issue's marker, because issues hold status (0005). Architect's call. |
| Outgoing messages | A comment when a reference is ignored (B6). | A pull request comment. No email. |
| Scheduled or background work | Recording merges and refreshing the landing check; syncing is never scheduled (B37). | Event-driven Actions jobs (C4); nothing runs on a timer. |
| External systems | `GitHub` issues, pull requests, rulesets and Actions; `ProjectNarrative`. | `GitHub` REST through `gh`; `ProjectNarrative` unchanged (B13). |
| Phones, offline use | None. | None. |
| Who must reach it, and from where | Anyone with write access to the repository. | As today. |
| Scaling | A handful of features and pull requests per repository. | Paginated REST listing, filtered by base; no cache. |
| Availability | A missed workflow run must not lose a phase (B10). | `status` finds unrecorded merges and gives the `record-merge` command; the command is idempotent (Q2). |
| Retention and recovery | Decision history evidence must survive landing (Q5). | Landing with a merge commit (0009); project branches cannot be deleted except by an admin (B30). |
| Security and privacy | Least privilege (Q3); nothing from a fork runs with write access. | `pull_request`, not `pull_request_target`, so fork pull requests get a read-only token and their merges are recovered through `status` (0006). The gate still runs from the base commit, so a pull request cannot rewrite its own gate. |

### Environments

| Environment | Where and how it runs | Who can reach it |
| --- | --- | --- |
| Feature work in a target repo | `node scripts/feature.mjs …` and the skills, on a laptop or in a cloud agent session, with Node 20 and a signed-in `gh`. | Whoever runs a phase. |
| `GitHub` Actions in a target repo | `feature-gate.yml` on every pull request; `feature-project.yml` on merged pull requests into `project/*` and on reopened or `pushback`-labelled issues. Ubuntu, Node 20. | Triggered by `GitHub`; no secrets beyond `GITHUB_TOKEN`. |
| This repository's CI | `tests.yml`, `node --test installer/tests/*.test.mjs`, Node 20, no network. | Pull requests and `main`. |
| Acceptance | A disposable public test repository under the feature owner's account, set up with init-repo from the branch's installer, running one project feature end to end and one trunk feature beside it. | The feature owner. |

### Adapters

| Concern | Laptop or agent session | `GitHub` Actions | Tests |
| --- | --- | --- | --- |
| `GitHub` API | `gh api` as the signed-in user | `gh api` with `GITHUB_TOKEN` | A fake gh runner recording every call |
| Repository default | `.pencils-down/lifecycle.json` in the working tree | not read | A temp folder |
| Ruleset | Read by `start` and `move`; written by `apply-github-settings.sh` | not read | JSON compared with the default branch protection |

### The architect's calls

- **The base lives in the parent marker (0005).** A feature's branch is on its issue, where its status already is, and a trunk marker is unchanged.
- **The repository default is a committed file (0005).** Changing it goes through review, and the agent can read it with no network.
- **`pull_request` closed, not `pull_request_target` (0006).** `GitHub` now blocks `pull_request_target` by default in public repositories. `pull_request` gives fork pull requests no write access, so it also meets Q3.
- **The landing check lives in `feature-gate` (0007).** It is already a required check on the default branch, so no new required check is needed.
- **Acceptance is reopened with `pushback --from user --to user` (0007).** This reuses amendment mode, the `pushback` label and `clear-pushback` unchanged. The feature owner chose a command over automation.
- **Acceptance time is the user-phase merge, not the sub-issue's close (0007).** The close follows the merge by a minute or two, and a fix merged in that gap must count as after acceptance.
- **Exempt merges are recognised by head branch (0007).** The heads are `feature/<slug>/sync-*` and `automation/narrative-pr-*`. A sync that carries other changes is the accepted gap U20 records.
- **One ruleset by name (0008).** It is idempotent, it can be checked by `start`, and repository admins bypass it as they bypass the default branch's protection.
- **Merge-commit landing, asked for and not enforced (0009).** This is supportive, not prescriptive: the skill asks for a merge commit and warns when the repository does not allow one, but it never refuses.
- **ADR numbers are reserved across branches, with a landing check as the safety net (0010).**
- **Acceptance runs in a disposable test repository.** Proving the ruleset and the landing check needs a repository whose settings can be changed freely.

## Traceability

| Id | Served by |
| --- | --- |
| B1 | C2 branch creation and ruleset check; C3 `start --project`; C1 marker |
| B2 | C2 branch exists; C3 `start` and `move` check before creating anything |
| B3 | C6 persona-common reads the base and targets it |
| B4 | C4 `record`; C3 `record-merge`; C1 `isDone` |
| B5 | C4 runs `record` only for merged pull requests |
| B6 | C3 `record-merge` checks each reference's parent and comments |
| B7 | C3 `gate-pr` base rule |
| B8 | C6 persona-common and feature-analyze read from the base |
| B9 | C6 amendment branches from the base; C4 records their merge; `clear-pushback` unchanged |
| B10 | C3 `status` finds unrecorded merges; C3 `record-merge` |
| B11 | Existing workflows run on every pull request; C7 ruleset requires `ai-fingerprint` and `feature-gate`; the AI-fingerprint workflow already uses the pull request's base |
| B12 | C6 persona-common; C7 `SteeringFile` template |
| B13 | `ProjectNarrative` unchanged: it already proposes against the merged pull request's base; C8 acceptance run |
| B14 | C1 no base means trunk; C8 trunk regression test |
| B15 | C6 feature skill asks; C3 `start` options and default |
| B16 | C7 `init-files.mjs --branch-strategy`; C7 init-repo skill order |
| B17 | C3 `record-merge` scoped to the base's feature; C1 per-feature base |
| B18 | C3 `move`; C2 branch creation; C6 feature skill |
| B19 | C3 `move` checks for an open linked pull request |
| B20 | C3 `move` refuses a project feature |
| B21 | C3 `start` and `move` refuse lite; `promote` unchanged |
| B22 | C6 feature-user |
| B23 | C6 feature skill landing; C2 merge-commit setting |
| B24 | C3 `gate-pr` landing rule; C1 landing functions |
| B25 | C1 merges since the latest user-phase merge; C3 `gate-pr`; C3 `pushback --from user --to user` |
| B26 | C1 exempt heads |
| B27 | C5 `synchronize` on the landing head; C4 `refresh`, on its own triggers |
| B28 | `GitHub` closes the parent through `Closes #<parent>`; C6 feature-user leaves a project feature's parent open; C3 `status` reports landed; 0009 |
| B29 | C3 `gate-pr` landed-branch rule |
| B30 | C7 ruleset deletion rule with admin bypass; nothing in C3 deletes a branch |
| B31 | C7 ruleset |
| B32 | C7 ruleset |
| B33 | C7 find by name, update; `--dry-run` |
| B34 | C7 reports a refused ruleset and withholds the default; C2 ruleset check; C3 `start` and `move` refuse |
| B35 | C6 feature skill sync |
| B36 | C3 `gate-pr` sync classification; existing frontmatter check |
| B37 | C3 `gate-pr` ignores being behind; no workflow syncs |
| B38 | C2 `compare`; C3 `status` |
| B39 | C3 `gate-pr` passes other pull requests; C1 counts them after acceptance |
| Q1 | C1 no base means today's paths; C8 trunk regression test |
| Q2 | C4 `record` on the merge event; C3 `record-merge` idempotent |
| Q3 | C4 per-job permissions on `pull_request`; C8 workflow test |
| Q4 | C5 `synchronize`; C4 `refresh` after `record`, and on reopened issues and on issues gaining or losing the `pushback` label |
| Q5 | 0009 merge commit; B30 no deletion; C8 acceptance run checks reachability |
| Q6 | C7 ruleset mirrors the protection JSON; C8 comparison test |
| Q7 | C2 gh-only; C8 runs on Node 20 with no new dependency |

## Decisions

- [0005 — A feature's base lives in its parent issue marker, and the repository default in a committed file](../../adr/0005-feature-base-in-parent-marker.md)
- [0006 — Phase merges into a project branch are recorded by a pull_request closed workflow](../../adr/0006-record-phase-merges-on-pull-request-closed.md)
- [0007 — The landing check is part of feature-gate](../../adr/0007-landing-check-in-feature-gate.md)
- [0008 — One repository ruleset protects every project branch](../../adr/0008-project-branch-ruleset.md)
- [0009 — A feature lands with a merge commit, asked for rather than enforced](../../adr/0009-land-with-a-merge-commit.md)
- [0010 — ADR numbers are reserved across the default branch and every project branch](../../adr/0010-adr-numbers-across-branches.md)
