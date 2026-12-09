# Free and Pro editions: splitting Pencils Down

## Intent

James wants a commercial version of Pencils Down alongside a free one. The free version must stay worth using on its own: it carries the method (the gated persona lifecycle) and is how people find Pencils Down. The commercial version, Pencils Down Pro, adds pieces that matter most to organisations: checking a feature's artefacts against each other, consulting an organisation's architecture catalog, ready-made architecture baselines and stack build workflows.

The current public repository goes private. Copies already made under MIT stay MIT; that is accepted and out of scope.

## Decided by James

- **Three repositories.**
  - The current repository goes private and stays the one place development happens (approach A below).
  - A new public repository holds the free edition.
  - A new private repository, `pencils-down-pro`, holds the commercial edition.
- **Pro holds four pieces** that leave the free edition:
  1. `feature-analyze`;
  2. catalog consult, including the future other catalog sources (#56);
  3. the architecture baseline (`docs/architecture-baseline.md`, the .NET house standard);
  4. the .NET build workflow (`dotnet-build.yml`) and the `--stack dotnet` option.
- **The free edition is free to use, not open source.** Its licence is not MIT or any other OSI licence.
- Integration branches stay in the free edition for now.

## Goals, non-goals and anti-goals

- Goal: a free user gets the whole gated lifecycle on trunk and on project branches, in lite and full mode, on all four agents, with the gate enforced in CI.
- Goal: a Pro customer runs one setup command and gets the free edition plus the four Pro pieces, at one pinned version.
- Goal: the free and Pro editions are built from one source tree, with one test suite, so a fix lands once.
- Goal: the public install commands, badge, article link and plugin directory listing keep working after the current repository goes private.
- Goal: moving the installer pin becomes part of publishing, not a hand-made follow-up pull request.
- Non-goal: billing, invoicing or a licence server. James bills Pro customers outside GitHub and adds each customer's GitHub user or team to `pencils-down-pro` by hand, with read access.
- Non-goal: technical copy protection. Pro files land in the customer's repository as plain text; the licence protects them.
- Non-goal: changing what any feature does. Every Pro piece behaves exactly as it does today for a Pro customer.
- Anti-goal: a free edition that feels broken. No dead references, no error where a Pro piece used to be, no prompt that names a missing skill as a failure.
- Anti-goal: two drifting copies of shared code.

## Constraints

- The free plugin folder stays Markdown, JSON and images only (Claude plugin directory, unverified organisation).
- Pro is fetched from a private repo. Two things must be verified before the first customer, in cut-over step 3:
  - that `npx --package=github:jamiemitchellconsultants/pencils-down-pro#<sha>` works for a user with read access and `gh auth setup-git`;
  - that `/plugin marketplace add jamiemitchellconsultants/pencils-down-pro` works for the same user.

  If either fails, Pro ships as a release tarball instead. That is a change to the publish tool only.
- GitHub Pages from a private repo needs a paid plan, so the homepage deploys from the public repo. The dev repo's `pages.yml` is removed.
- A published catalog contract version is never edited (`published.json` hashes). Moving the files must keep their bytes.

## Approaches

| | A. One private development repo, two published mirrors (**chosen**) | B. Develop in the free repo, Pro builds on it |
| --- | --- | --- |
| Where code is written | The current repository, renamed and private. | The public free repo for the core; `pencils-down-pro` for the extras. |
| History, ADRs, Narrative, tests | Stay together, private. | Split across two repos. |
| Public repos | Release-only: each publish is a commit made by a tool. | Real development repos. |
| Cross-edition change | One pull request. | Two pull requests and a pin move. |
| Cost | A publish tool, and a seam the tool can split along. | Two codebases, version skew between them. |

James chose A: one codebase and one test suite, and a public repo that takes no contributions, which suits a licence that is not open source.

A third option, keeping the current repo public and putting only Pro in a private repo, was ruled out by the decision to take the current repo private.

## Design

### Repositories and names

| Repository | Visibility | Holds |
| --- | --- | --- |
| `pencils-down-dev` (the current repo, renamed) | Private | All source, history, docs, ADRs, Narrative, tests, the publish tool. Development and the dogfooded lifecycle continue here. |
| `pencils-down` (new) | Public | The free edition as published: plugin, marketplace, installer (free assets), `package.json`, README, LICENSE, the homepage and its Pages workflow. |
| `pencils-down-pro` (new) | Private | The Pro edition as published: Pro plugin, Pro marketplace, installer (free and Pro assets), `package.json`, README, LICENSE (commercial). |

*Claude's call:* the new public repo takes the name `pencils-down`. Renaming the current repo first frees the name. That keeps `/plugin marketplace add jamiemitchellconsultants/pencils-down`, the badge link, the article link and the Pages URL working. GitHub drops the rename redirect as soon as a new repo takes the old name, which is what we want here.

### The seam: the free edition is the full tree minus a list

*Revised while planning, to keep the dev repo's layout, the dogfooded lifecycle and the existing tests as they are.* The dev repo keeps one kit, laid out as today. Each edition is published from an allowlist manifest:

- The free manifest (`publish/free.json`) excludes the Pro-only files:
  - `skills/feature-analyze/`;
  - `scripts/feature-catalog.mjs` and `scripts/feature-catalog-fetch.mjs`;
  - every `*.dotnet` asset (the architecture baseline and `dotnet-build.yml`).
- The Pro manifest includes them.
- Text that only Pro may carry sits inside **edition blocks**, written `<!-- pro -->` and `<!-- /pro -->` on lines of their own, in Markdown and template files. Publishing the free edition drops a block with its content. Publishing Pro drops only the marker lines. Publishing the free edition also drops the `<!-- if:dotnet -->` blocks of `AGENTS.md.tmpl`.
- The installer copies whatever kit files exist, so it needs no edition logic. A free refresh writes no Pro file, and never removes one a repo already has.
- `--stack <name>` is accepted when some `*.<name>` asset exists. The default is `dotnet` when it is available, otherwise `none`. In the free edition, `--stack dotnet` fails with one plain line ("the dotnet stack is part of Pencils Down Pro"), not a stack trace.
- `apply-github-settings.sh` is unchanged. The free `init-repo` passes `--stack none` to it. *(Claude's call.)*

### Catalog consult

- `feature-catalog.mjs` splits:
  - `feature-catalog-contract.mjs` is core and in both editions. It holds the contract constants, the snapshot schema, `validateSchema`, `contractMajor`, `checkSnapshot`, `formatCheck` and `runCatalogCheck`.
  - `feature-catalog.mjs` is Pro. It holds config parsing, matching and consulting, and imports the contract module.
  - `catalog-check.mjs` imports the contract module only.
- `feature.mjs catalog` stays, so the Pro command lines and skill text are unchanged. It loads the consult modules only when the command runs. In the free edition, where they are absent, it refuses with "catalog consult is part of Pencils Down Pro".
- The architect skill's Catalog consult section, its step-1 sentence and its Catalog-guidance line sit in edition blocks. The free architect therefore says nothing about catalogs, and a repo with `.pencils-down/catalog.json` is treated as if it had none. *(This replaces the separate `feature-catalog` skill and hook line, which are not built.)*
- **The catalog contract and `pencils-down-catalog-check` stay free** *(Claude's call)*. Catalog providers are not customers and need a free, stable target. The `catalog-contract-v*` tags are made on the public repo.

### feature-analyze moves to Pro

- The skill folder is unchanged and excluded from the free manifest.
- The two lines that suggest it sit in edition blocks: `feature/SKILL.md:50` and `feature-architect/SKILL.md:149`. `feature-analyze` names `feature-park`, which stays free, so that reference holds.

### Architecture baseline moves to Pro

- `architecture-baseline.md.dotnet` stays where it is and is excluded from the free manifest. Only `--stack dotnet` writes it, as today.
- The free architect still reads `docs/architecture-baseline.md` when a repo has one (for example one the user wrote), and works from first principles when it does not. Both paths exist today (James). Pro sells the ready-made house standard.

### Plugins

- **Free plugin** (`plugins/pencils-down/`, published to `pencils-down`). It stays Markdown-only for the Claude plugin directory. `init-repo` drops the Stack question and the .NET rows, and lists seven skills. Its README gains one line pointing at Pro.
- **Pro plugin** (`plugins/pencils-down-pro/` in the dev repo, published to `pencils-down-pro`). Its own marketplace in that repo holds one plugin, `pencils-down-pro`, whose `init-repo` skill is the free one plus the Stack question, the .NET rows, the Pro skills, and a pin to the Pro repo. Pro customers install it *instead of* the free plugin. The README says to remove the free plugin first, so two `init-repo` skills never coexist.
- Both `init-repo` skills come from one source in the dev repo with edition blocks. Its pins read `github:jamiemitchellconsultants/{{EDITION_REPO}}#{{INSTALLER_COMMIT}}`. The publish tool resolves the blocks and the placeholders, so there is one text to maintain.

### Publishing

- A tool in the dev repo, `scripts/publish.mjs --edition free|pro`, assembles each edition's tree from a manifest (`publish/free.json`, `publish/pro.json`). A manifest is an allowlist of source paths to destination paths, plus the edition blocks to keep. Anything not listed is not published.
- Each publish makes two commits in the target repo:
  - commit 1 is the whole tree, tagged `installer-v<version>`;
  - commit 2 moves every pin in that edition's `init-repo` skill to commit 1, tagged `v<version>`.

  That is today's pin-move procedure, automated. The dev repo's `init-repo` source holds a placeholder (`{{INSTALLER_COMMIT}}`), not a real commit.
- `.github/workflows/publish.yml` in the dev repo runs on a pushed `release-v<version>` tag, after the tests pass. It pushes with one write deploy key per target repo, stored as dev-repo secrets.
- Each target repo has a ruleset on `main` that blocks pushes except from its deploy key. Neither target repo accepts pull requests. The public repo keeps Issues on as the free support channel, and bugs are triaged into the dev repo by hand.
- Both editions take their version from the dev repo's `package.json`, and Pro's `plugin.json` matches it. A boundary test fails when the free tree contains any Pro path or text marker.
- A catalog contract version publishes to the public repo with its fixed tags (`catalog-contract-v<x.y.z>` and the moving major tag), as AGENTS.md describes today.

### Licences

- Dev repo: proprietary, all rights reserved.
- Free edition: PolyForm Shield 1.0.0 (James): use, change and share, including commercially, but not to make a competing product. The final text is to be checked by a lawyer. `package.json` and `plugin.json` say `SEE LICENSE IN LICENSE`.
- Pro edition: a commercial licence (an EULA), drafted outside this work. The repo carries a placeholder until it exists.
- Relicensing is clear: the history has one human author (225 of 226 non-bot commits; one commit by Claude).

### Tests

- Tests stay where they are, and neither edition publishes them.
- New tests assemble each edition into a temporary folder and run its installer and scripts from there:
  - the free edition: seven skills, stack `none` by default, `--stack dotnet` refused politely, `feature.mjs catalog` refused politely, `catalog-check` working;
  - the Pro edition: exactly the files today's installer writes (a golden list).
- A boundary test fails when the free tree holds a Pro path or Pro text.
- The publish tool's two-commit release is tested against a local bare repo.
- `plugin-folder.test.mjs` covers both plugin folders.

### Cut-over sequence

1. Land the restructure (seam, Pro folders, publish tool, tests, edition blocks) in the current repo through reviewed pull requests, while it is still public. Nothing in it is new Pro content: every Pro piece is already public.
2. Freeze merges. Rename the current repo to `pencils-down-dev` and make it private.
3. Create public `pencils-down` and private `pencils-down-pro`, with deploy keys and rulesets.
4. Tag `release-v1.3.0` in the dev repo, which publishes both editions, and tag the catalog contract on the public repo.
5. Move Pages to the public repo, re-validate the plugin directory listing, and check the badge, article and awesome-list links.
6. Add the first Pro customer as a reader of `pencils-down-pro` and walk through a Pro install from scratch. A short runbook in the dev repo records the invite and removal steps.

Existing installs keep their copied files and gates. Their plugin's pin names a commit the new public repo does not have, so `/init-repo` fails for them until they run `/plugin marketplace update pencils-down`. The README and release notes say so. *(Claude's call: do not carry old history into the public repo to keep old pins resolving.)*

### Records

- An ADR, `docs/adr/0011-free-and-pro-editions-from-one-private-repo.md`.
- A Narrative entry on the restructure pull request (`narrative-required`).
- AGENTS.md updated: the plugin and installer section, the pin-move procedure (now the publish tool), the catalog contract tags (now on the public repo), and the dogfooding paths for Pro skills.

## Left to the builder

- Naming inside the publish manifests, and how the publish tool logs.
- How edition blocks are written in Markdown, as long as an unresolved block fails a test.
- How the boundary test finds Pro markers.
