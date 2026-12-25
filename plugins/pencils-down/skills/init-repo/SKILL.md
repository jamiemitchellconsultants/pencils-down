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
installer and the files it lays down live in the `installer/` folder of the pencils-down
repository. This skill runs them with `npx` from GitHub at a pinned commit, so every run uses the
same reviewed code; the first run needs `npm` and network access to GitHub. Narrative and the
ontology kit come from their own installers so they stay current; the GitHub settings are applied
through `gh`.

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
  yes before running step 4.

## 2. Apply the files

```bash
npx --yes --package=github:jamiemitchellconsultants/pencils-down#87ea8731cd6c75aef5dbaeef2e51b01173ca4d00 pencils-down-init \
  --target <repo> --name <Name> --description "<one line>" --owner <handle> [--stack none] [--dry-run]
```

For a repo that already has the baseline and only needs the feature lifecycle kit added or
refreshed, run `npx --yes --package=github:jamiemitchellconsultants/pencils-down#87ea8731cd6c75aef5dbaeef2e51b01173ca4d00 pencils-down-init
--target <repo> --skills-only`. It needs no other options, runs no installers (so it leaves the ontology scripts as they are), and prints the AGENTS.md section to
merge if the repo's AGENTS.md does not have it yet.

Run `--dry-run` first on an existing repo. The script never overwrites the baseline files, except two sets of files it refreshes: the lifecycle kit, and the ontology kit's
`build-ontology.mjs`, `check-ontology-terms.mjs`, `ontology-config.mjs` and `owl-ontology.mjs` in `scripts/`. Local edits to those are replaced, so commit or move them first. It
reports each file as `created` or `kept` (`updated` for a refreshed file that changed). If `AGENTS.md` already existed, merge the missing sections from
the template by hand rather than replacing the user's instructions. Read the template at the pinned
commit with `gh api -H "Accept: application/vnd.github.raw"
"repos/jamiemitchellconsultants/pencils-down/contents/installer/assets/AGENTS.md.tmpl?ref=87ea8731cd6c75aef5dbaeef2e51b01173ca4d00"`. It uses the
Narrative and ontology kit checkouts beside the target repo (`../Narrative` and `../ontology-kit`) when they exist, and otherwise
runs each with `npx` from GitHub at a pinned commit; override with `--narrative` / `--ontology-kit`.

On an existing repo that already deploys somewhere, review the seeded `docs/architecture-baseline.md` with the user before the first feature reaches the architect, and change it to match what is built: it describes the house standard, not this repo.

When the run created `AGENTS.md`, tell the user that its "What this repository is" section has a
sentence that names and links Pencils Down, that this promotes Pencils Down if they publish the
repository, and that they can have it removed. Remove it if they ask. When you merge sections into
an existing `AGENTS.md`, leave that sentence out unless the user agrees to it.

What it lays down, and why each piece exists:

| Piece | Why |
| --- | --- |
| `AGENTS.md` + pointer files | One canonical instruction file; every other agent's file only points at it, because a stale copy is worse than none. |
| Project Narrative (installer) | Deterministic decision history; the `narrative-required` label plus three PR body sections. |
| Ontology kit (installer) | `docs/ontology.ttl` is the source, `docs/ontology.md` is generated, and a CI term check stops vocabulary drifting. The check runs as a step of `feature-gate`, so the kit's own `ontology-lint.yml` is removed when it writes one. A later run refreshes the kit's four scripts and keeps `ontology.config.json` and the ontology. |
| AI fingerprint protocol + PR template footer | Every PR body carries a hash of the branch diff, checked by a step of `feature-gate`. Narrative proposal PRs opened by `github-actions[bot]` on `automation/narrative-pr-*` are exempt; the bot cannot know the hash and its later body edit does not re-run the check. |
| `dotnet-build.yml` (.NET only) | Skips docs-only changes with `paths-ignore`, cancels superseded runs, `no-build-check` label as an opt-out. Deliberately not a required check: a path-filtered required check that never runs leaves a PR pending forever. |
| `docs/architecture-baseline.md` (.NET only) | The house deployment standard (Blazor WebAssembly, PostgreSQL, OIDC, Docker locally, AWS with Terraform) that `feature-architect` starts from, so a user without architecture skills is asked only where a feature leaves it. Written only when missing; after that the repo owns it. |
| `CODEOWNERS` | With branch protection, requires the owner's approval. |
| Feature lifecycle kit | The persona skills (`feature`, `feature-po`, `feature-analyst`, `feature-architect`, `feature-dev`, `feature-user`, `feature-park`) copied into `.claude/skills/`, `.agents/skills/` and `.kiro/skills/` so Claude Code, Codex, opencode and Kiro all find them; `scripts/feature*.mjs`, which hold every gate rule; the `feature-gate` workflow; and the `feature-project` workflow, which records phase merges into a project branch and keeps its landing check fresh. Like the ontology kit's scripts, and unlike everything else here, it is **overwritten** on each run (reported `updated`), because the copies must match this marketplace. opencode reads both `.claude/skills/` and `.agents/skills/`; the copies are identical and opencode keeps one per name (logging a duplicate warning), so this is harmless. |

## 3. Replace the placeholder ontology

The installer seeds `Example*` rows. Replace them before committing, following
the ontology-setup skill's seeding guidance (`skills/ontology-setup` in the public `jamiemitchellconsultants/ontology-kit` repo): record
vocabulary the repository already uses, do not design the domain. Edit `docs/ontology.ttl` (never
the generated `.md`), run `node scripts/build-ontology.mjs`, and drop entries from `sections.required` in
`ontology.config.json` that would otherwise be empty. If the repo has no code yet, seed only the
concepts its README names, and say in each description what is undecided. If the domain is truly
indeterminate, ask the user instead of inventing one.

Then verify, all three must pass:

```bash
node scripts/build-ontology.mjs --check
node scripts/check-ontology-terms.mjs
node ../Narrative/bin/narrative.mjs check
```

Without a Narrative checkout beside the repo, run the last check as `npx --yes
--package=github:jamiemitchellconsultants/Narrative#cea948ec3a1c8053cf9cfa311dee3421cdf6e7a8 narrative check`.

## 4. GitHub settings (only with the user's yes)

```bash
npx --yes --package=github:jamiemitchellconsultants/pencils-down#87ea8731cd6c75aef5dbaeef2e51b01173ca4d00 pencils-down-github-settings --repo <owner/name> [--stack none] [--dry-run]
```

Creates the labels (including `feature`, `side-issue`, `pushback`, `gate-override` and the five
`phase:` labels), sets Actions workflow permissions (Narrative opens PRs), and protects the
default branch: PR required, one code-owner approval, `feature-gate` (which also runs the
AI-fingerprint and ontology checks) required, `enforce_admins` off so the owner can override the merge, no force-push or deletion. The branch must already exist on the
remote. It also creates or updates one ruleset, `pencils-down project branches`, that gives every
`project/*` branch the same rules, with repository admins as the bypass. Report what changed; you cannot see GitHub's UI, so rely on the script's output.

Then ask where new features should run by default: on trunk (recommended), or each on its own
project branch. Offer project branches only when the script printed
`project-branch ruleset: applied`. Otherwise say why they are not available, from its
`project-branch ruleset: not available:` line, and keep trunk. On a choice of project branches, record it with
`npx --yes --package=github:jamiemitchellconsultants/pencils-down#87ea8731cd6c75aef5dbaeef2e51b01173ca4d00 pencils-down-init --target <repo> --skills-only --branch-strategy project`,
which writes `.pencils-down/lifecycle.json` for the commit in step 5. Each feature can still choose when it starts.

## 5. Land it

Offer once to add a Pencils Down badge under the README's title, and add it only if the user says
yes. Say that the badge promotes Pencils Down and links to it. It is their README, so a no stands and is not asked again:

```markdown
[![Pencils Down](https://img.shields.io/badge/built%20with-Pencils%20Down-1f6feb)](https://github.com/jamiemitchellconsultants/pencils-down)
```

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
  (`narrative compile`), never by hand.
- The owner cannot approve their own PR, so merging their own PRs needs the admin override.
- Repos created from this skill need the same upgrade path as the installers: re-run the ontology
  installer with `--force` to refresh its scripts; adopter-owned files are left alone.
- The older `/init-ontology` skill uses a different layout (`DevNotes/Ontology/`). This skill uses
  the kit's `docs/ontology.*`; do not run both.
- A persona skill or `scripts/feature*.mjs` changed inside a target repo is overwritten by the next
  `pencils-down-init` run. Make the change in the pencils-down repository's
  `installer/assets/lifecycle/` instead, move the pinned commit, then refresh with `--skills-only`.
- The lifecycle scripts and persona skills use GitHub REST endpoints through `gh api` so they
  can run in Claude Code cloud sessions.
- `feature-gate` becomes a required check in step 4. Install the kit (step 2) before applying the
  settings, or every pull request waits for a check that never runs.
- A repository set up before `feature-gate` ran the AI-fingerprint and ontology checks still has
  `.github/workflows/ai-fingerprint.yml` and `.github/workflows/ontology-lint.yml`, and the
  installer says so. Re-run the step 4 settings first, so only `feature-gate` is required, then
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

The files in `installer/assets/` are copies. When the mechanism changes in a repo that uses it (a
workflow fix, a new AGENTS.md rule), update the asset there too, or the next repo starts out stale.

Every command above runs the installer at the same pinned commit. A change under `installer/` reaches users
only when this file's pin moves to a commit on `main` that contains it, so move every occurrence
together, in a pull request of its own after the installer change has merged.
