---
feature: 49
slug: catalog-consult
phase: user
sources: [01-vision.md, 02-behaviours.md, 03-architecture.md]
---

# Catalog consult runbook

The catalog consult runs no service and hosts nothing. It ships in three places, and each has its own operator:

| What | Where it runs | Who operates it |
| --- | --- | --- |
| The consult (`scripts/feature.mjs catalog`, `scripts/feature-catalog*.mjs`, the feature-architect skill) | Wherever an agent runs the architect phase in an adopting repo: a laptop or a cloud agent session | The adopting repo's feature owner |
| The `CatalogContract` 1.0.0 and `pencils-down-catalog-check` | This repository, at the tags `catalog-contract-v1.0.0` and `catalog-contract-v1` | Pencils Down maintainers |
| A `CatalogSnapshot` and its check | The provider's own repository and CI | The catalog provider |

## Deployed environment for acceptance

Acceptance runs in two environments.

- **Local build:** this repository's working tree at the merge of the build (`4f711ad`) or later, with tests run by `node --test installer/tests/*.test.mjs`.
- **Deployed:** a scratch `TargetRepository` whose `LifecycleKit` was installed from the published installer, not from a working tree:

  ```sh
  npx --yes --package=github:jamiemitchellconsultants/pencils-down#4f711add33108434004a6a8fe0068a5b89d6716d pencils-down-init --target <scratch repo> --skills-only
  ```

  It consults three sources in turn: a snapshot committed inside the scratch repo (a path source), the same snapshot at an https URL, and the latest release of a private `GitHub` repository (a release source). The provider side is checked with `npx --yes --package=github:jamiemitchellconsultants/pencils-down#catalog-contract-v1 pencils-down-catalog-check <snapshot>`.

## Deploy

### Pencils Down maintainers: releasing the consult

This has been done for contract 1.0.0 and installer 1.1.0. Repeat it for any later change.

1. Merge the change to `main`.
2. For a new contract version, tag the merge commit `catalog-contract-v<major>.<minor>.<patch>` (never moved) and move `catalog-contract-v<major>` to it, then push both, as `AGENTS.md` describes:

   ```sh
   git tag -a catalog-contract-v1.0.0 -m "Catalog contract 1.0.0 (never moves)" <merge-sha>
   git tag -fa catalog-contract-v1 -m "Catalog contract major 1 (moves to each later compatible 1.x)" <merge-sha>
   git push origin catalog-contract-v1.0.0
   git push -f origin catalog-contract-v1
   ```

   Only the major tag is ever force-pushed. A version folder under `installer/assets/catalog-contract/` is never edited after it is published; `installer/assets/catalog-contract/published.json` and its test enforce that.
3. Tag the same commit `installer-v<version>` and open the pull request that moves every installer pin in `plugins/pencils-down/skills/init-repo/SKILL.md` to it and bumps `version` in `package.json` and `plugins/pencils-down/.claude-plugin/plugin.json`. For this feature that was #82 (pin `4f711ad`, version 1.1.0).

### Adopting repo: turning the consult on

1. **Get a kit that includes the consult.** A new repo gets it from `/init-repo`. A repo set up before installer 1.1.0 refreshes its kit once:

   ```sh
   npx --yes --package=github:jamiemitchellconsultants/pencils-down#4f711add33108434004a6a8fe0068a5b89d6716d pencils-down-init --target . --skills-only
   ```

   Confirm that `scripts/feature-catalog.mjs` and `scripts/feature-catalog-fetch.mjs` now exist, and that `.claude/skills/feature-architect/SKILL.md` has a `## Catalog consult` section. Commit the refreshed kit.
2. **Write `.pencils-down/catalog.json`** and commit it, so it is reviewed under CODEOWNERS like any other change. The source is exactly one of three forms:

   ```json
   { "source": { "path": "docs/catalog-snapshot.json" } }
   ```

   ```json
   { "source": { "url": "https://catalog.example.test/catalog-snapshot.json" }, "token": { "env": "CATALOG_TOKEN" } }
   ```

   ```json
   {
     "source": { "githubRelease": { "repo": "example-org/example-catalog", "asset": "catalog-snapshot.json", "release": "latest" } },
     "token": { "command": ["gh", "auth", "token"] },
     "context": { "workload-type": ["online", "batch"], "hosting": "cloud" }
   }
   ```

   - `path` is relative to the repo root and must stay inside it.
   - `url` and the release `api` must be https, with no user name or password in them.
   - `release` is `"latest"` (the release `GitHub` marks as latest) or a tag; `api` defaults to `https://api.github.com` and is set only for GitHub Enterprise.
   - `token` is optional: `{ "env": "<variable>" }` or `{ "command": ["<program>", "<arg>"] }`. The command runs without a shell and must print the token within 10 seconds. Never put a token itself in the file.
   - `context` gives each dimension one value or a list, in the catalog's own vocabulary.
3. **Make the token available** where the architect phase runs: set the environment variable in the agent session or CI, or sign in the command's tool (for `gh`, `gh auth login`) on the laptop.

### Catalog provider: publishing a snapshot

1. Produce one JSON file that meets `CatalogContract` 1.0.0: see `installer/assets/catalog-contract/1.0.0/contract.md` at the tag `catalog-contract-v1.0.0`.
2. In CI, before publishing, run the check and fail the build on a non-zero exit:

   ```sh
   npx --yes --package=github:jamiemitchellconsultants/pencils-down#catalog-contract-v1 pencils-down-catalog-check catalog-snapshot.json
   ```

3. Publish it where adopting repos can read it: at an https URL, as a release asset, or as a file they copy into their repo.

## Operate

- **When it runs:** only in the architect phase, and only when `.pencils-down/catalog.json` exists. No other skill, no gate and no CI workflow reads the catalog.
- **What it does per run:** one read of the snapshot, saved to `<system temp>/pencils-down-catalog/<revision>-<hash>.json` so the whole run uses one revision; entries are read with `catalog get` from that saved copy.
- **Limits:** 1,000 entries and 5 MB per snapshot; 30 seconds for a remote read; at most 5 redirects; 10 seconds for a token command.
- **Platforms:** CI verifies the consult and the check on Linux with Node 20. macOS, Windows and coding agents other than the one that ran acceptance are supported by design (Node built-ins only, no shell) but not verified.

### Health checks

Run these from the adopting repo's root.

| Check | Command | Healthy result |
| --- | --- | --- |
| The consult is installed | `node scripts/feature.mjs catalog` | `feature catalog: catalog needs one of consult, get or check` and exit 1 (an older kit prints the general usage line instead) |
| The catalog can be consulted | `node scripts/feature.mjs catalog consult` | JSON with `"status":"consulted"` (or `"nothing-applicable"`), the catalog's name and revision, and exit 0 |
| An entry can be read from the run's copy | `node scripts/feature.mjs catalog get --id <id> --snapshot <snapshotFile from the consult>` | `{"status":"found",…}` |
| A snapshot meets the contract | `node scripts/feature.mjs catalog check --file <snapshot>` | `check: 0 errors, …` and exit 0 |

The consult exits 0 for every outcome, so read `status`, not the exit code.

## Recover

Every failure is reported as `"status":"not-consulted"` with a `reason`, and the architect carries on without the catalog. The architecture then reads "Catalog not consulted, because …".

| Reason begins | Cause | Action |
| --- | --- | --- |
| `there is no .pencils-down/catalog.json` | No config | None, if that is intended. Otherwise write the config. |
| `.pencils-down/catalog.json is invalid:` | A malformed config | Fix the field the reason names. |
| `the snapshot file is missing` | A wrong `path` | Fix the path, or commit the snapshot. |
| `the token variable … is not set` / `the token command … failed` | No token where the phase runs | Set the variable, or sign in the command's tool. |
| `… was refused as unauthorised (HTTP 401/403)` | A token without access | Use a token that can read the source. |
| `no such release` / `no such asset` | A wrong `repo`, `release` or `asset` | Correct the config; the reason lists the assets that exist. |
| `the catalog host is unreachable` / `the read timed out after 30 seconds` | Network | Retry when the architect offers to, or carry on without the catalog. |
| `the snapshot uses contract version …` | A snapshot for a contract major this kit does not read | Ask the provider, or refresh the kit when a newer contract major ships. |
| `the snapshot does not meet the contract: N errors` | A broken snapshot (the first five errors and the provider's `contact` are listed) | Report it to the provider's contact; the provider fixes it and republishes. |
| `the snapshot is too large` | Over 1,000 entries or 5 MB | Ask the provider for a smaller snapshot. |

### Rollback

- **Turn the consult off in a repo:** delete or rename `.pencils-down/catalog.json` and commit. The architect behaves exactly as it did before the feature.
- **Return a repo to the previous kit:** re-apply the earlier installer pin with `--skills-only` (`c9b0051b673777424e9896af27305ee680bdad5d`, `installer-v1.0.1`) and commit. The catalog scripts it leaves behind are not called by the older kit; delete `scripts/feature-catalog.mjs` and `scripts/feature-catalog-fetch.mjs` if you want them gone.
- **Return Pencils Down to the previous installer:** revert the pin-move pull request (#82); target repos then get the previous kit on their next `/init-repo`.
- **A provider's broken release:** publish a fixed snapshot as a new latest release. Repos pick it up on their next consult; nothing is cached between runs.
- **Contract tags:** never move or delete `catalog-contract-v<major>.<minor>.<patch>`. If a published contract version is wrong, publish a new version; move `catalog-contract-v<major>` back only to an earlier compatible version.
