# Pencils Down

Pencils Down is a way of delivering features with AI coding agents. The developer's pencil is
down: they do not type changes themselves, they prompt an agent to make them. It is spec-driven
development with a human in the loop: work moves through gated phases (vision, behaviours,
architecture, plan, build, acceptance), and the agent stops at every boundary: when a phase is
ready for review, and at the end of every build increment. Nothing starts until a person has
accepted what came before it.

It works with Claude Code, GitHub Copilot, Codex, opencode and Kiro. The gates are enforced by a CI
check on GitHub, so the workflow does not depend on the agent remembering the rules.

Website: [jamiemitchellconsultants.github.io/pencils-down](https://jamiemitchellconsultants.github.io/pencils-down/).
Why it exists: [Pencils Down: How I Stopped Typing Code Without Sacrificing Discipline](https://dev.to/jamiemitchellconsultants/pencils-down-how-i-stopped-typing-code-without-sacrificing-discipline-3g07).

This repository is a plugin marketplace for Claude Code and GitHub Copilot that ships one plugin,
`pencils-down`. Its `/init-repo` skill sets up a repository for Pencils Down. It installs the
persona skills that take a feature from idea to acceptance and the gate that enforces their order.
It also adds the pieces that support them: agent instructions, a decision history, a vocabulary
check, pull-request guards and branch protection.

## Less cognitive load for every persona

Every handoff in application development is a knowledge transfer: the new requirement, plus the
slice of what the sender knows that the next role needs. Finding that slice is work paid again at
every handoff, by the product owner, the analyst, the architect, the developer and the tester.
In Pencils Down the persona skills propose what to pass on from the accepted artefacts, and the
person reviews it, adds what was missed and decides when it moves. See
[how each role carries less](https://jamiemitchellconsultants.github.io/pencils-down/process.html#cognitive-load).

![Manual handoff compared with AI-assisted handoff across six roles: AI proposes two of three knowledge items and the person adds the third before passing all three on with the new requirements](site/images/knowledge-transfer-comparison.svg)

The diagram's source is [site/images/knowledge-transfer-comparison.drawio](site/images/knowledge-transfer-comparison.drawio); edit that and re-export the SVG from it, as [site/images/README.md](site/images/README.md) describes.

## Install

You need Node.js 24 or later with `npm`, `git` and an authenticated [`gh`](https://cli.github.com).

1. Install the plugin.

   In Claude Code 2.1.275 or later:

   ```
   /plugin install pencils-down --marketplace jamiemitchellconsultants/pencils-down
   ```

   In earlier versions of Claude Code:

   ```
   /plugin marketplace add jamiemitchellconsultants/pencils-down
   /plugin install pencils-down@pencils-down
   ```

   In GitHub Copilot CLI:

   ```
   copilot plugin marketplace add jamiemitchellconsultants/pencils-down
   copilot plugin install pencils-down@pencils-down
   ```

   In Codex, opencode and other agents, install its `init-repo` skill with the
   [skills CLI](https://skills.sh), from the root of your repository:

   ```
   npx skills add jamiemitchellconsultants/pencils-down
   ```

2. Open your repository in your agent and run `/init-repo`, or ask it to run the `init-repo` skill.
   It works out what it can, asks you for the rest, and asks before it changes any GitHub settings.

3. Start your first feature with the `feature` skill.

### Without a plugin or skill

You can run the installer yourself and finish the setup by hand:

1. In the root of your Git repository, run the installer from
   [npm](https://www.npmjs.com/package/pencils-down) with your own name, description and GitHub handle:

   ```
   npx pencils-down@2.8.1 --target . --name "MyProject" --description "What it does, in one line" --owner your-github-handle --stack none
   ```

   For a .NET project, use `--stack dotnet`. To preview the changes, add `--dry-run`. It keeps the
   files you already have, apart from the lifecycle kit's own, and says what is left to merge into
   an existing `AGENTS.md`.

2. Ask your coding agent to fill in the project's vocabulary:

   ```
   Finish the Pencils Down setup: replace the Example* rows in docs/ontology.ttl with the vocabulary this repository already uses, and drop any section left empty from sections.required in ontology.config.json. Run node scripts/build-ontology.mjs, then node scripts/check-ontology-terms.mjs, and fix what they report.
   ```

3. Commit the files and push them to `main` on GitHub. If `main` is already protected, use a pull
   request and merge it first.

4. Optional, but it is what makes the gates binding: apply the GitHub settings. This creates the
   labels, lets Actions write to the repository and open pull requests, and protects `main`. Add
   `--dry-run` to see each change first. On Windows, run it in Git Bash.

   ```
   npx --package=pencils-down@2.8.1 pencils-down-github-settings --repo your-github-handle/your-repo --stack none --admin-bypass off
   ```

   With `--admin-bypass off` the rules hold for administrators too. GitHub lets nobody approve their
   own pull request, so if you are the only code owner you could not merge your own. Use
   `--admin-bypass on` in that case: any administrator can then merge without an approval or with a
   failing check.

To refresh the lifecycle kit later, run `npx pencils-down@<version> --target . --skills-only`.

Installed under the old names (`james-init-repo@james-plugins` from
`jamiemitchellconsultants/claude-plugins`)? Remove that marketplace with
`/plugin marketplace remove james-plugins`, then install it again as above.

Using Pencils Down in your repository? You can add the badge yourself; `/init-repo` does not:

```markdown
[![Pencils Down](https://img.shields.io/badge/built%20with-Pencils%20Down-1f6feb)](https://github.com/jamiemitchellconsultants/pencils-down)
```

## Skills

### What the setup adds

The `init-repo` skill and the `npx` installer lay down the same pieces:

| Piece | What it does |
| --- | --- |
| `AGENTS.md` and pointer files | One canonical instruction file. `CLAUDE.md`, `GEMINI.md`, Copilot, Cursor, Windsurf and Cline files only point at it, so there is never a stale copy. |
| [Project Narrative](https://github.com/jamiemitchellconsultants/Narrative) | A review-first decision history: PRs labelled `narrative-required` carry three body sections, and a workflow turns them into `Narrative.md` entries on merge. |
| [Ontology kit](https://github.com/jamiemitchellconsultants/ontology-kit) | `docs/ontology.ttl` is the vocabulary source, `docs/ontology.md` is generated from it, and a CI check stops domain terms drifting. |
| AI-fingerprint check | Every PR body carries a hash of the branch diff, checked in CI by a step of `feature-gate`. |
| .NET build workflow | Optional (`--stack none` skips it). Ignores docs-only changes and cancels superseded runs. |
| Architecture baseline | .NET only. `docs/architecture-baseline.md`, the house deployment standard that `feature-architect` starts from. Written once; after that the repo owns it. |
| `CODEOWNERS` | Combined with branch protection, the code owner must approve every PR. |
| Feature lifecycle kit | The persona skills below, their gate scripts and the `feature-gate` workflow, which runs the gate, AI-fingerprint and ontology checks in one job so each pull-request event costs one runner minute. |
| GitHub settings (opt-in, a separate command with `npx`) | Labels, Actions permissions, and protection on `main`: PR required, one code-owner approval, `feature-gate` required, no force-push or deletion. You choose whether admins can bypass it. |

Existing files are kept, not overwritten, except the lifecycle kit and the ontology kit's scripts,
which are refreshed on each run. `--dry-run` shows what would change. `--skills-only` adds or refreshes just the lifecycle kit.
See [`plugins/pencils-down/skills/init-repo/SKILL.md`](plugins/pencils-down/skills/init-repo/SKILL.md) for the full procedure.

### Feature lifecycle skills (installed into your repo by `init-repo`)

Seven portable skills, copied into `.claude/skills/`, `.agents/skills/` and `.kiro/skills/` so
Claude Code, GitHub Copilot, Codex, opencode and Kiro all find them. Each phase hands off through a
GitHub issue, and the `feature-gate` check stops a phase starting before the one before it is accepted.

| Skill | Use it to |
| --- | --- |
| `feature` | Start a feature, see where it is, resume it, record pushback against an earlier phase, or promote a lite feature to full mode. The entry point. |
| `feature-po` | Act as product owner: hear the idea out in the owner's own words, fill the gaps, ask for research, set out the vision. |
| `feature-analyst` | Act as analyst: turn the accepted vision into system behaviours and drive out uncertainty. |
| `feature-architect` | Act as architect: start from the repo's architecture baseline, ask deployment questions drawn from the behaviours, define components and structure, and record architecture decisions. |
| `feature-dev` | Act as developer: write implementation plans from the accepted vision, behaviours and architecture, then build from the approved plan. |
| `feature-user` | Act as user: write the runbook and user guide, and run acceptance with scripted walkthroughs and executable tests locally and in the deployed environment. |
| `feature-park` | Record something outside the current phase (a bug, an idea, a refactor) as a side issue instead of working on it now. |

Every persona skill also handles review feedback and pushback for its own phase. See
[how the process works](https://jamiemitchellconsultants.github.io/pencils-down/process.html).

## Pencils Down Pro

Pencils Down Pro is this edition plus the pieces aimed at larger organisations:

- consulting an organisation's architecture catalog while a feature is designed;
- `feature-analyze`, which checks a feature's artefacts against each other and reports gaps,
  behaviour id mistakes, terminology drift, vague wording and contradictions;
- consulting an organisation's service registry, and an optional design phase, as they land.

Pro is under commercial terms. Ask about it at [pencilsdown.consulting](https://pencilsdown.consulting).
Everything described above this section stays in this edition, free to use.

## How it compares

Pencils Down sits alongside other ways of structuring AI agent work, and borrows from some of
them.

| Approach | What Pencils Down does differently |
| --- | --- |
| [Spec Kit](https://github.com/github/spec-kit) | Also spec-driven. Pencils Down adopts several Spec Kit ideas as guidance, and adds enforcement of phase order: a required CI check, with GitHub issues as the record of each phase's acceptance. |
| [BMAD Method](https://github.com/bmad-code-org/BMAD-METHOD) | Also persona-based. Pencils Down keeps the personas to five, tracks status in GitHub issues, and blocks a phase in CI until the one before it is accepted. |
| [Superpowers](https://github.com/obra/superpowers) | Complementary. Superpowers gives an agent working habits within a session. Pencils Down governs the handoffs between phases and people, and its developer phase can use Superpowers plans as input. |

## Dependencies

`init-repo` runs the Narrative and ontology-kit installers from its own copies, so it
downloads neither. `installer/vendor/vendor.json` names the public commit each copy comes from. To run another
checkout of either, pass `--narrative <checkout>` or `--ontology-kit <checkout>`.

In a repository that already has the ontology kit, a full run updates the kit's four scripts to the
version it installs. It replaces local edits to those scripts, and keeps `ontology.config.json` and
the ontology's content. A `--skills-only` run leaves the ontology scripts as they are.

## What it runs and changes

The plugin is Markdown only; `/init-repo` fetches one package, the installer, from this repository at a
pinned commit. The plugin's [README](plugins/pencils-down/README.md#what-it-runs-and-changes) lists every
file it writes, program it runs and GitHub setting it changes.

`/init-repo` adds no promotion of Pencils Down to your repository. The `AGENTS.md` it writes links to
Project Narrative, a tool by the same author that it installs. The plugin's README
[says where](plugins/pencils-down/README.md#links-it-adds-to-your-repository).

## Repository layout

| Folder | What it holds |
| --- | --- |
| `plugins/pencils-down/` | The plugin as the marketplace and the Claude plugin directory ship it: its manifest, README and the `init-repo` skill. Markdown and JSON only. |
| `installer/` | The installer, its assets (templates and the feature lifecycle kit), its copies of the Narrative and ontology-kit installers, and the catalog and service registry checks. `package.json` exposes them to `npx`. |
| `site/` | The homepage, deployed to GitHub Pages. |

## Updating from 1.x

Version 2.0.0 republished this repository with new history. A copy of the plugin installed
before it pins an installer commit this repository no longer has, so its `/init-repo` fails with
a git error until the plugin is updated. Update it with:

```
/plugin marketplace update pencils-down
/plugin update pencils-down@pencils-down
```

Then run `/init-repo` again. A refresh keeps every file it no longer writes, and lists those
files once in its summary.

## Support

This repository is published from a private development repository and takes no pull requests.
Report a bug or ask a question in [issues](https://github.com/jamiemitchellconsultants/pencils-down/issues).

## License

Free to use under [PolyForm Shield 1.0.0](LICENSE), which is not an open-source licence. Copies
released under MIT before 2.0.0 stay under MIT.
