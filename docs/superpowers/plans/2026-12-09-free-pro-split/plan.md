# Free and Pro split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish Pencils Down as two editions from this repository: a free edition to a new public `pencils-down` repo, and Pro to a new private `pencils-down-pro` repo. Pro adds `feature-analyze`, catalog consult, the architecture baseline and the .NET build workflow. This repository becomes the private `pencils-down-dev`.

**Architecture:** The dev repo keeps one tree, laid out as today. A publish tool assembles each edition from an allowlist manifest:

- it drops the Pro-only files from the free edition;
- it resolves `<!-- pro -->` edition blocks in Markdown and templates;
- it pushes two commits to the edition's repo: the tree, then the plugin with its pin moved to that tree commit.

Two runtime seams need code:

- `feature.mjs catalog` loads the consult modules lazily;
- the installer accepts a stack only when that stack's assets exist.

**Tech Stack:** Node ≥ 20 ES modules with no dependencies; `node:test`; `git`; `gh`; GitHub Actions; Agent Skills `SKILL.md`; the ontology kit (`docs/ontology.ttl`, `node scripts/build-ontology.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-09-free-pro-split-design.md`

**This plan is code-free by design.** Per `AGENTS.md`, the detailed plan under `docs/detailed-implementations/2026-12-09-free-pro-split/` carries the file contents and the full tests. The file paths, interfaces, test names and assertions below are binding on it.

## Global Constraints

- **Node and dependencies.** Node ≥ 20 and no new npm dependency. Glob matching is written in-house and supports `*` and `**` only.
- **Free plugin folder.** `plugins/pencils-down/` stays Markdown, JSON and images only, and so does `plugins/pencils-down-pro/`.
- **Catalog contract bytes.** The files under `installer/assets/catalog-contract/` keep their bytes, which `published.json` hashes. Both editions publish them unchanged.
- **Edition block syntax.** There are two kinds of block:
  - a pro block opens with `<!-- pro -->` and closes with `<!-- /pro -->`;
  - a free block opens with `<!-- free -->` and closes with `<!-- /free -->`.

  Each marker sits alone on its line, and blocks never nest. An edition keeps its own blocks' content and drops their marker lines. It drops the other edition's blocks with their content. The free edition also drops `<!-- if:dotnet -->` … `<!-- endif -->` blocks.

  To wrap a single sentence inside a paragraph, break the paragraph onto separate lines with no blank line between them, so Markdown still renders one paragraph.
- **Text files the transforms touch:** `.md`, `.mdc`, `.tmpl`. Every other file is copied byte for byte.
- **Placeholders:**
  - pin lines read `github:jamiemitchellconsultants/{{EDITION_REPO}}#{{INSTALLER_COMMIT}}`;
  - `EDITION_REPO` is `pencils-down` for free and `pencils-down-pro` for Pro.
- **The refusals:**
  - Unavailable stack: the installer prints the exact line `init-repo: the dotnet stack is part of Pencils Down Pro` and exits 1.
  - Free catalog command: `feature.mjs catalog` refuses with the exact text `catalog consult is part of Pencils Down Pro`, through the existing `UsageError` path.
- **Tags:**
  - On the edition repo: commit 1 is tagged `installer-v<version>` and commit 2 is tagged `v<version>`.
  - On the public repo only: `catalog-contract-v<x.y.z>` for each new contract version, and `catalog-contract-v<major>` moved to that commit.
  - In the dev repo, the release tag is `release-v<version>`.
- **First release:** `1.3.0`, set in `package.json` and both `plugin.json` files.
- **Licences:**
  - free edition: PolyForm Shield 1.0.0, with the required notice `Required Notice: Copyright (c) 2026 James Mitchell`;
  - dev repo: proprietary, all rights reserved;
  - Pro: a placeholder commercial licence until the EULA exists;
  - the edition `package.json` and both `plugin.json` files say `"license": "SEE LICENSE IN LICENSE"`.
- **Pro installer output equals today's installer output** (golden list).
- **Running tests.** Never run tests under `git rebase --exec`: a test's `git init` flips `core.bare` in the shared worktree config. The command is `node --test installer/tests/*.test.mjs scripts/publish/tests/*.test.mjs`.
- **Ontology.** Any change to a domain term goes into `docs/ontology.ttl` in the same commit and is regenerated with `node scripts/build-ontology.mjs`.

## Review Focus

1. **A repo that already holds Pro files from the MIT era runs a free refresh.** The Pro files must stay untouched and unreported. Pinned by `free kit refresh leaves a pro skill in place` (Task 5).
2. **A repo with `.pencils-down/catalog.json` uses the free architect.** Catalogs must be ignored silently, and the command line must refuse plainly if called. Pinned by `the free architect has no catalog text` (Task 2) and `free feature catalog refuses politely` (Task 4).
3. **A file is renamed or removed between releases.** It must disappear from the edition repo, not linger. Pinned by `release removes files the edition no longer has` (Task 7).
4. **A release workflow is re-run for a published version.** It must refuse, not re-tag or push a duplicate. Pinned by `release refuses a version already published` (Task 7).
5. **Binary assets such as the plugin icon pass through the text transforms.** They must arrive byte for byte. Pinned by `assemble copies binary files byte for byte` (Task 3).

## Increments

| Increment | Delivers | Tasks |
| --- | --- | --- |
| 01 — editions from one tree | edition blocks, manifests and the assembler, the catalog and stack seams, the boundary, licences and edition docs. Both editions can be assembled and tested locally. | 1–6 |
| 02 — publishing | the two-commit release tool, the publish workflow, the 1.3.0 bump, and the AGENTS.md and README updates | 7–9 |
| 03 — cut-over | the cut-over check, the runbooks, and the move itself, which James performs one step at a time | 10–11 |

Increments 01 and 02 land through reviewed pull requests while this repo is still public. Every Pro piece in them is already public.

---

## Increment 01 — editions from one tree

### Task 1: records and vocabulary

**Files:**
- Create: `docs/adr/0011-free-and-pro-editions-from-one-private-repo.md`
- Modify: `docs/ontology.ttl` (then regenerate `docs/ontology.md`)

**Content:**
- The ADR comes from the template in `installer/assets/lifecycle/skills/feature/templates/adr.md`, with status `accepted` and today's date. Its Context, Decision and Consequences are the spec's Intent, approach A, and the cut-over consequence for existing installs.
- Ontology additions:
  - `:Edition` enum with `:Edition_free` and `:Edition_pro`;
  - `:EditionRepository`, a published repo holding one edition, with the invariant "receives commits only from the publish tool";
  - `:EditionBlock`, a pro-only span of Markdown or template text;
  - `:PublishEdition`, a use case;
  - relationship `:publishedTo` (`Edition` → `EditionRepository`).
- Ontology updates:
  - `:Baseline`'s comment says the .NET build workflow and `ArchitectureBaseline` are Pro only;
  - `:Marketplace` and `:Plugin` comments name both editions;
  - `:LifecycleKit`'s comment says `feature-analyze` and the catalog consult scripts are Pro only.

**Verification:** `node scripts/build-ontology.mjs` regenerates cleanly, and `node scripts/check-ontology-terms.mjs` passes.

- [ ] Commit: `docs(editions): record the free and pro split and its vocabulary`

### Task 2: edition blocks

**Files:**
- Create: `scripts/publish/edition-text.mjs`, `scripts/publish/tests/edition-text.test.mjs`
- Modify:
  - `installer/assets/lifecycle/skills/feature-architect/SKILL.md`: wrap three passages in pro blocks: the step-1 sentence starting "If the repo has a `.pencils-down/catalog.json` file", the line "When the repo has a catalog config, Deployment and runtime also holds a Catalog guidance subsection", and the whole `## Catalog consult` section to just before the next `##` heading. Also wrap the sentence "Suggest a run of feature-analyze first … the user's call." in step 149's paragraph.
  - `installer/assets/lifecycle/skills/feature/SKILL.md`: wrap the line-50 step about feature-analyze, and renumber nothing. The free text must still read as a valid list.
  - `plugins/pencils-down/skills/init-repo/SKILL.md`: wrap the Stack input, the `--stack` flag mentions, the `dotnet-build.yml` and `docs/architecture-baseline.md` rows, the step-62 baseline review sentence, and `feature-analyze` in the skill list. Replace every `jamiemitchellconsultants/pencils-down#<sha>` pin with `jamiemitchellconsultants/{{EDITION_REPO}}#{{INSTALLER_COMMIT}}`. Give the settings command two forms: put the form with `--stack none` in a free block, and today's form in a pro block.
  - `.github/workflows/tests.yml`: run `node --test installer/tests/*.test.mjs scripts/publish/tests/*.test.mjs`.

**Interfaces:**
- Produces:
  - `resolveEdition(text: string, edition: "free" | "pro") -> string`. It throws `EditionBlockError` (exported) on an unclosed, stray or nested marker, and the message names the 1-based line.
  - `hasEditionMarkers(text: string) -> boolean`.

**Tests** (`scripts/publish/tests/edition-text.test.mjs`):
- `free drops a pro block and its markers`;
- `pro keeps a pro block's content and drops its markers`;
- `pro drops a free block, free keeps its content`;
- `free drops an if:dotnet block, pro keeps it`;
- `an unclosed pro block throws and names its line`;
- `a nested pro block throws`;
- `a stray closing marker throws`;
- `every kit and plugin Markdown file has balanced blocks`: walk `installer/assets/**` and `plugins/**` and resolve every text file both ways;
- `the free architect has no catalog text`: the free text contains neither `catalog` (case-insensitive) nor `feature-analyze`;
- `the pro architect keeps the catalog consult`: the Pro text contains `## Catalog consult`, `node scripts/feature.mjs catalog consult` and the step-1 sentence;
- `the free feature skill does not name feature-analyze`;
- `the free init-repo skill offers no stack and names no .NET piece`: no `dotnet`, `Blazor` or `architecture-baseline`.

Existing tests must still pass on the marked-up files. `lifecycle-skills.test.mjs` checks the persona heading order, and the markers are not headings.

- [ ] Commit: `feat(editions): mark pro-only skill text with edition blocks`

### Task 3: manifests and the assembler

**Files:**
- Create:
  - `publish/free.json`, `publish/pro.json`;
  - `scripts/publish/glob.mjs`, `scripts/publish/assemble.mjs`;
  - `scripts/publish/tests/assemble.test.mjs`.
- Create (edition sources, as stubs; Task 6 fills them):
  - `publish/free/README.md`, `publish/free/LICENSE`, `publish/free/pages.yml`;
  - `publish/pro/README.md`, `publish/pro/LICENSE`, `publish/pro/marketplace.json`;
  - `plugins/pencils-down-pro/.claude-plugin/plugin.json`, `plugins/pencils-down-pro/README.md`.

**Manifest shape** (both files):

```json
{
  "edition": "free",
  "repo": "pencils-down",
  "include": ["installer/scripts/**", "installer/assets/**", "plugins/pencils-down/**", ".claude-plugin/marketplace.json", "site/**"],
  "exclude": ["installer/assets/lifecycle/skills/feature-analyze/**", "installer/assets/lifecycle/scripts/feature-catalog.mjs", "installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs", "**/*.dotnet"],
  "map": [
    { "from": "publish/free/README.md", "to": "README.md" },
    { "from": "publish/free/LICENSE", "to": "LICENSE" },
    { "from": "publish/free/pages.yml", "to": ".github/workflows/pages.yml" }
  ],
  "package": { "name": "pencils-down", "description": "…", "repository": "github:jamiemitchellconsultants/pencils-down" },
  "pinFiles": ["plugins/pencils-down/skills/init-repo/SKILL.md"],
  "contractTags": true,
  "forbidden": { "paths": [], "text": [], "textIgnore": ["installer/assets/catalog-contract/**"] }
}
```

The Pro manifest:

- has `"edition": "pro"` and `"repo": "pencils-down-pro"`;
- has no `exclude` and no `site/**`;
- includes `plugins/pencils-down-pro/**` and not the free plugin;
- maps:
  - `plugins/pencils-down/skills/init-repo/SKILL.md` to `plugins/pencils-down-pro/skills/init-repo/SKILL.md`;
  - `plugins/pencils-down/.claude-plugin/icon.png` to `plugins/pencils-down-pro/.claude-plugin/icon.png`;
  - `publish/pro/marketplace.json` to `.claude-plugin/marketplace.json`;
  - its README and LICENSE;
- has `pinFiles` naming the mapped Pro `SKILL.md`;
- has `"contractTags": false`;
- has empty `forbidden`.

Task 6 fills in the free manifest's `forbidden`.

**Interfaces:**
- Consumes: `resolveEdition` (Task 2).
- Produces:
  - `matchGlob(pattern: string, path: string) -> boolean` (`/`-separated, repo-relative paths);
  - `loadManifest(file: string) -> Manifest`. It throws on a missing `edition`, `repo`, `include` or `package`.
  - `assemble({ manifest, sourceRoot, outDir, version, installerCommit = null }) -> { files: string[] }`. It does the following:
    - writes sorted repo-relative paths, applying `resolveEdition` to text files;
    - resolves `{{EDITION_REPO}}` everywhere, and `{{INSTALLER_COMMIT}}` only when `installerCommit` is given;
    - writes `package.json` from the dev `package.json` with the manifest's `package` fields, `version` and `"license": "SEE LICENSE IN LICENSE"`, keeping `bin`, `files`, `engines` and `type`;
    - sets `version` in every included `plugin.json`.

**Tests** (`scripts/publish/tests/assemble.test.mjs`, using the real manifests against the real tree):
- `glob matches star and double star`;
- `assemble copies only included paths`: no `docs/`, `narrative/`, `Narrative.md`, `AGENTS.md`, `installer/tests/`, `scripts/` or `.github/workflows/tests.yml`;
- `assemble drops excluded paths from free and keeps them in pro`: feature-analyze, `feature-catalog.mjs`, `feature-catalog-fetch.mjs`, `architecture-baseline.md.dotnet`, `dotnet-build.yml.dotnet`;
- `assemble resolves edition blocks`: the free architect lacks `## Catalog consult` and the Pro one has it;
- `assemble maps edition files`: free `README.md` and `LICENSE` come from `publish/free/`, and Pro `.claude-plugin/marketplace.json` comes from `publish/pro/marketplace.json`;
- `assemble writes the edition package.json`: name, repository, licence and version `1.3.0`; `bin` equal to the dev `bin`;
- `assemble writes the version into plugin.json`;
- `assemble resolves the repo placeholder and leaves the commit placeholder`;
- `assemble resolves the commit placeholder when given`;
- `assemble copies binary files byte for byte`: `icon.png` in both editions;
- `assemble fails on an unbalanced edition block`: fixture tree in a temp dir.

- [ ] Commit: `feat(editions): assemble each edition from its manifest`

### Task 4: the catalog seam

**Files:**
- Create: `installer/assets/lifecycle/scripts/feature-catalog-contract.mjs`, `installer/tests/catalog-edition.test.mjs`
- Modify:
  - `installer/assets/lifecycle/scripts/feature-catalog.mjs`: move out the contract constants, `SNAPSHOT_SCHEMA`, `SCHEMA_KEYWORDS`, `validateSchema`, `contractMajor`, `checkSnapshot` and `formatCheck`, and import them back;
  - `installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs`: import `MAX_BYTES` from the contract module;
  - `installer/assets/lifecycle/scripts/feature-lib.mjs`: export `UsageError`;
  - `installer/assets/lifecycle/scripts/feature.mjs`:
    - drop the static catalog imports (lines 11–12);
    - move `catalogConsult`, `catalogGet` and the `catalog` dispatcher (lines 714–766) into `feature-catalog.mjs` as `runCatalogCommand`;
    - move `runCatalogCheck` to the contract module;
    - stop defaulting `io` to `makeCatalogIo()` in `main`'s signature (line 789). `runCatalogCommand` creates the io when none is injected.

    Afterwards `feature.mjs` names catalog consult only in the refusal text.
  - `installer/scripts/catalog-check.mjs`: import `runCatalogCheck` from the contract module;
  - every existing `installer/tests/catalog-*.test.mjs` that imports a moved name.

**Interfaces:**
- Produces from `feature-catalog-contract.mjs`:
  - `STRENGTHS`, `STATUSES`, `CONCERNS`, `SUPPORTED_MAJOR`, `CONTRACT_VERSION`, `MAX_ENTRIES`, `MAX_BYTES`;
  - `SNAPSHOT_SCHEMA`, `SCHEMA_KEYWORDS`;
  - `validateSchema(value, schema, path?)`, `contractMajor(snapshot)`, `checkSnapshot(snapshot) -> { errors, warnings }`, `formatCheck({ errors, warnings }) -> string[]`;
  - `runCatalogCheck(file: string, out: (line) => void) -> 0 | 1`, behaving exactly as today.
- Re-exported unchanged from `feature-catalog.mjs`, so existing imports keep working: `MAX_BYTES`, `checkSnapshot`, `formatCheck`.
- `feature-catalog.mjs` (Pro): `runCatalogCommand(opts: { action, id?, snapshot?, file? }, { out, cwd, io? }) -> Promise<number>`. Its behaviour and output are those of today's `feature.mjs catalog`. It imports `feature-catalog-fetch.mjs` itself, throws `UsageError` for bad usage with today's messages, and keeps today's output.
- `UsageError` moves from `feature.mjs` (line 43) to `feature-lib.mjs` and is exported. `feature.mjs` and `feature-catalog.mjs` both import it from there, so there is no import cycle, and `main`'s `instanceof UsageError` handling is unchanged.
- `feature.mjs`: `catalog(opts, ctx)` does `await import("./feature-catalog.mjs")` and delegates to `runCatalogCommand`. The import is caught only for `ERR_MODULE_NOT_FOUND` naming that file, which is turned into `UsageError("catalog consult is part of Pencils Down Pro")`. Any other error is rethrown.

**Tests** (`installer/tests/catalog-edition.test.mjs`, assembling each edition into a temp dir with `assemble` from Task 3):
- `the contract module exports no consult function`: no `parseConfig`, `consultText`, `getEntry` or `notConsulted`;
- `free feature catalog refuses politely`: from the free tree, `feature.mjs catalog consult` in a temp git repo that has `.pencils-down/catalog.json` exits non-zero, its output contains the exact refusal text, and there is no stack trace (no `at ` lines);
- `pro feature catalog consults as before`: from the Pro tree, against the local example snapshot, `status` is `consulted`;
- `catalog check works in the free edition`: the free tree's `catalog-check.mjs` on `installer/assets/catalog-contract/1.0.0/example-snapshot.json` exits 0;
- `the contract folder is byte-identical in both editions`.

All existing catalog tests pass unchanged in behaviour.

- [ ] Commit: `refactor(catalog): split the contract check from the pro consult`

### Task 5: the stack seam and the installer in each edition

**Files:**
- Modify:
  - `installer/scripts/init-files.mjs`: compute the available stacks from `*.<stack>` suffixes under `assets/files/`, plus `none`. The default is `dotnet` if available, otherwise `none`. An unknown or unavailable stack fails with the global refusal line, and `fail()` already exits 1. The usage comment lists the stacks as found.
  - `installer/tests/init-files.test.mjs`: the existing `KIT_FILES` stays the Pro expectation.
- Create: `installer/tests/editions-install.test.mjs`, `installer/tests/fixtures/pro-golden.json`

**Interfaces:**
- Consumes: `assemble` (Task 3).
- Produces: `availableStacks(filesDir: string) -> string[]`, exported from `init-files.mjs`. Exporting needs the main-module guard that `catalog-check.mjs` already uses.

**Tests** (`installer/tests/editions-install.test.mjs`, using full `--dry-run` with the stand-in Narrative and ontology-kit checkouts as `init-files.test.mjs` does):
- `free installer defaults to stack none`: output has `(stack: none)`;
- `free installer refuses stack dotnet`: exit 1, the exact refusal line, nothing written;
- `free installer writes seven skills in each skill folder`: no `feature-analyze` under `.claude/skills`, `.agents/skills` or `.kiro/skills`;
- `free installer writes no catalog consult scripts`;
- `pro installer writes what today's installer writes`. This compares the sorted `created`/`updated` paths of `--stack dotnet` and of `--stack none` against `pro-golden.json`. Capture that file from the installer *before* this task's change, and record the commit it came from in the file.
- `free kit refresh leaves a pro skill in place`: a target with `.claude/skills/feature-analyze/SKILL.md`, run free `--skills-only`; the file's bytes are unchanged and its path is not in the summary;
- `available stacks come from the assets`: `["dotnet", "none"]` in the dev tree, `["none"]` in the free tree.

- [ ] Commit: `feat(init-repo): offer only the stacks an edition ships`

### Task 6: boundary, licences and edition docs

**Files:**
- Modify: `publish/free.json` (`forbidden`), `LICENSE` (dev: proprietary), `package.json` (`"license": "UNLICENSED"` for the dev repo), `plugins/pencils-down/.claude-plugin/plugin.json` (licence), `installer/tests/plugin-folder.test.mjs` (both plugin folders)
- Fill in:
  - `publish/free/LICENSE`: the PolyForm Shield 1.0.0 text from polyformproject.org, unaltered, plus the required notice line.
  - `publish/free/README.md`: the current README, adapted for the free edition. It drops the .NET rows, `feature-analyze` and catalog consult; links the website; adds a short "Pencils Down Pro" section saying what Pro adds and how to ask; and adds an "Upgrading from before 1.3.0" note: run `/plugin marketplace update pencils-down`.
  - `publish/free/pages.yml`: today's `.github/workflows/pages.yml`.
  - `publish/pro/README.md`: install steps:
    - remove the free plugin;
    - `gh auth setup-git`;
    - `/plugin marketplace add jamiemitchellconsultants/pencils-down-pro`;
    - `/plugin install pencils-down-pro@pencils-down-pro`.

    It also lists what Pro adds.
  - `publish/pro/LICENSE`: the placeholder "Pencils Down Pro is commercial software. Use requires a licence agreement with James Mitchell. All rights reserved."
  - `publish/pro/marketplace.json`: the marketplace named `pencils-down-pro`, listing the one plugin at `./plugins/pencils-down-pro`.
  - `plugins/pencils-down-pro/.claude-plugin/plugin.json` and its README: as the free ones, but for Pro.
- Create: `scripts/publish/tests/boundary.test.mjs`

**Forbidden in the free edition:**
- paths: `**/feature-analyze/**`, `**/feature-catalog.mjs`, `**/feature-catalog-fetch.mjs`, `**/*.dotnet`, `plugins/pencils-down-pro/**`;
- text: `feature-analyze`, `Catalog consult`, `catalog consult` (the exact refusal string `catalog consult is part of Pencils Down Pro` is allowed), `dotnet-build`, `Blazor`, `<!-- pro -->`, `<!-- /pro -->`, `if:dotnet`, `{{EDITION_REPO}}`;
- `textIgnore`: `installer/assets/catalog-contract/**`.

**Tests** (`scripts/publish/tests/boundary.test.mjs`):
- `the free edition has no pro paths`;
- `the free edition has no pro text`;
- `no edition leaves a placeholder but the commit pin`;
- `the free licence is PolyForm Shield 1.0.0 with the notice`;
- `edition manifests reject a file outside include`: a fixture manifest.

`plugin-folder.test.mjs` gains `the pro plugin folder holds only Markdown, JSON and images`.

- [ ] Commit: `feat(editions): licences, edition docs and the free boundary`

---

## Increment 02 — publishing

### Task 7: the two-commit release

**Files:**
- Create: `scripts/publish/release.mjs`, `scripts/publish.mjs` (the command line), `scripts/publish/tests/release.test.mjs`

**Interfaces:**
- Consumes: `loadManifest`, `assemble` (Task 3).
- Produces: `release({ manifest, sourceRoot, targetDir, version, dryRun = false, git }) -> { treeCommit, pinCommit, tags: string[] }`.
  - `targetDir` is a clone of the edition repo. `git(args: string[], cwd) -> string` is injectable for tests and defaults to `execFileSync("git", …)`.
  - It refuses when `installer-v<version>` or `v<version>` already exists in the target.
  - **Commit 1:**
    - replace every tracked file outside `plugins/` and `.claude-plugin/` with the assembled tree, so deletions are included;
    - commit `release: <edition> <version> installer (from <dev short sha>)`;
    - tag `installer-v<version>`.
  - **Commit 2:**
    - replace `plugins/` and `.claude-plugin/` with the assembled tree, built with `installerCommit` set to commit 1's full SHA;
    - commit `release: <edition> <version> plugin pin`;
    - tag `v<version>`.
  - **Contract tags,** only when `contractTags` is set: for each version in `installer/assets/catalog-contract/published.json` with no `catalog-contract-v<version>` tag in the target, tag commit 1, and force-move `catalog-contract-v<major>` to commit 1.
  - It never pushes. Pushing belongs to the command line.
- Command line: `node scripts/publish.mjs --edition free|pro --version <x.y.z> --target <checkout> [--dry-run] [--push]`.
  - It checks that `--version` equals the dev `package.json` version, and that the target's `origin` URL ends in the manifest's `repo`.
  - `--push` runs `git push origin main` and then `git push origin --tags --force-with-lease` for the moved major contract tag only.

**Tests** (`scripts/publish/tests/release.test.mjs`, against a temp bare repo and clone; never under `rebase --exec`):
- `release makes a tree commit and a pin commit`;
- `the pin commit points every pin at the tree commit`: each pin file's pins all read `<repo>#<treeCommit>`;
- `release tags installer-v and v`;
- `release refuses a version already published`;
- `release removes files the edition no longer has`;
- `a first release adds the plugin only in the pin commit`;
- `free release tags new catalog contract versions and moves the major tag`;
- `pro release makes no contract tags`;
- `dry run changes nothing`;
- `publish refuses a version that is not the package version`;
- `publish refuses a target whose origin is another repo`.

- [ ] Commit: `feat(publish): release an edition as a tree commit and a pin commit`

### Task 8: the publish workflow and version 1.3.0

**Files:**
- Create: `.github/workflows/publish.yml`, `scripts/publish/tests/publish-workflow.test.mjs`
- Modify: `package.json`, `plugins/pencils-down/.claude-plugin/plugin.json` and `plugins/pencils-down-pro/.claude-plugin/plugin.json` (version `1.3.0`)

**Workflow:**
- runs `on: push: tags: ["release-v*"]` with `permissions: contents: read`;
- job `test` runs the test command from the Global Constraints;
- job `publish` needs `test` and has the matrix `edition: [free, pro]`. Each leg:
  - checks the tag's version equals `package.json`'s;
  - clones `git@github.com:jamiemitchellconsultants/<repo>.git` using the SSH key from secret `PUBLISH_KEY_FREE` or `PUBLISH_KEY_PRO`;
  - sets git user `pencils-down-publish`;
  - runs `node scripts/publish.mjs --edition <e> --version <v> --target <clone> --push`.

**Tests** (text assertions on the YAML; no YAML dependency):
- `publish runs on release tags only`;
- `publish tests before publishing`;
- `publish uses one deploy key per edition`;
- `publish checks the tag against the package version`;
- `publish has read-only token permissions`.

- [ ] Commit: `ci(publish): publish both editions on a release tag; version 1.3.0`

### Task 9: instructions for the new way of working

**Files:**
- Modify: `AGENTS.md`, `README.md`, `installer/tests/agents-template.test.mjs` (only if the template changed)

**Content:**
- `AGENTS.md` "Plugin folder and installer" is rewritten:
  - editions come from `publish/*.json`;
  - a new Pro-only file must be added to the free manifest's `exclude` and `forbidden.paths`;
  - Pro-only text goes in edition blocks;
  - pins are placeholders, moved by publishing;
  - the follow-up pin-move pull request procedure is gone;
  - releasing is: bump `package.json` and both `plugin.json` files in a reviewed pull request, then push the tag `release-v<version>` on the merge commit.
- The catalog contract paragraph says the contract tags are made on the public repo by publishing.
- The dogfooding note is unchanged: the kit still runs in place.
- `README.md` becomes the dev repo's README: what the repo is, the two editions and where each is published, how to release, and the layout table including `publish/` and `scripts/publish/`.

**Verification:** the full test command passes.

- [ ] Commit: `docs(agents): describe editions, edition blocks and releasing`

---

## Increment 03 — cut-over

### Task 10: the cut-over check and runbooks

**Files:**
- Create:
  - `scripts/publish/verify-cutover.mjs`;
  - `scripts/publish/tests/verify-cutover.test.mjs`, using `installer/tests/helpers/fake-gh.mjs`;
  - `docs/runbooks/free-pro-cutover.md`, `docs/runbooks/pro-customer-access.md`.

**Interfaces:**
- Produces: `verifyCutover({ gh, owner = "jamiemitchellconsultants", version }) -> string[]` (the misses; empty means all good). The command line prints only the misses and exits 1 if there are any. It checks:
  - `pencils-down-dev` is private;
  - `pencils-down` is public with Issues on;
  - `pencils-down-pro` is private;
  - each edition repo's `main` ruleset blocks pushes and lets only its deploy key bypass;
  - tags `installer-v<version>` and `v<version>` exist on both;
  - `catalog-contract-v1` and `catalog-contract-v1.0.0` exist on `pencils-down`;
  - the pin in each edition's `init-repo` `SKILL.md` on `main` names a commit that exists in that repo;
  - Pages is enabled on `pencils-down`, and not configured on `pencils-down-dev`.

**Tests:**
- `all good gives no misses`;
- `a public dev repo is a miss`;
- `a missing contract tag is a miss`;
- `a pin to an unknown commit is a miss`;
- `a ruleset without the deploy key bypass is a miss`.

**Runbooks.** Both follow James's instruction style: one step at a time; each step names the machine and site; sequential commands are grouped into one pasteable fragment with its variables at the top; secrets are prompted with `read -s`; each step says what and how, not why.

- **Cut-over runbook,** in order:
  1. freeze merges;
  2. rename the repo to `pencils-down-dev` and make it private;
  3. create `pencils-down` (public, Issues on) and `pencils-down-pro` (private);
  4. generate two deploy keys, add each as a write key on its repo, and store the private halves as `PUBLISH_KEY_FREE` and `PUBLISH_KEY_PRO` in the dev repo;
  5. add the rulesets;
  6. merge a pull request that removes the dev `pages.yml`;
  7. push `release-v1.3.0`;
  8. enable Pages on `pencils-down`;
  9. run `verify-cutover`;
  10. re-validate the listing at claude.ai/directory/manage and check the badge, article and awesome-list links;
  11. try a Pro install as a test GitHub user with read access: the npx fetch and `/plugin marketplace add`. If either fails, stop. Release tarballs become a follow-up plan.
- **Customer access runbook:**
  - add a customer: invite a user, or add a team to an organisation, with read access to `pencils-down-pro`;
  - remove a customer;
  - what a customer runs to install and to update;
  - the troubleshooting line for a git credential failure: `gh auth setup-git`.

- [ ] Commit: `feat(publish): cut-over check and runbooks`

### Task 11: perform the cut-over (James, guided)

No code. Step James through `docs/runbooks/free-pro-cutover.md` one step at a time, and read each pasted output against the expected result. The task is done when `verify-cutover --version 1.3.0` prints nothing, and the test Pro install has worked end to end.

- [ ] Record the cut-over in the Narrative through the pull request that removes `pages.yml` (label `narrative-required`), and update the memory notes about the homepage and the directory submission.
