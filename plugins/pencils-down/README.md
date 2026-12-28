# Pencils Down

Pencils Down is a way of delivering features with AI coding agents. The developer's pencil is
down: they do not type changes themselves, they prompt an agent to make them. Work moves through
gated phases (vision, behaviours, architecture, plan, build, acceptance), and the agent stops at
every boundary for review. Nothing starts until a person has accepted what came before it.

This plugin's `/init-repo` skill sets a repository up for it. It installs the persona skills that
take a feature from idea to acceptance (`feature-po`, `feature-analyst`, `feature-architect`,
`feature-dev`, `feature-user` and their helpers), and a required CI check, `feature-gate`, that
fails a phase's pull request until the phase before it is accepted. It also adds agent
instructions, a decision history, a vocabulary check, pull-request guards and, if you agree,
branch protection.

Run `/init-repo` in a new or existing repository, or ask for "the usual setup". Start with
`--dry-run` on an existing repository to see what would change. It needs `node`, `npm`, `git` and an
authenticated `gh`.

## Install

In Claude Code 2.1.275 or later:

```
/plugin install pencils-down --marketplace jamiemitchellconsultants/pencils-down
```

In earlier versions:

```
/plugin marketplace add jamiemitchellconsultants/pencils-down
/plugin install pencils-down@pencils-down
```

In GitHub Copilot CLI:

```
copilot plugin marketplace add jamiemitchellconsultants/pencils-down
copilot plugin install pencils-down@pencils-down
```

With another agent, install the `init-repo` skill with the [skills CLI](https://skills.sh):
`npx skills add jamiemitchellconsultants/pencils-down`.

Website: [jamiemitchellconsultants.github.io/pencils-down](https://jamiemitchellconsultants.github.io/pencils-down/).
Source, docs and a comparison with Spec Kit, BMAD and Superpowers:
[github.com/jamiemitchellconsultants/pencils-down](https://github.com/jamiemitchellconsultants/pencils-down).

## Promotion it adds to your repository

`/init-repo` writes mentions of its author's products into files you may publish:

- **`AGENTS.md`, by default.** When it writes a new `AGENTS.md`, one sentence says that the
  repository is set up for Pencils Down and links to Pencils Down on GitHub.
- **Your README, only if you say yes.** It offers once to add a "built with Pencils Down" badge that
  links to Pencils Down on GitHub.
- **Project Narrative, by default.** `AGENTS.md` names and links Project Narrative, the decision
  history tool by the same author, and a comment at the top of `Narrative.md` names it.

You can delete the `AGENTS.md` sentence and the badge at any time. Nothing depends on them, and a
later run does not put them back into a file that exists. It adds no credit to your commits, issues
or pull requests.

## What it runs and changes

The plugin has no hooks or MCP servers. Everything it does runs on your machine, in the repository
you point `/init-repo` at, and the only service it talks to is GitHub, through your own `gh` login.

- **Files.** `init-repo` writes the pieces listed above into the target repository. It keeps any
  file that already exists, except the lifecycle kit and the ontology kit's scripts, which it
  refreshes. `--dry-run` lists what would change without writing it.
- **Programs.** The plugin itself is Markdown. `/init-repo` downloads and runs one package: the
  installer in this repository's `installer/` folder, which `npx` fetches from GitHub at one fixed
  commit. It has no dependencies and no install scripts, so nothing else is downloaded with it.
  `/init-repo` runs three commands from it: the installer, the GitHub settings script, and Project
  Narrative's command-line tool. The installer runs its own copies of the installers for Project
  Narrative and the ontology kit, both by the same author and under the MIT licence.
  `installer/vendor/vendor.json` names the public commit each copy comes from and the hash of every
  file.
- **Instructions.** The plugin fetches no instructions for the agent. They are all in the plugin,
  apart from the `AGENTS.md` template, which comes with the installer.
- **GitHub settings, only after you agree.** The settings script uses `gh api` to:
  - create the labels the workflow uses;
  - set the repository's default Actions workflow permissions to read and write, and allow Actions
    to create and approve pull requests, so the Narrative workflow can open its proposal pull
    requests. Every workflow in the repository gets those permissions. An approval from Actions
    does not count as a code owner's approval;
  - protect the default branch: pull request required, one code-owner approval, `feature-gate`
    required (it also runs the AI-fingerprint and ontology checks), no force-push or deletion, admin override kept.

  `--dry-run` prints each call without making it.
- **During a feature.** The lifecycle skills and `scripts/feature.mjs` call `gh` in the
  repository, and read its files, issues and pull requests. They:
  - create, update, close and reopen issues and sub-issues, and add or remove their labels;
  - push branches, create a feature's `project/*` branch, and open pull requests;
  - comment on issues and pull requests, label pull requests, and update the body of a project's
    landing pull request;
  - re-run a pull request's `feature-gate` check after a pushback.
- **In CI.** The installed workflows run in your repository's GitHub Actions with its own token:
  - `feature-gate` runs when a pull request is opened, changed, reopened, edited, labelled or
    unlabelled, and only reads.
  - `feature-project` runs when a pull request into a `project/*` branch is merged, and when an
    issue is reopened, labelled or unlabelled. It closes the sub-issue the merged pull request
    names and comments on that pull request when it names none it can close (issues write, pull
    requests write). Then it re-runs the landing pull request's `feature-gate` check (Actions runs
    write).
  - `narrative` runs Project Narrative's action, `jamiemitchellconsultants/Narrative`, from GitHub at
    one fixed commit, which `/init-repo` writes into the workflow. On a pull request it only reads.
    After a labelled pull request is merged it pushes a branch with a proposed entry and opens a
    draft pull request for it (contents write, pull requests write). After a push that changes the
    narrative it updates the open proposals (contents write). Its `install` job runs only when
    you start it by hand, and creates a label and an onboarding pull request (contents write, pull
    requests write, issues write).

  They use `actions/checkout`, `actions/setup-node` and, for .NET, `actions/setup-dotnet`.

## License

See the `LICENSE` file in the repository this plugin was installed from.
