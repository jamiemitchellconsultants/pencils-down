---
feature: 88
slug: integration-branches
phase: user
sources: [01-vision.md, 02-behaviours.md, 03-architecture.md]
---

# Integration branches user guide

A full-mode feature can run on its own project branch, `project/<slug>`, instead of on the default branch. Every phase merges there, and acceptance happens there. The whole feature then reaches the default branch through one landing pull request, which cannot merge while anything is unfinished or has changed since acceptance. A feature on trunk works exactly as it always has.

| You are | Read |
| --- | --- |
| A repository admin setting up Pencils Down | [Turning project branches on](#turning-project-branches-on) |
| A feature owner | [Starting a feature](#starting-a-feature-on-a-project-branch), [Moving a trunk feature](#moving-a-trunk-feature-to-a-project-branch), [Keeping the branch current](#keeping-the-project-branch-current), [Landing](#landing-the-feature) and [Reopening acceptance](#reopening-acceptance) |
| Anyone running a phase, or an agent doing it | [Phases on a project branch](#phases-on-a-project-branch) |
| A teammate with a fix | [Other pull requests into a project branch](#other-pull-requests-into-a-project-branch) |
| A reviewer or code owner | [Reviewing the landing pull request](#reviewing-the-landing-pull-request) |

## Trunk features do not change

Nothing changes for a feature on trunk (B14, B17). Its parent issue looks the same, its phases merge into the default branch, and every command, gate and check behaves as before. Trunk and project features can run side by side in one repository: each phase merge closes only its own feature's sub-issue and moves only its own feature's gate.

Lite features always run on trunk (B21). A lite feature can be promoted to full mode and then moved; a project feature cannot be demoted to lite.

## Turning project branches on

Project branches need protecting as the default branch is, so they are offered only where `GitHub` lets init-repo protect them (B31 to B34).

1. Run init-repo, or apply its settings to an existing repository:

   ```sh
   npx --yes --package=github:jamiemitchellconsultants/pencils-down#320c2de518f154ef00debf8a3ecc7e15ffdcc49c pencils-down-github-settings --repo <owner/name>
   ```

   Alongside the default branch's protection, it creates one ruleset, `pencils-down project branches`. It gives every `project/*` branch the same rules: a pull request with one code-owner approval, the `ai-fingerprint` and `feature-gate` checks, and no force-push or deletion. Repository admins can bypass it, as they can bypass the default branch's protection. Add `--dry-run` to see the ruleset without changing anything. Running it again updates the same ruleset.
2. Read its last ruleset line. `project-branch ruleset: applied` means project branches are available. `project-branch ruleset: not available: <why>` means the repository's plan does not offer rulesets, so features there run on trunk.
3. The init-repo skill then asks where new features should run by default. Choosing project branches writes `.pencils-down/lifecycle.json`:

   ```json
   { "branchStrategy": "project" }
   ```

   Commit it like any other change. With no file, the default is trunk. Running init-repo again without a choice keeps the file as it is (B16).

## Starting a feature on a project branch

Ask the feature skill to start a feature. For a full-mode feature it asks where it runs, recommending the repository's default (B15). Or run the command yourself:

```sh
node scripts/feature.mjs start --name "Alpha" --owner <login> --project
```

- `--project` or `--trunk` chooses. With neither, the repository's default is used.
- On a project branch, `start` creates `project/<slug>` from the head of the default branch, records it on the parent issue, and prints `branch strategy: project; every phase pull request targets project/<slug>` (B1).
- It refuses, creating nothing, when the branch already exists (B2), when the repository's project branches are not protected (B34), or for a lite feature (B21). Each refusal says why, and the feature can start on trunk instead.

`node scripts/feature.mjs status --feature <n>` then shows the strategy, the branch, and how many commits it is behind the default branch (B38).

## Moving a trunk feature to a project branch

A full-mode trunk feature can move between phases (B18 to B21):

```sh
node scripts/feature.mjs move --feature <n>
```

- It creates `project/<slug>` from the default branch, records it on the parent issue, and every later phase targets it.
- Phases already merged stay on the default branch and never pass through the landing pull request. The move names them. If the build is among them, it says the feature's code is already on the default branch, and moves anyway.
- It refuses while a phase or amendment pull request is open, naming it; for a lite feature; and for a feature already on a project branch. A project feature never moves back to trunk: land it, or abandon it by closing its parent issue.

## Phases on a project branch

The persona skills read the feature's base from `status`, so they work the same way on either strategy (B3, B8, B12):

- Each phase's working branch is made from `origin/project/<slug>`, and its pull request's base is `project/<slug>`. The body still starts `Closes #<sub-issue>`.
- Earlier artefacts, ADRs, the ontology and the steering file are read from the project branch.
- The AI-Fingerprint footer is computed against `origin/project/<slug>`.

When a phase pull request merges into the project branch, the `feature-project` workflow closes its sub-issue within a few minutes and comments on the issue. The next gate then opens (B4, Q2). A phase pull request closed without merging closes nothing (B5). A phase pull request opened against the default branch fails its `feature-gate` check, which names the branch it should target (B7).

All the usual checks run on pull requests into a project branch: `feature-gate`, `ai-fingerprint`, ontology lint and the build (B11). Decision-bearing phases still carry the Narrative sections and the `narrative-required` label, and the decision history's proposal pull request targets the project branch (B13).

Pushback and amendments work as on trunk (B9). Pushback reopens the earlier phase's sub-issue. Its `feature/<slug>/<phase>-amend` pull request goes into the project branch, and its merge closes the sub-issue again.

**If a merge was not recorded** (B10). If the workflow did not run, for example during an Actions outage or for a pull request from a fork, `status` prints `unrecorded merge: #<pr> has merged, but <phase> (#<sub>) is still open` and gives the command to run:

```sh
node scripts/feature.mjs record-merge --pr <pr>
```

It closes only sub-issues of the feature whose branch the pull request merged into. Running it twice changes nothing.

## Other pull requests into a project branch

A teammate's fix into a project branch is checked as an ordinary pull request into the default branch would be (B39). It closes no sub-issue and moves no gate. If its body names an issue that is not one of this feature's sub-issues, that issue stays open, and a comment on the pull request says which reference was ignored and why (B6).

Once acceptance is done, any such merge blocks landing until acceptance is redone (see [Reopening acceptance](#reopening-acceptance)).

## Keeping the project branch current

Nothing syncs on its own or on a schedule, and being behind the default branch fails no check (B37). When you want the default branch's changes, ask the feature skill to sync (B35). It:

1. makes `feature/<slug>/sync-<yyyymmdd>` from the project branch and merges the default branch into it;
2. if there are conflicts, names the conflicting files and stops, leaving them to the people who own them;
3. otherwise opens a sync pull request into `project/<slug>`.

The sync pull request's `feature-gate` check reads `sync pull request into project/<slug>: not a phase pull request, so only frontmatter is checked`. Other features' artefacts and ADRs it brings in pass when their frontmatter is valid (B36). It is reviewed and merged like any other pull request, and it never reopens acceptance (B26).

## Accepting a project feature

The user phase accepts the project branch, deployed by the repository's own means. `05-acceptance.md` names the branch and the commit that was accepted (B22). For a project feature, the user phase leaves the parent issue open, because the landing pull request closes it.

## Landing the feature

Ask the feature skill to land the feature (B23). It:

- warns if the repository does not allow merge commits, because a squash or rebase landing drops the branch's commits and the merge commits its decision history cites;
- opens one pull request from `project/<slug>` into the default branch, whose body starts `Closes #<parent>`, asks for a merge commit and ends with the AI-Fingerprint footer, with no `narrative-required` label;
- stops. It never merges it.

You can open it at any time. Its `feature-gate` check says whether it can merge (B24 to B27):

| The check says | Why | What to do |
| --- | --- | --- |
| `<phase> (#<n>) is not done.` | A phase, acceptance included, has not merged | Finish it |
| `<phase> (#<n>) has pushback.` | A phase is reopened | Merge its amendment and run `clear-pushback` |
| `#<pr> (<head>) merged into project/<slug> after acceptance, so it was not accepted.` | Something other than a sync or a decision-history proposal merged after acceptance | Reopen acceptance |
| `<file> reuses ADR number <n>, which <other> already has on <default>.` | Another feature took the number first | Renumber the ADR on the project branch |
| `landing feature #<n> from project/<slug>: ready` | Nothing blocks it | A code owner reviews and merges it |

The check runs again whenever the project branch changes, a sub-issue is reopened, or a sub-issue gets the `pushback` label. A code-owner approval given before it failed does not let it merge.

Two things need a hand after the landing pull request is open:

- **After `clear-pushback`,** removing the label runs nothing, so the check still shows the pushback. Re-run it with `node scripts/feature.mjs refresh-landing --issue <n>`, or re-run the `feature-gate` job from the pull request's Checks tab.
- **After any merge into the project branch,** the landing diff changes, so the AI-Fingerprint footer is stale. Recompute it against the default branch, as AGENTS.md describes, and edit the footer in the pull request's body.

When it merges (B28):

- the parent issue closes;
- `status` reports `landed: every commit on project/<slug> is on <default>, and the feature is done`;
- every commit on the project branch, including each merge commit the decision history cites, is on the default branch (Q5).

The branch is left in place and stays protected from deletion. An admin may remove it when the team wants (B30). Any later pull request into it fails `feature-gate` with `project/<slug> takes no more work: its feature has landed or been closed. New work needs a new feature.` (B29).

## Reopening acceptance

When anything other than a sync or a decision-history proposal merges after acceptance, the landing check names it (B25). To accept again, ask the feature skill to reopen acceptance, or run:

```sh
node scripts/feature.mjs pushback --feature <n> --from user --to user --body-file <file>
```

The landing check then fails within a few minutes (Q4). The user phase runs again in amendment mode. Its amendment pull request into the project branch is the new acceptance, and once it merges, the landing check passes again.

## Reviewing the landing pull request

- Its diff is everything the feature changes. Each phase's decisions are already recorded, so it carries no Narrative sections.
- Merge only when `feature-gate` passes, and use **Create a merge commit**, so the branch's history survives.
- Being behind the default branch does not fail the check. `GitHub` shows any conflicts, and the default branch's own checks run on the merge result.

Integration branches are verified on Linux with Node 20 in CI, and in acceptance on macOS with Node 26 and `GitHub` Actions on Ubuntu. Windows and coding agents other than Claude Code are supported by design but not yet verified.
