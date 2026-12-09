# 00 — Overview (Tasks 1–11)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This is the detailed implementation plan for the free and Pro split. It expands [the superpowers plan](../../superpowers/plans/2026-12-09-free-pro-split/plan.md), which implements [the design](../../superpowers/specs/2026-12-09-free-pro-split-design.md). Read both before starting. They hold the decisions; this plan holds the code fragments, the skill-text edits and the tests.

The split is not a lifecycle feature, so it has no behaviour ids. The increments are vertical in the sense AGENTS.md means: each one leaves the repo buildable, tested and usable. There is no walking skeleton of authentication or infrastructure. Increment 01 plays that role: both editions can be assembled and tested locally before anything is published.

## Increments

| Increment | Delivers | Tasks | File |
| --- | --- | --- | --- |
| 01 — editions from one tree | Edition blocks, manifests and the assembler, the catalog and stack seams, the free boundary, licences and edition docs. Both editions assemble and pass their tests locally. | 1–6 | [01-editions-from-one-tree.md](01-editions-from-one-tree.md) |
| 02 — publishing | The two-commit release tool and its command line, the publish workflow, version 1.3.0, and AGENTS.md and README for the new way of working. A release tag publishes both editions. | 7–9 | [02-publishing.md](02-publishing.md) |
| 03 — cut-over | The cut-over check, the two runbooks, and the guided cut-over. When it is done, the editions are live and this repo is private. | 10–11 | [03-cut-over.md](03-cut-over.md) |

Execute one increment per session. When an increment's last task is committed and CI is green, post a handoff naming the next increment and stop. Increments 01 and 02 land while this repository is still public, through reviewed pull requests. Task 11 is performed by James, guided one step at a time.

## What gets built, and where

| Path | What it is |
| --- | --- |
| `scripts/publish/edition-text.mjs` | Resolves `<!-- pro -->` and `<!-- free -->` edition blocks, and `<!-- if:dotnet -->` blocks, for one edition. |
| `scripts/publish/glob.mjs` | `*` and `**` path matching. |
| `scripts/publish/assemble.mjs` | Builds one edition's file tree from its manifest. |
| `scripts/publish/release.mjs` | Writes an assembled edition into a clone of its repo as a tree commit and a pin commit, with tags. |
| `scripts/publish.mjs` | The release command line. |
| `scripts/publish/verify-cutover.mjs` | Checks the end state of the cut-over through `gh api` and prints only the misses. |
| `scripts/publish/tests/*.test.mjs` | Tests for the publish tooling. |
| `publish/free.json`, `publish/pro.json` | The edition manifests. |
| `publish/free/`, `publish/pro/` | Edition-only files: READMEs, licences, the Pro marketplace, the public Pages workflow. |
| `plugins/pencils-down-pro/` | The Pro plugin's manifest and README. Its `init-repo` skill is generated from the free one. |
| `installer/assets/lifecycle/scripts/feature-catalog-contract.mjs` | The contract check, split out of `feature-catalog.mjs`. It is in both editions. |
| `installer/scripts/init-files.mjs` | Offers only the stacks whose assets the edition ships. |
| `installer/tests/catalog-edition.test.mjs`, `installer/tests/editions-install.test.mjs` | The catalog and installer tests, run from assembled editions. |
| `.github/workflows/publish.yml` | Publishes both editions on a `release-v*` tag. |
| `docs/runbooks/free-pro-cutover.md`, `docs/runbooks/pro-customer-access.md` | James's step-by-step instructions. |
| `docs/adr/0011-free-and-pro-editions-from-one-private-repo.md`, `docs/ontology.ttl` | The decision record and the vocabulary. |

## Shared conventions

- **Tests.** Run every test with:

  ```
  node --test installer/tests/*.test.mjs scripts/publish/tests/*.test.mjs
  ```

  Never run it under `git rebase --exec`: a test's `git init` flips `core.bare` in the shared worktree config and breaks every worktree. Any test or tool that runs `git` strips `GIT_DIR`, `GIT_WORK_TREE` and `GIT_INDEX_FILE` from the environment it passes to the child process.
- **Repo root from a test file.** Tests under `scripts/publish/tests/` use `resolve(dirname(fileURLToPath(import.meta.url)), "../../..")`. Tests under `installer/tests/` use `"../.."`.
- **Assembling in a test.** Import `assemble` and `loadManifest` from `scripts/publish/assemble.mjs`, then assemble into `mkdtempSync(join(tmpdir(), "edition-"))`. Every test that needs an edition tree calls the shared helper `editionTree(edition)` from `installer/tests/helpers/editions.mjs` (Task 3). The helper caches one tree per edition per test process.
- **Commits.** Every task ends with:

  ```
  git add -A
  git commit -m "<type>(<scope>): <summary>"
  git push
  ```

  Every commit message ends with the repository's attribution line. Pull requests follow AGENTS.md: the fingerprint footer, and the `narrative-required` label with its three sections on the pull request that carries Task 1.
