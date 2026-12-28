---
name: init-repo
description: >
  Set a repository up for Pencils Down, gated feature delivery by AI agents that stop at every
  boundary for review: a canonical AGENTS.md plus thin pointer files for the other AI agents,
  Project Narrative, the ontology kit, the AI-fingerprint protocol, a docs-skipping .NET build
  workflow, CODEOWNERS, the feature lifecycle persona skills with their feature-gate check, and
  GitHub branch protection requiring a code-owner approval. Use whenever the user wants to set up,
  bootstrap, initialise, scaffold or "apply the usual setup to" a new or existing repo, or invokes
  /init-repo — even if they only name one piece of it (for example "add narrative and protect main
  to this repo"), because the pieces depend on each other.
---

# init-repo

Applies the Pencils Down baseline so a new repository does not need the setup redone by hand. The
installer carries the files it lays down, with its own copies of the Project Narrative and ontology
kit installers, so every run uses the same reviewed code. The GitHub settings are applied through
`gh`.

## The commands

In the steps below, `<init>`, `<github-settings>` and `<narrative>` stand for these commands. Write
the whole command out each time you run it:

| Placeholder | Command |
| --- | --- |
| `<init>` | `npx --yes --package=github:jamiemitchellconsultants/pencils-down#e9d475dc40b1181004ad0f9a163f1d3b1d406dfb pencils-down-init` |
| `<github-settings>` | `npx --yes --package=github:jamiemitchellconsultants/pencils-down#e9d475dc40b1181004ad0f9a163f1d3b1d406dfb pencils-down-github-settings` |
| `<narrative>` | `npx --yes --package=github:jamiemitchellconsultants/pencils-down#e9d475dc40b1181004ad0f9a163f1d3b1d406dfb pencils-down-narrative` |

All three come from one package, the Pencils Down installer, which `npx` fetches from GitHub at one
pinned commit. The first run needs `npm` and network access to GitHub.

## Why it is a skill and not a template repo

A GitHub template copies files only. It would miss the labels, branch protection, required check and
Actions permissions, it would freeze the Narrative and ontology scripts at the copy date, and it
would carry another project's Narrative history and ontology. Do not shortcut by cloning a
repository that already has the baseline.

## 1. Gather inputs

First run `node --version`. If Node is missing or its major version is below 24, show the user
exactly this message, then stop, and change nothing in the repository:

> Pencils Down needs Node 24 or later. Install Node 24, the current LTS, then run init-repo again.

The npm 10 that Node 20 and 22 bundle cannot install from a pinned commit, so every command below
would fail.

Take what you can from the repo (directory name, README, git remote, `gh api user`); ask only for
what is missing:

- **Project name** and a **one-line description** (goes in `AGENTS.md`).
- **GitHub owner handle** for CODEOWNERS (`gh api user --jq .login` if the user is the owner).
- **Stack**: `dotnet` (default, adds the build workflow) or `none`.
- **Is the repo new and empty, or does it already have code and a protected `main`?** This decides
  how the baseline lands (step 5).
- Whether to also apply the **GitHub settings** now. They change shared state, so get an explicit
  yes before running step 4. That step also needs the owner's own answer on the admin bypass.

## 2. Apply the files

```bash
<init> --target <repo> --name <Name> --description "<one line>" --owner <handle> [--stack none] [--dry-run]
```

For a repo that already has the baseline and only needs the feature lifecycle kit added or
refreshed, run `<init> --target <repo> --skills-only`. It needs no other options, runs no installers (so it leaves the ontology scripts as they are), and prints the AGENTS.md section to
merge if the repo's AGENTS.md does not have it yet.

Run `--dry-run` first on an existing repo. The script never overwrites the baseline files, except two sets of files it refreshes: the lifecycle kit, and the ontology kit's
`build-ontology.mjs`, `check-ontology-terms.mjs`, `ontology-config.mjs` and `owl-ontology.mjs` in `scripts/`. Local edits to those are replaced, so commit or move them first. It
reports each file as `created` or `kept` (`updated` for a refreshed file that changed). If `AGENTS.md` already existed, merge the missing sections from
the template by hand rather than replacing the user's instructions: the script prints the path of
the template on this machine, so read it there. It runs its own copies of the Narrative and ontology
kit installers. To try another checkout of either, pass `--narrative <checkout>` or
`--ontology-kit <checkout>`.

On an existing repo that already deploys somewhere, review the seeded `docs/architecture-baseline.md` with the user before the first feature reaches the architect, and change it to match what is built: it describes the house standard, not this repo.

What it lays down, and why each piece exists:

| Piece | Why |
| --- | --- |
| `AGENTS.md` + pointer files | One canonical instruction file; every other agent's file only points at it, because a stale copy is worse than none. |
| Project Narrative (installer) | Deterministic decision history; the `narrative-required` label plus three PR body sections. A workflow file this run writes names the Narrative action by commit, not by a tag that can move. |
| Ontology kit (installer) | `docs/ontology.ttl` is the source, `docs/ontology.md` is generated, and a CI term check stops vocabulary drifting. The check runs as a step of `feature-gate`, so the kit's own `ontology-lint.yml` is removed when it writes one. A later run refreshes the kit's four scripts and keeps `ontology.config.json` and the ontology. |
| AI fingerprint protocol + PR template footer | Every PR body carries a hash of the branch diff, checked by a step of `feature-gate`. Narrative proposal PRs opened by `github-actions[bot]` on `automation/narrative-pr-*` are exempt; the bot cannot know the hash and its later body edit does not re-run the check. |
| `dotnet-build.yml` (.NET only) | Skips docs-only changes with `paths-ignore`, cancels superseded runs, `no-build-check` label as an opt-out. Deliberately not a required check: a path-filtered required check that never runs leaves a PR pending forever. |
| `docs/architecture-baseline.md` (.NET only) | The house deployment standard (Blazor WebAssembly, PostgreSQL, OIDC, Docker locally, AWS with Terraform) that `feature-architect` starts from, so a user without architecture skills is asked only where a feature leaves it. Written only when missing; after that the repo owns it. |
| `CODEOWNERS` | With branch protection, requires the owner's approval. |
| Feature lifecycle kit | The persona skills (`feature`, `feature-po`, `feature-analyst`, `feature-architect`, `feature-dev`, `feature-user`, `feature-park`) copied into `.claude/skills/`, `.agents/skills/` and `.kiro/skills/` so Claude Code, GitHub Copilot, Codex, opencode and Kiro all find them; `scripts/feature*.mjs`, which hold every gate rule; the `feature-gate` workflow; and the `feature-project` workflow, which records phase merges into a project branch and keeps its landing check fresh. Like the ontology kit's scripts, and unlike everything else here, it is **overwritten** on each run (reported `updated`), because the copies must match this marketplace. opencode reads both `.claude/skills/` and `.agents/skills/`; the copies are identical and opencode keeps one per name (logging a duplicate warning), so this is harmless. |

## 3. Replace the placeholder ontology

The installer seeds `Example*` rows. Read `ontology-seeding.md`, in the folder that holds this
`SKILL.md`, and replace the rows as it says before committing: record vocabulary the repository
already uses, do not design the domain. Edit `docs/ontology.ttl` (never
the generated `.md`), run `node scripts/build-ontology.mjs`, and drop entries from `sections.required` in
`ontology.config.json` that would otherwise be empty. If the repo has no code yet, seed only the
concepts its README names, and say in each description what is undecided. If the domain is truly
indeterminate, ask the user instead of inventing one.

Then verify from the repository's root, all three must pass:

```bash
node scripts/build-ontology.mjs --check
node scripts/check-ontology-terms.mjs
<narrative> check
```

## 4. GitHub settings (only with the user's yes)

Before you run it, ask the owner this as a question of its own, apart from the yes to the settings:
should repository admins be able to bypass the protection? Give both consequences:

- **Off:** the rules hold for everyone. GitHub lets nobody approve their own pull request, so an
  only code owner cannot merge their own pull requests until someone else is a code owner too.
- **On:** any repository admin can merge without a code owner's approval or with a failing check, so
  the gates bind admins only by habit.

The question has no default, and only the owner can answer it:

- A yes to the settings is not an answer to it.
- Never choose for the owner, even when they are the only code owner or one answer looks obviously
  right. Do not pick one now and offer to change it later.
- If you cannot ask, or have no answer, skip the whole of step 4, `--dry-run` included. Finish the
  other steps, then end by asking the question and saying that the GitHub settings are not applied.

```bash
<github-settings> --repo <owner/name> --admin-bypass <on|off> [--stack none] [--dry-run]
```

Creates the labels (including `feature`, `side-issue`, `pushback`, `gate-override` and the five
`phase:` labels), sets Actions workflow permissions (Narrative opens PRs), and protects the
default branch: PR required, one code-owner approval, `feature-gate` (which also runs the
AI-fingerprint and ontology checks) required, no force-push or deletion. The branch must already exist on the
remote. It also creates or updates one ruleset, `pencils-down project branches`, that gives every
`project/*` branch the same rules. The owner's answer on the admin bypass applies to both. Report what changed; you cannot see GitHub's UI, so rely on the script's output.

Then ask where new features should run by default: on trunk (recommended), or each on its own
project branch. Offer project branches only when the script printed
`project-branch ruleset: applied`. Otherwise say why they are not available, from its
`project-branch ruleset: not available:` line, and keep trunk. On a choice of project branches, record it with
`<init> --target <repo> --skills-only --branch-strategy project`,
which writes `.pencils-down/lifecycle.json` for the commit in step 5. Each feature can still choose when it starts.

## 5. Land it

Commit in logical pieces (steering files, Narrative, ontology, workflows, CODEOWNERS), with the
repository's own commit conventions. Only commit, push and open PRs when the user asked for it.

- **Existing repo with a protected `main`:** branch, push, open a PR. The PR is mechanical, so no
  `narrative-required` label and delete the three Narrative sections from the body.
- **Brand-new empty repo:** the very first commit has to go straight to `main` (nothing to branch
  from and no protection yet). Push it, then run step 4, then work by PR from then on.

Every PR body needs the fingerprint footer, and supplying a body replaces the template, so carry it
yourself:

```bash
MB=$(git merge-base origin/main HEAD)
git diff "$MB" HEAD | shasum -a 256 | cut -c1-12     # macOS; sha256sum elsewhere
# end the body with a "## PR Metadata" heading, then:  AI-Fingerprint: sha256:<12 hex>
```

The heading goes after the three `## Narrative ...` sections. The Narrative action reads each
section until the next level-two heading, so a footer after only a horizontal rule ends up in the
recorded consequences.

Recompute after every push that changes `HEAD`. Lint the drafted body before creating the PR:
`node scripts/check-ontology-terms.mjs --also <body-file>`, since a backticked PascalCase term that
is not in the ontology fails CI.

## Things that will go wrong if forgotten

- The Narrative maintenance workflow fires on merge only. A decision-bearing PR needs the label and
  the three `## Narrative ...` sections before merge; it cannot be repaired afterwards.
- `Narrative.md` is generated. Merge conflicts in it are resolved by recompiling
  (`<narrative> compile`), never by hand.
- The owner cannot approve their own PR. Merging it needs another code owner's approval, or the admin
  bypass if they turned it on in step 4.
- Run step 2 again to bring the ontology kit's scripts up to the version this skill carries;
  adopter-owned files are left alone.
- The older `/init-ontology` skill uses a different layout (`DevNotes/Ontology/`). This skill uses
  the kit's `docs/ontology.*`; do not run both.
- A persona skill or `scripts/feature*.mjs` changed inside a target repo is overwritten by the next
  run. Ask for the change in the pencils-down repository's issues instead, then refresh with
  `--skills-only` once a release has it.
- The lifecycle scripts and persona skills use GitHub REST endpoints through `gh api` so they
  can run in Claude Code cloud sessions.
- `feature-gate` becomes a required check in step 4. Install the kit (step 2) before applying the
  settings, or every pull request waits for a check that never runs.
- A repository set up before `feature-gate` ran the AI-fingerprint and ontology checks still has
  `.github/workflows/ai-fingerprint.yml` and `.github/workflows/ontology-lint.yml`, and the
  installer says so. Re-run step 4 first, question included, so only `feature-gate` is required, then
  refresh the kit with `--skills-only` and delete both workflows in one pull request. In the
  other order that pull request, and every one after it, waits for an `ai-fingerprint` check
  that no workflow runs any more.
- A repository set up before the footer had its `## PR Metadata` heading has a PR template whose
  footer follows a `---` divider, so every narrative entry carries the footer. Refresh with
  `--skills-only`: it puts the heading in place of that divider, and says so when the repo's
  AGENTS.md still describes the footer without it. Merge that rule from the template by hand.
- `feature-gate` runs on pull-request events only, so after a pushback or a checklist change the
  open pull requests' checks stay as they were until re-run (`gh run rerun`) or the branch is pushed.

## Keeping this skill current

The installer, the files it lays down and its copies of the Narrative and ontology kit installers all
come from one release. Update the plugin to get a newer one, then run step 2 again in each repository.
