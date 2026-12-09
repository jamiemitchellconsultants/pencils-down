# 02 — Publishing (Tasks 7–9)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment releases the editions that increment 01 assembles. It adds:

- the release tool, which writes an edition into a clone of its repo as a tree commit and a pin commit, with tags;
- the command line around it;
- the workflow that runs it on a `release-v<version>` tag;
- version 1.3.0;
- AGENTS.md and README text for the new way of working, where publishing replaces the follow-up pin-move pull request.

It depends on increment 01. When it is done, pushing `release-v1.3.0` publishes both editions, provided the edition repos and their deploy keys exist. Those come in increment 03.

### Task 7: the two-commit release

**Files:**
- Create: `scripts/publish/release.mjs`, `scripts/publish.mjs`
- Test: `scripts/publish/tests/release.test.mjs`

**Interfaces:**

```js
// scripts/publish/release.mjs
/** Runs git in cwd with GIT_DIR, GIT_WORK_TREE and GIT_INDEX_FILE removed from the environment; returns trimmed stdout. */
export function runGit(args, cwd) {}
/** True for paths the pin commit owns: under plugins/ or .claude-plugin/. */
export const isPluginPath = (path) => path.startsWith("plugins/") || path.startsWith(".claude-plugin/");
/**
 * Releases one edition into targetDir, a clone of its EditionRepository on branch main (possibly unborn).
 * 1. Refuses (Error "<edition> <version> is already published: tag <tag> exists") when installer-v<version>
 *    or v<version> exists in targetDir.
 * 2. Assembles the tree (installerCommit null) into a temp dir.
 * 3. Commit 1: deletes every tracked non-plugin path, copies every assembled non-plugin path,
 *    `git add -A`, commits "release: <edition> <version> installer (from <dev short sha>)" (--allow-empty),
 *    tags installer-v<version>.
 * 4. Assembles again with installerCommit = commit 1's full sha into a second temp dir.
 * 5. Commit 2: the same for plugin paths only, commits "release: <edition> <version> plugin pin"
 *    (--allow-empty), tags v<version>.
 * 6. When manifest.contractTags: for each version in installer/assets/catalog-contract/published.json
 *    with no catalog-contract-v<x.y.z> tag, tags commit 1 with it and force-moves catalog-contract-v<x> to commit 1.
 * Never pushes. With dryRun, touches nothing in targetDir and returns null commits.
 * @returns {{ treeCommit: string|null, pinCommit: string|null, tags: string[], files: string[] }}
 *   tags in creation order; files is the assembled tree's file list.
 */
export function release({ manifest, sourceRoot, targetDir, version, dryRun = false, git = runGit }) {}

// scripts/publish.mjs
/**
 * node scripts/publish.mjs --edition free|pro --version <x.y.z> --target <checkout> [--dry-run] [--push]
 * Checks --version equals the dev package.json version ("version <v> is not the package version <p>"),
 * and that targetDir's origin URL names the manifest's repo ("<target> is a clone of <url>, not <repo>").
 * --push: git push origin HEAD:main; each new tag pushed by name; catalog-contract-v<major> tags with --force.
 * Prints one line per commit and tag. Returns 0, or prints "publish: <message>" and returns 1.
 */
export function runPublish(argv, { out = console.log, git = runGit, sourceRoot } = {}) {}
```

- [ ] **Step 1: Write the failing test**

Create `scripts/publish/tests/release.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadManifest } from "../assemble.mjs";
import { release } from "../release.mjs";
import { runPublish } from "../../publish.mjs";
import { ROOT, VERSION } from "../../../installer/tests/helpers/editions.mjs";

const ENV = (() => {
  const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.test", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.test" };
  for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) delete env[key];
  return env;
})();
const git = (args, cwd) => execFileSync("git", args, { cwd, env: ENV, encoding: "utf8" }).trim();
const manifest = (edition) => loadManifest(join(ROOT, "publish", `${edition}.json`));

// A bare remote named <name>.git and a clone of it, on an unborn main.
function target(name = "pencils-down") {
  const base = mkdtempSync(join(tmpdir(), "release-"));
  git(["init", "-q", "--bare", "--initial-branch=main", `${name}.git`], base);
  git(["clone", "-q", `${name}.git`, "clone"], base);
  return join(base, "clone");
}

const changed = (dir, commit) => git(["show", "--name-only", "--format=", commit], dir).split("\n").filter(Boolean);
const tagged = (dir, tag) => git(["rev-list", "-n", "1", tag], dir);

test("release makes a tree commit and a pin commit", () => {
  const dir = target();
  const { treeCommit, pinCommit } = release({ manifest: manifest("free"), sourceRoot: ROOT, targetDir: dir, version: "1.3.0", git });
  assert.match(treeCommit, /^[0-9a-f]{40}$/);
  assert.equal(git(["rev-parse", "HEAD"], dir), pinCommit);
  assert.equal(git(["rev-parse", "HEAD~1"], dir), treeCommit);
  assert.match(git(["log", "-1", "--format=%s", treeCommit], dir), /^release: free 1\.3\.0 installer \(from [0-9a-f]{7,}\)$/);
  assert.equal(git(["log", "-1", "--format=%s", pinCommit], dir), "release: free 1.3.0 plugin pin");
});

test("the pin commit points every pin at the tree commit", () => {
  for (const edition of ["free", "pro"]) {
    const dir = target(edition === "free" ? "pencils-down" : "pencils-down-pro");
    const m = manifest(edition);
    const { treeCommit } = release({ manifest: m, sourceRoot: ROOT, targetDir: dir, version: "1.3.0", git });
    for (const pin of m.pinFiles) {
      const text = readFileSync(join(dir, pin), "utf8");
      const pins = [...text.matchAll(/jamiemitchellconsultants\/(pencils-down[\w-]*)(?:#|\/contents\/[^?]+\?ref=)([0-9a-f{}A-Z_]+)/g)].map((x) => `${x[1]}#${x[2]}`);
      assert.ok(pins.length >= 4, pin);
      assert.deepEqual([...new Set(pins)], [`${m.repo}#${treeCommit}`], pin);
    }
  }
});

test("release tags installer-v and v", () => {
  const dir = target();
  const { treeCommit, pinCommit, tags } = release({ manifest: manifest("free"), sourceRoot: ROOT, targetDir: dir, version: "1.3.0", git });
  assert.equal(tagged(dir, "installer-v1.3.0"), treeCommit);
  assert.equal(tagged(dir, "v1.3.0"), pinCommit);
  assert.deepEqual(tags.slice(0, 2), ["installer-v1.3.0", "v1.3.0"]);
});

test("release refuses a version already published", () => {
  const dir = target();
  release({ manifest: manifest("free"), sourceRoot: ROOT, targetDir: dir, version: "1.3.0", git });
  const head = git(["rev-parse", "HEAD"], dir);
  assert.throws(() => release({ manifest: manifest("free"), sourceRoot: ROOT, targetDir: dir, version: "1.3.0", git }), /free 1\.3\.0 is already published: tag installer-v1\.3\.0 exists/);
  assert.equal(git(["rev-parse", "HEAD"], dir), head);
});

test("release removes files the edition no longer has", () => {
  const dir = target();
  writeFileSync(join(dir, "stale.txt"), "old\n");
  execFileSync("mkdir", ["-p", join(dir, "plugins/gone")]);
  writeFileSync(join(dir, "plugins/gone/README.md"), "old\n");
  git(["add", "-A"], dir);
  git(["commit", "-q", "-m", "an earlier release"], dir);
  release({ manifest: manifest("free"), sourceRoot: ROOT, targetDir: dir, version: "1.3.0", git });
  assert.equal(existsSync(join(dir, "stale.txt")), false);
  assert.equal(existsSync(join(dir, "plugins/gone/README.md")), false);
  assert.equal(git(["status", "--porcelain"], dir), "");
});

test("a first release adds the plugin only in the pin commit", () => {
  const dir = target();
  const { treeCommit, pinCommit } = release({ manifest: manifest("free"), sourceRoot: ROOT, targetDir: dir, version: "1.3.0", git });
  const first = changed(dir, treeCommit);
  const second = changed(dir, pinCommit);
  assert.ok(first.includes("installer/scripts/init-files.mjs"));
  assert.deepEqual(first.filter((p) => p.startsWith("plugins/") || p.startsWith(".claude-plugin/")), []);
  assert.ok(second.includes("plugins/pencils-down/skills/init-repo/SKILL.md"));
  assert.deepEqual(second.filter((p) => !p.startsWith("plugins/") && !p.startsWith(".claude-plugin/")), []);
});

test("free release tags new catalog contract versions and moves the major tag", () => {
  const dir = target();
  const first = release({ manifest: manifest("free"), sourceRoot: ROOT, targetDir: dir, version: "1.3.0", git });
  assert.equal(tagged(dir, "catalog-contract-v1.0.0"), first.treeCommit);
  assert.equal(tagged(dir, "catalog-contract-v1"), first.treeCommit);
  const second = release({ manifest: manifest("free"), sourceRoot: ROOT, targetDir: dir, version: "1.3.1", git });
  assert.equal(tagged(dir, "catalog-contract-v1.0.0"), first.treeCommit);
  assert.equal(tagged(dir, "catalog-contract-v1"), first.treeCommit);
  assert.deepEqual(second.tags, ["installer-v1.3.1", "v1.3.1"]);
});

test("pro release makes no contract tags", () => {
  const dir = target("pencils-down-pro");
  const { tags } = release({ manifest: manifest("pro"), sourceRoot: ROOT, targetDir: dir, version: "1.3.0", git });
  assert.deepEqual(tags, ["installer-v1.3.0", "v1.3.0"]);
  assert.equal(git(["tag", "-l", "catalog-contract-*"], dir), "");
});

test("dry run changes nothing", () => {
  const dir = target();
  const result = release({ manifest: manifest("free"), sourceRoot: ROOT, targetDir: dir, version: "1.3.0", dryRun: true, git });
  assert.equal(result.treeCommit, null);
  assert.ok(result.files.includes("installer/scripts/init-files.mjs"));
  assert.equal(git(["status", "--porcelain"], dir), "");
  assert.equal(git(["tag", "-l"], dir), "");
  assert.throws(() => git(["rev-parse", "--verify", "-q", "HEAD"], dir));
});

test("publish refuses a version that is not the package version", () => {
  const lines = [];
  const code = runPublish(["--edition", "free", "--version", "0.0.1", "--target", target()], { out: (l) => lines.push(l), git, sourceRoot: ROOT });
  assert.equal(code, 1);
  assert.match(lines.join("\n"), new RegExp(`publish: version 0\\.0\\.1 is not the package version ${VERSION.replace(/\./g, "\\.")}`));
});

test("publish refuses a target whose origin is another repo", () => {
  const lines = [];
  const code = runPublish(["--edition", "free", "--version", VERSION, "--target", target("other")], { out: (l) => lines.push(l), git, sourceRoot: ROOT });
  assert.equal(code, 1);
  assert.match(lines.join("\n"), /publish: .* is a clone of .*other\.git, not pencils-down/);
});

test("publish pushes the commits and tags", () => {
  const dir = target();
  const code = runPublish(["--edition", "free", "--version", VERSION, "--target", dir, "--push"], { out: () => {}, git, sourceRoot: ROOT });
  assert.equal(code, 0);
  const remote = join(dir, "..", "pencils-down.git");
  assert.equal(git(["rev-parse", "main"], remote), git(["rev-parse", "HEAD"], dir));
  for (const tag of [`installer-v${VERSION}`, `v${VERSION}`, "catalog-contract-v1.0.0", "catalog-contract-v1"]) assert.ok(git(["tag", "-l", tag], remote), tag);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node --test scripts/publish/tests/release.test.mjs`

Expected: FAIL with `Cannot find module '.../scripts/publish/release.mjs'`.

- [ ] **Step 3: Implement `scripts/publish/release.mjs`**

- `runGit` is `execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim()`, with the three `GIT_*` variables deleted from a copy of `process.env`.
- Assemble with `assemble` from `assemble.mjs` into `mkdtempSync(join(tmpdir(), "release-tree-"))`. Remove both temp dirs in a `finally`.
- The dev short SHA is `git(["rev-parse", "--short", "HEAD"], sourceRoot)`.
- To replace one side (`select` is `isPluginPath` or its negation):
  1. List `git(["ls-files", "-z"], targetDir).split("\0").filter(Boolean).filter(select)` and `rmSync` each, with `{ force: true }`.
  2. For each assembled file with `select(path)`, `mkdirSync(dirname(dest), { recursive: true })` and `copyFileSync`.
  3. Run `git(["add", "-A"], targetDir)`.
  4. Run `git(["commit", "-q", "--allow-empty", "-m", message], targetDir)`, then read the commit with `git(["rev-parse", "HEAD"], targetDir)`.
- An existing tag shows up in `git(["tag", "-l", name], targetDir) !== ""`. Read the contract versions from `JSON.parse(readFileSync(join(sourceRoot, "installer/assets/catalog-contract/published.json")))`, in key order.
- `dryRun` assembles once, removes the temp dir, and returns `{ treeCommit: null, pinCommit: null, tags: <the tags it would create>, files }`.

- [ ] **Step 4: Implement `scripts/publish.mjs`**

Parse with a small loop that matches `init-files.mjs`'s style: `--edition`, `--version` and `--target` take values; `--dry-run` and `--push` are flags; anything else is `unknown option "<arg>"`.

1. `sourceRoot` defaults to the repo root derived from `import.meta.url`.
2. Load `publish/<edition>.json`. An edition other than free or pro is `--edition must be free or pro`.
3. Check the version against `package.json`.
4. Check that `git(["remote", "get-url", "origin"], target)` ends with `/${repo}.git`, `:${repo}.git`, `/${repo}` or `:${repo}`.
5. Call `release` and print, in this order:
   - `tree    <sha>`
   - `pin     <sha>`
   - `tag     <name>` for each tag
6. With `--push`:
   - `git(["push", "-q", "origin", "HEAD:main"], target)`;
   - for each tag not matching `/^catalog-contract-v\d+$/`, `git(["push", "-q", "origin", \`refs/tags/${tag}\`], target)`;
   - for each tag that does match, the same with `"--force"` before `"origin"`.
7. Catch every error and print `publish: <message>`.

Guard the command-line entry as `catalog-check.mjs` does: `realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)`.

- [ ] **Step 5: Run the tests to make sure they pass**

Run: `node --test scripts/publish/tests/release.test.mjs`

Expected: PASS, 12 tests. Each test assembles the real tree, so allow a few seconds each.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(publish): release an edition as a tree commit and a pin commit"
git push
```

### Task 8: the publish workflow and version 1.3.0

**Files:**
- Create: `.github/workflows/publish.yml`
- Modify:
  - `package.json` (`"version": "1.3.0"`)
  - `plugins/pencils-down/.claude-plugin/plugin.json` (`"version": "1.3.0"`)
  - `plugins/pencils-down-pro/.claude-plugin/plugin.json` (`"version": "1.3.0"`)
- Test: `scripts/publish/tests/publish-workflow.test.mjs`

**Interfaces:**

```yaml
# Consumes: scripts/publish.mjs (Task 7); repository secrets PUBLISH_KEY_FREE and PUBLISH_KEY_PRO
#   (private halves of the write deploy keys on pencils-down and pencils-down-pro, added in Task 11).
# Produces: on a pushed tag release-v<version> whose commit is on main, both editions published,
#   free first, then pro.
```

- [ ] **Step 1: Write the failing test**

Create `scripts/publish/tests/publish-workflow.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../../../installer/tests/helpers/editions.mjs";

const read = (path) => readFileSync(join(ROOT, path), "utf8");
const WORKFLOW = read(".github/workflows/publish.yml");
const TESTS = read(".github/workflows/tests.yml");
const testCommand = (yaml) => yaml.match(/run: (node --test [^\n]+)/)[1];

test("publish runs on release tags only", () => {
  assert.match(WORKFLOW, /^on:\n  push:\n    tags: \["release-v\*"\]\n/m);
  assert.doesNotMatch(WORKFLOW, /pull_request|branches:/);
});

test("publish tests before publishing", () => {
  assert.equal(testCommand(WORKFLOW), testCommand(TESTS));
  assert.match(WORKFLOW, /  publish:\n    needs: test\n/);
});

test("publish uses one deploy key per edition", () => {
  assert.match(WORKFLOW, /edition: free\n\s+repo: pencils-down\n\s+key: PUBLISH_KEY_FREE/);
  assert.match(WORKFLOW, /edition: pro\n\s+repo: pencils-down-pro\n\s+key: PUBLISH_KEY_PRO/);
  assert.match(WORKFLOW, /secrets\[matrix\.key\]/);
  assert.match(WORKFLOW, /max-parallel: 1/);
});

test("publish checks the tag against the package version", () => {
  assert.match(WORKFLOW, /GITHUB_REF_NAME#release-v/);
  assert.match(WORKFLOW, /require\("\.\/package\.json"\)\.version/);
  assert.match(WORKFLOW, /merge-base --is-ancestor "\$GITHUB_SHA" origin\/main/);
});

test("publish has read-only token permissions", () => {
  assert.match(WORKFLOW, /^permissions:\n  contents: read\n/m);
  assert.doesNotMatch(WORKFLOW, /contents: write/);
});

test("package and plugins carry the same version", () => {
  const version = JSON.parse(read("package.json")).version;
  assert.equal(version, "1.3.0");
  for (const plugin of ["pencils-down", "pencils-down-pro"]) {
    assert.equal(JSON.parse(read(`plugins/${plugin}/.claude-plugin/plugin.json`)).version, version, plugin);
  }
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node --test scripts/publish/tests/publish-workflow.test.mjs`

Expected: FAIL with `ENOENT` for `.github/workflows/publish.yml`.

- [ ] **Step 3: Write `.github/workflows/publish.yml`**

```yaml
# Publishes the free edition to jamiemitchellconsultants/pencils-down and Pro to
# jamiemitchellconsultants/pencils-down-pro when a release-v<version> tag is pushed on main.
name: publish

on:
  push:
    tags: ["release-v*"]

permissions:
  contents: read

concurrency:
  group: publish
  cancel-in-progress: false

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: node --test installer/tests/*.test.mjs scripts/publish/tests/*.test.mjs

  publish:
    needs: test
    runs-on: ubuntu-latest
    strategy:
      max-parallel: 1
      fail-fast: true
      matrix:
        include:
          - edition: free
            repo: pencils-down
            key: PUBLISH_KEY_FREE
          - edition: pro
            repo: pencils-down-pro
            key: PUBLISH_KEY_PRO
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - name: Check the tag
        run: |
          version="${GITHUB_REF_NAME#release-v}"
          package="$(node -p 'require("./package.json").version')"
          if [ "$version" != "$package" ]; then echo "tag $GITHUB_REF_NAME does not match package.json $package"; exit 1; fi
          git fetch -q origin main
          if ! git merge-base --is-ancestor "$GITHUB_SHA" origin/main; then echo "tag $GITHUB_REF_NAME is not on main"; exit 1; fi
          echo "VERSION=$version" >> "$GITHUB_ENV"
      - name: Clone the edition repository
        env:
          KEY: ${{ secrets[matrix.key] }}
        run: |
          install -m 700 -d "$HOME/.ssh"
          printf '%s\n' "$KEY" > "$HOME/.ssh/publish_key"
          chmod 600 "$HOME/.ssh/publish_key"
          ssh-keyscan -t ed25519 github.com >> "$HOME/.ssh/known_hosts" 2>/dev/null
          echo "GIT_SSH_COMMAND=ssh -i $HOME/.ssh/publish_key -o IdentitiesOnly=yes" >> "$GITHUB_ENV"
          GIT_SSH_COMMAND="ssh -i $HOME/.ssh/publish_key -o IdentitiesOnly=yes" \
            git clone -q "git@github.com:jamiemitchellconsultants/${{ matrix.repo }}.git" "$RUNNER_TEMP/edition"
          git -C "$RUNNER_TEMP/edition" config user.name pencils-down-publish
          git -C "$RUNNER_TEMP/edition" config user.email pencils-down-publish@users.noreply.github.com
      - name: Publish
        run: node scripts/publish.mjs --edition ${{ matrix.edition }} --version "$VERSION" --target "$RUNNER_TEMP/edition" --push
```

- [ ] **Step 4: Set version 1.3.0**

Set `"version": "1.3.0"` in `package.json` and in both `plugin.json` files.

- [ ] **Step 5: Run the whole suite**

Run: `node --test installer/tests/*.test.mjs scripts/publish/tests/*.test.mjs`

Expected: PASS. The release tests take `VERSION` from `package.json`, so they now publish `1.3.0`.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "ci(publish): publish both editions on a release tag; version 1.3.0"
git push
```

### Task 9: instructions for the new way of working

**Files:**
- Modify: `AGENTS.md`, `README.md`

**Interfaces:**

```text
Consumes: the publish tooling and workflow (Tasks 3–8). Produces: no code; the rules later sessions follow.
```

- [ ] **Step 1: Rewrite AGENTS.md's "Plugin folder and installer" section**

Replace the whole section with:

```markdown
## Editions, plugin folders and the installer

This repository is private and publishes two editions. Neither edition repository takes pull
requests; change things here.

| Edition | Published to | Manifest | Plugin folder |
| --- | --- | --- | --- |
| Free (PolyForm Shield 1.0.0) | `jamiemitchellconsultants/pencils-down` (public) | `publish/free.json` | `plugins/pencils-down/` |
| Pro (commercial) | `jamiemitchellconsultants/pencils-down-pro` (private) | `publish/pro.json` | `plugins/pencils-down-pro/`; its `init-repo` skill is generated from the free one |

- A manifest is an allowlist: only paths its `include` globs match, minus its `exclude` globs, plus
  its `map` entries, are published. Tests, docs, Narrative and this file are never published.
- **A new Pro-only file** goes into `publish/free.json` twice: in `exclude` and in
  `forbidden.paths`. `scripts/publish/tests/boundary.test.mjs` fails on any Pro path or text in
  the free edition.
- **Pro-only text** in a `.md`, `.mdc` or `.tmpl` file goes between `<!-- pro -->` and
  `<!-- /pro -->`, each on its own line; text only the free edition carries goes between
  `<!-- free -->` and `<!-- /free -->`. Blocks never nest. Do not weaken `forbidden` to get a
  change through.
- Plugin folders hold Markdown, JSON and images only (the Claude plugin directory refuses anything
  else from an unverified organisation); `installer/tests/plugin-folder.test.mjs` enforces it.
- Installer pins in `init-repo` are placeholders, `{{EDITION_REPO}}#{{INSTALLER_COMMIT}}`. Never
  write a commit there: publishing fills them in.
- **Releasing:** in a reviewed pull request, set the same `version` in `package.json` and both
  `plugin.json` files. After it merges, tag the merge commit on `main` `release-v<version>` and
  push the tag. `.github/workflows/publish.yml` runs the tests, then publishes each edition as two
  commits: the tree (tagged `installer-v<version>`) and the plugin pinned to it (tagged
  `v<version>`). There is no follow-up pin-move pull request any more.
- The catalog contract lives in `installer/assets/catalog-contract/<version>/`, and a published
  version folder is never edited: `installer/assets/catalog-contract/published.json` records each
  file's hash, and `installer/tests/catalog-contract.test.mjs` fails if one changes. Publishing the
  free edition tags a new contract version `catalog-contract-v<major>.<minor>.<patch>` on
  `jamiemitchellconsultants/pencils-down` and moves `catalog-contract-v<major>` to it. Providers run
  `pencils-down-catalog-check` from that repository at the major tag.
- Pro customers get read access to `pencils-down-pro` as `docs/runbooks/pro-customer-access.md`
  describes.
```

- [ ] **Step 2: Rewrite README.md for the dev repo**

The README becomes the dev repo's own:

1. **Title and a two-line summary.** "pencils-down-dev: the private source of Pencils Down. It publishes the free edition to [jamiemitchellconsultants/pencils-down](https://github.com/jamiemitchellconsultants/pencils-down) and Pencils Down Pro to jamiemitchellconsultants/pencils-down-pro."
2. **"Editions".** The table from the new AGENTS.md section, without the manifest column.
3. **"Releasing".** The releasing bullet from AGENTS.md, word for word.
4. **"Repository layout".** Today's table plus three rows:
   - `publish/`: the edition manifests and edition-only files;
   - `scripts/publish/`: the assembler, release tool and cut-over check;
   - `plugins/pencils-down-pro/`: the Pro plugin's manifest and README.
5. **"Contributing".** Kept.
6. **"License".** "Proprietary. See [LICENSE](LICENSE)."

Move the user-facing content (install, skills, how it compares) out. It already lives in `publish/free/README.md`.

- [ ] **Step 3: Run the whole suite**

Run: `node --test installer/tests/*.test.mjs scripts/publish/tests/*.test.mjs`

Expected: PASS. No test reads either file's prose. If `node scripts/check-ontology-terms.mjs` checks AGENTS.md, run it too: `EditionRepository` and the other backticked terms are defined by Task 1.

- [ ] **Step 4: Commit and push**

```
git add -A
git commit -m "docs(agents): describe editions, edition blocks and releasing"
git push
```
