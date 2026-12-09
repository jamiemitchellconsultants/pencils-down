# 01 — Editions from one tree (Tasks 1–6)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment lets the dev repo produce both editions locally:

- it marks the Pro-only text with edition blocks;
- it adds the manifests and the assembler;
- it adds the two runtime seams: the lazily loaded catalog consult, and stacks offered only when their assets ship;
- it adds the free-edition boundary, the licences and the edition docs.

It depends on nothing outside the repo. When it is done, `assemble` builds a free tree and a Pro tree. The free tree's installer writes seven skills, refuses `--stack dotnet` and `feature.mjs catalog` politely, and still runs `pencils-down-catalog-check`. The Pro tree's installer writes exactly what today's installer writes. Nothing is published yet.

### Task 1: records and vocabulary

**Files:**
- Create: `docs/adr/0011-free-and-pro-editions-from-one-private-repo.md`
- Modify: `docs/ontology.ttl`, then regenerate `docs/ontology.md`

**Interfaces:**

```js
// Produces vocabulary the later tasks' prose uses (backticked PascalCase must be defined):
//   Edition (Enum: free, pro)          — which edition a published tree is
//   EditionRepository (Entity)          — a GitHub repo that holds one published Edition
//   EditionBlock (Value object)         — a span of Markdown or template text kept by one Edition only
//   PublishEdition (Use case)           — assemble an Edition and release it to its EditionRepository
//   publishedTo (Edition → EditionRepository, 1 → 1)
```

- [ ] **Step 1: Write the ADR**

Number it `0011`. Before writing, check that no ADR on the default branch or on any `origin/project/*` branch already uses 0011:

```
git fetch origin
git ls-tree --name-only origin/main docs/adr/
```

Then create `docs/adr/0011-free-and-pro-editions-from-one-private-repo.md`:

```markdown
---
status: accepted
date: 2026-12-09
feature: none
---

# 0011. Free and Pro editions published from one private repository

## Context

Pencils Down is to have a commercial edition, Pencils Down Pro, alongside a free one, and this
repository is to go private. Copies made under the MIT licence stay MIT. The free edition must stay
worth using on its own: it carries the gated persona lifecycle, which is how people find Pencils
Down. Pro adds feature-analyze, catalog consult, the architecture baseline and the .NET build
workflow.

## Decision

This repository, renamed `pencils-down-dev` and made private, stays the one place development
happens. A publish tool assembles each edition from an allowlist manifest (`publish/free.json`,
`publish/pro.json`) and releases it to its own repository: the free edition to a new public
`pencils-down` under PolyForm Shield 1.0.0, and Pro to a new private `pencils-down-pro` under a
commercial licence. Pro-only text in Markdown and templates sits in edition blocks. Each release is
two commits, the tree and then the plugin pinned to that tree, so the pin moves as part of
publishing.

## Consequences

- One codebase and one test suite; the edition repos take no pull requests.
- The public repo starts with fresh history. Installs made before 1.3.0 pin a commit it does not
  have, so `/init-repo` fails for them until they run `/plugin marketplace update pencils-down`.
- Pro customers are billed outside GitHub and given read access to `pencils-down-pro` by hand.
- The catalog contract and its check stay free, and its tags move to the public repo.
- A new Pro-only file must be added to the free manifest's exclude and forbidden lists.
```

If the template in `installer/assets/lifecycle/skills/feature/templates/adr.md` names more frontmatter keys than this, copy its keys and leave `supersedes` empty.

- [ ] **Step 2: Add the vocabulary to `docs/ontology.ttl`**

Add after `:Stack_none`:

```turtle
:Edition a owl:Class ;
    rdfs:subClassOf kit:Enum ;
    rdfs:label "Edition" ;
    rdfs:comment "Which published form of Pencils Down a tree is. Both are assembled from this repository by `PublishEdition`; the free edition leaves out the Pro-only files and `EditionBlock`s." .

:Edition_free a :Edition ;
    rdfs:label "free" .

:Edition_pro a :Edition ;
    rdfs:label "pro" .

:EditionRepository a owl:Class ;
    rdfs:subClassOf kit:Entity ;
    rdfs:label "EditionRepository" ;
    rdfs:comment "A `GitHub` repository holding one published `Edition`: `pencils-down` (public, free) or `pencils-down-pro` (private, Pro)." ;
    kit:hasProperty "name" ;
    kit:hasProperty "visibility" ;
    kit:invariant "receives commits only from the publish tool, through a deploy key that its ruleset lets bypass the block on pushes; it takes no pull requests." ;
    kit:definedIn "[publish manifests](../publish)" .

:EditionBlock a owl:Class ;
    rdfs:subClassOf kit:ValueObject ;
    rdfs:label "EditionBlock" ;
    rdfs:comment "A span of Markdown or template text between `<!-- pro -->` and `<!-- /pro -->` (or `<!-- free -->` and `<!-- /free -->`), each marker alone on its line. The `Edition` it names keeps the content; the other drops it." ;
    kit:definedIn "[edition-text.mjs](../scripts/publish/edition-text.mjs)" .

:PublishEdition a owl:Class ;
    rdfs:subClassOf kit:UseCase ;
    rdfs:label "PublishEdition" ;
    rdfs:comment "Assembles one `Edition` from its manifest and releases it to its `EditionRepository` as a tree commit and a pin commit, with tags." ;
    kit:actor "The publish workflow, on a `release-v<version>` tag" ;
    kit:definedIn "[release.mjs](../scripts/publish/release.mjs)" .
```

Add after `:pointsTo`:

```turtle
:publishedTo a owl:ObjectProperty ;
    rdfs:domain :Edition ;
    rdfs:range :EditionRepository ;
    rdfs:label "publishedTo" ;
    kit:cardinality "1 → 1" .
```

Check that `kit:ValueObject` is the class name the kit uses. Run `grep -n "kit:ValueObject\|kit:UseCase\|kit:Enum" docs/ontology.ttl`. If no `kit:ValueObject` appears, use `kit:Entity` for `EditionBlock`.

Change these comments:

- `:Baseline`: replace "the .NET build workflow (for `Stack` dotnet only), the `ArchitectureBaseline` (for `Stack` dotnet only)" with "the .NET build workflow and the `ArchitectureBaseline` (for `Stack` dotnet, Pro `Edition` only)".
- `:Marketplace`: make it "The Claude Code plugin marketplace an `EditionRepository` is, declared in `.claude-plugin/marketplace.json` (name `pencils-down` for the free `Edition`, `pencils-down-pro` for Pro)."
- `:Plugin`: replace "(name `pencils-down`)" with "(name `pencils-down` or `pencils-down-pro`, one per `Edition`)".
- `:LifecycleKit`: append " The feature-analyze skill and the catalog consult scripts ship in the Pro `Edition` only."

- [ ] **Step 3: Regenerate and check**

```
node scripts/build-ontology.mjs
node scripts/build-ontology.mjs --check
node scripts/check-ontology-terms.mjs
```

Expected: the build rewrites `docs/ontology.md`, and both checks print no errors and exit 0.

- [ ] **Step 4: Commit and push**

```
git add -A
git commit -m "docs(editions): record the free and pro split and its vocabulary"
git push
```

### Task 2: edition blocks

**Files:**
- Create: `scripts/publish/edition-text.mjs`
- Test: `scripts/publish/tests/edition-text.test.mjs`
- Modify:
  - `installer/assets/lifecycle/skills/feature-architect/SKILL.md`
  - `installer/assets/lifecycle/skills/feature/SKILL.md`
  - `plugins/pencils-down/skills/init-repo/SKILL.md`
  - `plugins/pencils-down/README.md`
- Modify: `installer/tests/plugin-folder.test.mjs` (pins are placeholders now)
- Modify: `.github/workflows/tests.yml`

**Interfaces:**

```js
// scripts/publish/edition-text.mjs
export const EDITIONS = ["free", "pro"];

/** Thrown for an unclosed, stray or nested edition marker; the message starts "line <n>: ". */
export class EditionBlockError extends Error {}

/**
 * Returns the text as `edition` publishes it. Marker lines match /^\s*<!-- (\/)?(pro|free) -->\s*$/.
 * The named edition keeps a block's content and loses its marker lines; the other edition loses
 * both. The free edition also drops `<!-- if:dotnet -->` … `<!-- endif -->` blocks (markers
 * included); Pro keeps them untouched, because init-files.mjs renders them.
 * @param {string} text
 * @param {"free"|"pro"} edition
 * @returns {string}
 * @throws {EditionBlockError}
 */
export function resolveEdition(text, edition) {}

/** True when the text still holds a pro or free marker line. */
export function hasEditionMarkers(text) {}
```

- [ ] **Step 1: Write the failing test**

Create `scripts/publish/tests/edition-text.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { EditionBlockError, hasEditionMarkers, resolveEdition } from "../edition-text.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const ARCHITECT = "installer/assets/lifecycle/skills/feature-architect/SKILL.md";
const FEATURE = "installer/assets/lifecycle/skills/feature/SKILL.md";
const INIT_REPO = "plugins/pencils-down/skills/init-repo/SKILL.md";

const walk = (dir) =>
  readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(ROOT, path)).isDirectory() ? walk(path) : [path];
  });

test("free drops a pro block and its markers", () => {
  assert.equal(resolveEdition("a\n<!-- pro -->\nb\n<!-- /pro -->\nc", "free"), "a\nc");
});

test("pro keeps a pro block's content and drops its markers", () => {
  assert.equal(resolveEdition("a\n<!-- pro -->\nb\n<!-- /pro -->\nc", "pro"), "a\nb\nc");
});

test("pro drops a free block, free keeps its content", () => {
  const text = "a\n<!-- free -->\nb\n<!-- /free -->\nc";
  assert.equal(resolveEdition(text, "pro"), "a\nc");
  assert.equal(resolveEdition(text, "free"), "a\nb\nc");
});

test("markers may be indented inside a list item", () => {
  const text = "1. one\n   <!-- pro -->\n   more\n   <!-- /pro -->\n2. two";
  assert.equal(resolveEdition(text, "free"), "1. one\n2. two");
  assert.equal(resolveEdition(text, "pro"), "1. one\n   more\n2. two");
});

test("free drops an if:dotnet block, pro keeps it", () => {
  const text = "a\n<!-- if:dotnet -->\nnet\n<!-- endif -->\nb";
  assert.equal(resolveEdition(text, "free"), "a\nb");
  assert.equal(resolveEdition(text, "pro"), text);
});

test("an unclosed pro block throws and names its line", () => {
  assert.throws(() => resolveEdition("a\n<!-- pro -->\nb", "free"), (error) => error instanceof EditionBlockError && /^line 2: /.test(error.message));
});

test("a nested pro block throws", () => {
  assert.throws(() => resolveEdition("<!-- pro -->\n<!-- free -->\nx\n<!-- /free -->\n<!-- /pro -->", "pro"), EditionBlockError);
});

test("a stray closing marker throws", () => {
  assert.throws(() => resolveEdition("a\n<!-- /pro -->", "pro"), /^line 2: /);
});

test("hasEditionMarkers finds a marker line only", () => {
  assert.equal(hasEditionMarkers("x\n  <!-- /free -->\n"), true);
  assert.equal(hasEditionMarkers("say <!-- pro --> inline"), false);
});

test("every kit and plugin Markdown file has balanced blocks", () => {
  const files = [...walk("installer/assets"), ...walk("plugins")].filter((p) => /\.(md|mdc|tmpl)$/.test(p));
  assert.ok(files.length > 10);
  for (const path of files) for (const edition of ["free", "pro"]) assert.doesNotThrow(() => resolveEdition(read(path), edition), path);
});

test("the free architect has no catalog text", () => {
  const text = resolveEdition(read(ARCHITECT), "free");
  assert.doesNotMatch(text, /catalog/i);
  assert.doesNotMatch(text, /feature-analyze/);
  assert.match(text, /## Checkpoint/);
  assert.match(text, /The next skill is feature-dev\./);
});

test("the pro architect keeps the catalog consult", () => {
  const text = resolveEdition(read(ARCHITECT), "pro");
  assert.match(text, /^## Catalog consult$/m);
  assert.match(text, /node scripts\/feature\.mjs catalog consult/);
  assert.match(text, /If the repo has a `\.pencils-down\/catalog\.json` file, also consult the catalog now/);
  assert.match(text, /Suggest a run of feature-analyze first/);
  assert.equal(hasEditionMarkers(text), false);
});

test("the free feature skill does not name feature-analyze", () => {
  assert.doesNotMatch(resolveEdition(read(FEATURE), "free"), /feature-analyze/);
  assert.match(resolveEdition(read(FEATURE), "pro"), /feature-analyze can check the artefacts/);
});

test("the free init-repo skill offers no stack and names no .NET piece", () => {
  const text = resolveEdition(read(INIT_REPO), "free");
  for (const word of [/dotnet/, /Blazor/, /architecture-baseline/, /\.NET/, /feature-analyze/]) assert.doesNotMatch(text, word);
  assert.match(text, /pencils-down-github-settings --repo <owner\/name> --stack none/);
});

test("the pro init-repo skill keeps the stack and the .NET pieces", () => {
  const text = resolveEdition(read(INIT_REPO), "pro");
  for (const word of [/\*\*Stack\*\*/, /dotnet-build\.yml/, /architecture-baseline\.md/, /feature-analyze/]) assert.match(text, word);
});

test("init-repo pins are placeholders", () => {
  const text = read(INIT_REPO);
  assert.doesNotMatch(text, /pencils-down#[0-9a-f]{7,}/);
  assert.doesNotMatch(text, /ref=[0-9a-f]{7,}/);
  assert.ok(text.split("{{EDITION_REPO}}#{{INSTALLER_COMMIT}}").length - 1 >= 4);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node --test scripts/publish/tests/edition-text.test.mjs`

Expected: FAIL with `Cannot find module '.../scripts/publish/edition-text.mjs'`.

- [ ] **Step 3: Implement `scripts/publish/edition-text.mjs`**

Use one pass over `text.split("\n")`, joined again with `"\n"`, so a trailing newline is kept. Track the open block's edition and its 1-based line. The free edition also tracks being inside an `if:dotnet` block, whose markers match `/^\s*<!-- if:dotnet -->\s*$/` and `/^\s*<!-- endif -->\s*$/`. The errors are:

- a second opening marker while one is open: `line <n>: a <edition> block opens inside the <open> block from line <m>`;
- a closing marker that does not match the open block: `line <n>: <!-- /<edition> --> closes no open <edition> block`;
- the end of the text with a block still open: `line <m>: the <edition> block is never closed`.

`resolveEdition` throws a plain `Error` for an edition that is not in `EDITIONS`. `hasEditionMarkers` is `/^\s*<!-- \/?(pro|free) -->\s*$/m.test(text)`.

- [ ] **Step 4: Mark up `feature-architect/SKILL.md`**

1. **Work step 1 (line 42).** The line ends "… as earlier features' architecture does. If the repo has a `.pencils-down/catalog.json` file, also consult the catalog now, as Catalog consult below describes; if it has none, skip that section entirely." Break it after "as earlier features' architecture does." so the item reads:

   ```markdown
   1. Read `01-vision.md`, … as earlier features' architecture does.
      <!-- pro -->
      If the repo has a `.pencils-down/catalog.json` file, also consult the catalog now, as Catalog consult below describes; if it has none, skip that section entirely.
      <!-- /pro -->
   ```

   Keep the first line's text exactly as it is up to that sentence. Indent the three new lines with three spaces.

2. **Line 65.** Wrap it, indented three spaces as it already is:

   ```markdown
      <!-- pro -->
      When the repo has a catalog config, Deployment and runtime also holds a Catalog guidance subsection, as Catalog consult below describes.
      <!-- /pro -->
   ```

3. **The section.** Put `<!-- pro -->` on its own line directly before `## Catalog consult` (line 69), with a blank line before it. Put `<!-- /pro -->` on its own line after the last line of `### Running the phase again`, followed by a blank line and then `## Checkpoint`.

4. **Checkpoint (line 149).** Split the paragraph across lines, with no blank lines, so it reads:

   ```markdown
   Open the phase pull request as persona-common describes. … Then stop, and suggest that the user takes a break before planning starts.
   <!-- pro -->
   Suggest a run of feature-analyze first, to check the vision, behaviours and architecture against each other. It only reports, so whether to run it is the user's call.
   <!-- /pro -->
   The next skill is feature-dev.
   ```

- [ ] **Step 5: Mark up `feature/SKILL.md`**

Wrap step 5 under "Resuming a feature" (line 50), which is the last item of its list:

```markdown
4. Name the next skill. If the gate is closed, show the reasons and say what would meet each one.
<!-- pro -->
5. If the next skill is feature-dev or a later one, mention that feature-analyze can check the artefacts so far against each other. It only reports, so it is optional.
<!-- /pro -->
```

- [ ] **Step 6: Mark up `plugins/pencils-down/skills/init-repo/SKILL.md`**

1. **Frontmatter `description`.** Delete "a docs-skipping .NET build workflow, ". The description is not edition-specific after that.
2. **Gather inputs.** Wrap the line `- **Stack**: \`dotnet\` (default, adds the build workflow) or \`none\`.` in a pro block.
3. **Pins.** Replace every `jamiemitchellconsultants/pencils-down#320c2de518f154ef00debf8a3ecc7e15ffdcc49c` with `jamiemitchellconsultants/{{EDITION_REPO}}#{{INSTALLER_COMMIT}}`. Replace `repos/jamiemitchellconsultants/pencils-down/contents/installer/assets/AGENTS.md.tmpl?ref=320c2de518f154ef00debf8a3ecc7e15ffdcc49c` with `repos/jamiemitchellconsultants/{{EDITION_REPO}}/contents/installer/assets/AGENTS.md.tmpl?ref={{INSTALLER_COMMIT}}`. Leave the badge URL (`github.com/jamiemitchellconsultants/pencils-down`) and the Narrative pin alone.
4. **Step 2's command.** Replace the fenced command with two blocks:

   ````markdown
   <!-- free -->
   ```bash
   npx --yes --package=github:jamiemitchellconsultants/{{EDITION_REPO}}#{{INSTALLER_COMMIT}} pencils-down-init \
     --target <repo> --name <Name> --description "<one line>" --owner <handle> [--dry-run]
   ```
   <!-- /free -->
   <!-- pro -->
   ```bash
   npx --yes --package=github:jamiemitchellconsultants/{{EDITION_REPO}}#{{INSTALLER_COMMIT}} pencils-down-init \
     --target <repo> --name <Name> --description "<one line>" --owner <handle> [--stack none] [--dry-run]
   ```
   <!-- /pro -->
   ````

5. **The baseline review paragraph** ("On an existing repo that already deploys somewhere, review the seeded `docs/architecture-baseline.md` …"). Wrap it in a pro block.
6. **The table.** Wrap the `dotnet-build.yml (.NET only)` and `docs/architecture-baseline.md (.NET only)` rows together in one pro block. Replace the Feature lifecycle kit row with two rows: a free one whose skill list ends "`feature-park`)", and a pro one, identical to today's, whose list ends "`feature-park`, `feature-analyze`)". Put each in its own block. The table renders broken in the dev repo only; every published edition has no markers.
7. **Step 4's command.** Use the same pattern as item 4. The free block's command ends `pencils-down-github-settings --repo <owner/name> --stack none [--dry-run]`, and the pro block's ends `--repo <owner/name> [--stack none] [--dry-run]`.

- [ ] **Step 7: Mark up `plugins/pencils-down/README.md`**

The CI bullet becomes:

```markdown
- **In CI.** The installed workflows run in your repository's GitHub Actions with its own token.
  They use `actions/checkout` and `actions/setup-node`, plus the workflow Project Narrative installs.
<!-- pro -->
  With the .NET stack they also use `actions/setup-dotnet`.
<!-- /pro -->
```

Replace the `## License` section's `MIT` with `See the LICENSE file in the repository that published this plugin.`

- [ ] **Step 8: Update the pin tests in `installer/tests/plugin-folder.test.mjs`**

Replace the two pin tests with:

```js
test("init-repo pins every installer call to the edition placeholder", () => {
  const pins = [...SKILL.matchAll(/jamiemitchellconsultants\/(\{\{EDITION_REPO\}\}|pencils-down[\w-]*)(?:#|\/contents\/[^?]+\?ref=)(\S+?)(?=[\s`"])/g)].map((m) => `${m[1]}#${m[2]}`);
  assert.ok(pins.length >= 4, `${pins.length} pins`);
  assert.deepEqual([...new Set(pins)], ["{{EDITION_REPO}}#{{INSTALLER_COMMIT}}"]);
});

test("init-repo calls only the installer's own commands", () => {
  const bins = Object.keys(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).bin);
  const called = [...SKILL.matchAll(/\{\{EDITION_REPO\}\}#\{\{INSTALLER_COMMIT\}\} (\S+)/g)].map((m) => m[1]);
  assert.ok(called.length >= 3);
  for (const name of called) assert.ok(bins.includes(name), name);
  assert.doesNotMatch(SKILL, /CLAUDE_PLUGIN_ROOT/);
});
```

- [ ] **Step 9: Run the new tests to make sure they pass**

Run: `node --test scripts/publish/tests/edition-text.test.mjs`

Expected: PASS, 16 tests.

- [ ] **Step 10: Run the whole suite**

In `.github/workflows/tests.yml`, change the run line to:

```yaml
      - run: node --test installer/tests/*.test.mjs scripts/publish/tests/*.test.mjs
```

Run: `node --test installer/tests/*.test.mjs scripts/publish/tests/*.test.mjs`

Expected: PASS. The catalog skill tests still find their sentences, because the dev text still holds them. If a test matched a sentence across the new line break in step 1 or the checkpoint, change that test to match the two halves separately. Do not join the lines again.

- [ ] **Step 11: Commit and push**

```
git add -A
git commit -m "feat(editions): mark pro-only skill text with edition blocks"
git push
```

### Task 3: manifests and the assembler

**Files:**
- Create: `scripts/publish/glob.mjs`, `scripts/publish/assemble.mjs`
- Create: `publish/free.json`, `publish/pro.json`
- Create stubs, which Task 6 fills in:
  - `publish/free/README.md` (`# Pencils Down`)
  - `publish/free/LICENSE` (`PolyForm Shield License 1.0.0`)
  - `publish/free/pages.yml` (a copy of `.github/workflows/pages.yml`)
  - `publish/pro/README.md` (`# Pencils Down Pro`)
  - `publish/pro/LICENSE` (`Pencils Down Pro is commercial software.`)
  - `publish/pro/marketplace.json`
  - `plugins/pencils-down-pro/.claude-plugin/plugin.json`
  - `plugins/pencils-down-pro/README.md` (`# Pencils Down Pro plugin`)
- Create: `installer/tests/helpers/editions.mjs`
- Test: `scripts/publish/tests/assemble.test.mjs`

**Interfaces:**

```js
// scripts/publish/glob.mjs
// Compiles a repo-relative glob: a double star spans folders ("a/**" matches everything under a/,
// "**/x" matches x at any depth); a single star stays within one segment.
export function globToRegExp(pattern) {}
/** True when the `/`-separated repo-relative path matches. */
export function matchGlob(pattern, path) {}

// scripts/publish/assemble.mjs
/**
 * @typedef {{ edition: "free"|"pro", repo: string, include: string[], exclude?: string[],
 *   map?: {from: string, to: string}[], package: {name: string, description: string, repository: string},
 *   pinFiles: string[], contractTags: boolean,
 *   forbidden?: {paths: string[], text: string[], textIgnore: string[]}}} Manifest
 */
/** Reads and validates a manifest; throws Error("<file>: <key> is missing") or Error("<file>: edition must be free or pro"). */
export function loadManifest(file) {}
/** Tracked and untracked-but-not-ignored files under sourceRoot, repo-relative, sorted, existing on disk. */
export function listSourceFiles(sourceRoot) {}
/**
 * Writes one edition's tree into outDir (which must be empty or missing).
 * - Picks every listed file matching an include glob and no exclude glob, minus any path a `map` entry writes to;
 *   then adds every `map` entry (`from` must exist, else Error("<from>: no such file")).
 * - .md/.mdc/.tmpl files: resolveEdition(text, edition), then {{EDITION_REPO}} → manifest.repo, and
 *   {{INSTALLER_COMMIT}} → installerCommit when it is not null.
 * - every plugins/<name>/.claude-plugin/plugin.json: sets `version` and `"license": "SEE LICENSE IN LICENSE"`.
 * - writes package.json: the dev package.json with name, description, repository from manifest.package,
 *   `version`, and `"license": "SEE LICENSE IN LICENSE"`.
 * - every other file is copied byte for byte.
 * @returns {{ files: string[] }} sorted repo-relative paths written, package.json included
 */
export function assemble({ manifest, sourceRoot, outDir, version, installerCommit = null }) {}
export const TEXT_FILE = /\.(md|mdc|tmpl)$/;

// installer/tests/helpers/editions.mjs
export const ROOT;                     // repo root
export const VERSION;                  // the dev package.json version
/** Assembles the edition once per test process into a temp dir and returns that dir. */
export function editionTree(edition) {}
```

- [ ] **Step 1: Write the manifests**

`publish/free.json`:

```json
{
  "edition": "free",
  "repo": "pencils-down",
  "include": [
    "installer/scripts/**",
    "installer/assets/**",
    "plugins/pencils-down/**",
    ".claude-plugin/marketplace.json",
    "site/**"
  ],
  "exclude": [
    "installer/assets/lifecycle/skills/feature-analyze/**",
    "installer/assets/lifecycle/scripts/feature-catalog.mjs",
    "installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs",
    "**/*.dotnet"
  ],
  "map": [
    { "from": "publish/free/README.md", "to": "README.md" },
    { "from": "publish/free/LICENSE", "to": "LICENSE" },
    { "from": "publish/free/pages.yml", "to": ".github/workflows/pages.yml" }
  ],
  "package": {
    "name": "pencils-down",
    "description": "The installer behind the Pencils Down plugin's /init-repo skill, run with npx at a pinned commit.",
    "repository": "github:jamiemitchellconsultants/pencils-down"
  },
  "pinFiles": ["plugins/pencils-down/skills/init-repo/SKILL.md"],
  "contractTags": true,
  "forbidden": { "paths": [], "text": [], "textIgnore": ["installer/assets/catalog-contract/**"] }
}
```

`publish/pro.json`:

```json
{
  "edition": "pro",
  "repo": "pencils-down-pro",
  "include": [
    "installer/scripts/**",
    "installer/assets/**",
    "plugins/pencils-down-pro/**"
  ],
  "map": [
    { "from": "plugins/pencils-down/skills/init-repo/SKILL.md", "to": "plugins/pencils-down-pro/skills/init-repo/SKILL.md" },
    { "from": "plugins/pencils-down/.claude-plugin/icon.png", "to": "plugins/pencils-down-pro/.claude-plugin/icon.png" },
    { "from": "publish/pro/marketplace.json", "to": ".claude-plugin/marketplace.json" },
    { "from": "publish/pro/README.md", "to": "README.md" },
    { "from": "publish/pro/LICENSE", "to": "LICENSE" }
  ],
  "package": {
    "name": "pencils-down-pro",
    "description": "The installer behind the Pencils Down Pro plugin's /init-repo skill, run with npx at a pinned commit.",
    "repository": "github:jamiemitchellconsultants/pencils-down-pro"
  },
  "pinFiles": ["plugins/pencils-down-pro/skills/init-repo/SKILL.md"],
  "contractTags": false
}
```

`publish/pro/marketplace.json`:

```json
{
  "name": "pencils-down-pro",
  "description": "Pencils Down Pro: the gated persona lifecycle plus feature-analyze, catalog consult, the architecture baseline and the .NET stack.",
  "owner": { "name": "James Mitchell" },
  "plugins": [
    {
      "name": "pencils-down-pro",
      "source": "./plugins/pencils-down-pro",
      "description": "Pencils Down Pro, set up by /init-repo."
    }
  ]
}
```

`plugins/pencils-down-pro/.claude-plugin/plugin.json` is a copy of the free `plugin.json` with these fields changed:

- `"name": "pencils-down-pro"`
- `"description"` starting "Pencils Down Pro:"
- `"repository": "https://github.com/jamiemitchellconsultants/pencils-down-pro"`
- `"license": "SEE LICENSE IN LICENSE"`

- [ ] **Step 2: Write the failing test**

Create `installer/tests/helpers/editions.mjs`:

```js
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assemble, loadManifest } from "../../../scripts/publish/assemble.mjs";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const VERSION = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;

const trees = new Map();

export function editionTree(edition) {
  if (!trees.has(edition)) {
    const outDir = mkdtempSync(join(tmpdir(), `edition-${edition}-`));
    assemble({ manifest: loadManifest(join(ROOT, "publish", `${edition}.json`)), sourceRoot: ROOT, outDir, version: VERSION });
    trees.set(edition, outDir);
  }
  return trees.get(edition);
}
```

Create `scripts/publish/tests/assemble.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { matchGlob } from "../glob.mjs";
import { assemble, loadManifest } from "../assemble.mjs";
import { ROOT, VERSION, editionTree } from "../../../installer/tests/helpers/editions.mjs";

const has = (edition, path) => existsSync(join(editionTree(edition), path));
const text = (edition, path) => readFileSync(join(editionTree(edition), path), "utf8");
const PRO_ONLY = [
  "installer/assets/lifecycle/skills/feature-analyze/SKILL.md",
  "installer/assets/lifecycle/scripts/feature-catalog.mjs",
  "installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs",
  "installer/assets/files/docs/architecture-baseline.md.dotnet",
  "installer/assets/files/.github/workflows/dotnet-build.yml.dotnet",
];

const cleanEnv = () => {
  const env = { ...process.env };
  for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) delete env[key];
  return env;
};

test("glob matches star and double star", () => {
  assert.equal(matchGlob("installer/scripts/**", "installer/scripts/a/b.mjs"), true);
  assert.equal(matchGlob("installer/scripts/**", "installer/scriptsx/b.mjs"), false);
  assert.equal(matchGlob("**/*.dotnet", "a/b/c.yml.dotnet"), true);
  assert.equal(matchGlob("**/*.dotnet", "c.dotnet"), true);
  assert.equal(matchGlob("site/*", "site/a/b.html"), false);
  assert.equal(matchGlob(".claude-plugin/marketplace.json", ".claude-plugin/marketplace.json"), true);
});

test("loadManifest names a missing key", () => {
  const dir = mkdtempSync(join(tmpdir(), "manifest-"));
  writeFileSync(join(dir, "m.json"), JSON.stringify({ edition: "free", repo: "x", include: [] }));
  assert.throws(() => loadManifest(join(dir, "m.json")), /package is missing/);
});

test("assemble copies only included paths", () => {
  for (const path of ["docs/ontology.md", "narrative/preamble.md", "Narrative.md", "AGENTS.md", "installer/tests/feature-lib.test.mjs", "scripts/build-ontology.mjs", ".github/workflows/tests.yml", "publish/free.json"]) {
    assert.equal(has("free", path), false, `free ${path}`);
    assert.equal(has("pro", path), false, `pro ${path}`);
  }
  assert.equal(has("free", "installer/scripts/init-files.mjs"), true);
  assert.equal(has("free", "site/index.html"), true);
  assert.equal(has("pro", "site/index.html"), false);
});

test("assemble drops excluded paths from free and keeps them in pro", () => {
  for (const path of PRO_ONLY) {
    assert.equal(has("free", path), false, `free ${path}`);
    assert.equal(has("pro", path), true, `pro ${path}`);
  }
});

test("assemble resolves edition blocks", () => {
  const architect = "installer/assets/lifecycle/skills/feature-architect/SKILL.md";
  assert.doesNotMatch(text("free", architect), /## Catalog consult/);
  assert.match(text("pro", architect), /^## Catalog consult$/m);
  assert.doesNotMatch(text("pro", architect), /<!-- \/?pro -->/);
});

test("assemble maps edition files", () => {
  assert.equal(text("free", "README.md"), readFileSync(join(ROOT, "publish/free/README.md"), "utf8"));
  assert.equal(text("free", "LICENSE"), readFileSync(join(ROOT, "publish/free/LICENSE"), "utf8"));
  assert.equal(has("free", ".github/workflows/pages.yml"), true);
  assert.deepEqual(JSON.parse(text("pro", ".claude-plugin/marketplace.json")).plugins.map((p) => p.source), ["./plugins/pencils-down-pro"]);
  assert.equal(has("pro", "plugins/pencils-down-pro/skills/init-repo/SKILL.md"), true);
  assert.equal(has("pro", "plugins/pencils-down/skills/init-repo/SKILL.md"), false);
});

test("assemble writes the edition package.json", () => {
  const dev = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  for (const [edition, name] of [["free", "pencils-down"], ["pro", "pencils-down-pro"]]) {
    const pkg = JSON.parse(text(edition, "package.json"));
    assert.equal(pkg.name, name);
    assert.equal(pkg.repository, `github:jamiemitchellconsultants/${name}`);
    assert.equal(pkg.license, "SEE LICENSE IN LICENSE");
    assert.equal(pkg.version, VERSION);
    assert.deepEqual(pkg.bin, dev.bin);
    assert.deepEqual(pkg.files, dev.files);
  }
});

test("assemble writes the version into plugin.json", () => {
  for (const [edition, plugin] of [["free", "pencils-down"], ["pro", "pencils-down-pro"]]) {
    const manifest = JSON.parse(text(edition, `plugins/${plugin}/.claude-plugin/plugin.json`));
    assert.equal(manifest.version, VERSION);
    assert.equal(manifest.license, "SEE LICENSE IN LICENSE");
  }
});

test("assemble resolves the repo placeholder and leaves the commit placeholder", () => {
  const free = text("free", "plugins/pencils-down/skills/init-repo/SKILL.md");
  assert.match(free, /jamiemitchellconsultants\/pencils-down#\{\{INSTALLER_COMMIT\}\}/);
  assert.doesNotMatch(free, /\{\{EDITION_REPO\}\}/);
  assert.match(text("pro", "plugins/pencils-down-pro/skills/init-repo/SKILL.md"), /jamiemitchellconsultants\/pencils-down-pro#\{\{INSTALLER_COMMIT\}\}/);
});

test("assemble resolves the commit placeholder when given", () => {
  const outDir = mkdtempSync(join(tmpdir(), "edition-pin-"));
  const sha = "a".repeat(40);
  assemble({ manifest: loadManifest(join(ROOT, "publish/free.json")), sourceRoot: ROOT, outDir, version: VERSION, installerCommit: sha });
  const skill = readFileSync(join(outDir, "plugins/pencils-down/skills/init-repo/SKILL.md"), "utf8");
  assert.match(skill, new RegExp(`pencils-down#${sha}`));
  assert.doesNotMatch(skill, /\{\{INSTALLER_COMMIT\}\}/);
});

test("assemble copies binary files byte for byte", () => {
  const icon = readFileSync(join(ROOT, "plugins/pencils-down/.claude-plugin/icon.png"));
  assert.ok(readFileSync(join(editionTree("free"), "plugins/pencils-down/.claude-plugin/icon.png")).equals(icon));
  assert.ok(readFileSync(join(editionTree("pro"), "plugins/pencils-down-pro/.claude-plugin/icon.png")).equals(icon));
});

test("assemble fails on an unbalanced edition block", () => {
  const src = mkdtempSync(join(tmpdir(), "edition-src-"));
  execFileSync("git", ["init", "-q"], { cwd: src, env: cleanEnv() });
  const write = (path, content) => {
    mkdirSync(dirname(join(src, path)), { recursive: true });
    writeFileSync(join(src, path), content);
  };
  write("package.json", JSON.stringify({ name: "x", version: "0.0.0", bin: {}, files: [] }));
  write("docs/a.md", "one\n<!-- pro -->\ntwo\n");
  const manifest = { edition: "free", repo: "x", include: ["docs/**"], package: { name: "x", description: "x", repository: "x" }, pinFiles: [], contractTags: false };
  assert.throws(() => assemble({ manifest, sourceRoot: src, outDir: join(src, "out"), version: "0.0.0" }), /docs\/a\.md: line 2: /);
});
```

- [ ] **Step 3: Run it to make sure it fails**

Run: `node --test scripts/publish/tests/assemble.test.mjs`

Expected: FAIL with `Cannot find module '.../scripts/publish/glob.mjs'`.

- [ ] **Step 4: Implement `scripts/publish/glob.mjs`**

```js
export function globToRegExp(pattern) {
  let source = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "*" && pattern[i + 1] === "*") {
      const slash = pattern[i + 2] === "/";
      source += slash ? "(?:.*/)?" : ".*";
      i += slash ? 2 : 1;
    } else if (c === "*") source += "[^/]*";
    else source += c.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`);
}

export const matchGlob = (pattern, path) => globToRegExp(pattern).test(path);
```

- [ ] **Step 5: Implement `scripts/publish/assemble.mjs`**

- `listSourceFiles` runs `git ls-files -z --cached --others --exclude-standard` in `sourceRoot`, with the environment from `cleanEnv()` (as in the test). It splits on `\0`, drops empty entries, de-duplicates, and keeps paths that exist as files.
- `loadManifest` checks `edition`, `repo`, `include`, `package`, `pinFiles` and `contractTags` (`contractTags` must be a boolean). Error messages are `<file>: <key> is missing`. It defaults `exclude`, `map` and `forbidden` to `[]`, `[]` and `{ paths: [], text: [], textIgnore: [] }`.
- `assemble` throws `Error("<outDir> is not empty")` when `outDir` exists and holds anything. It wraps an `EditionBlockError` as `Error("<path>: <message>")`, so the path leads. It writes `package.json` with `JSON.stringify(pkg, null, 2) + "\n"`, and `plugin.json` files the same way. The manifest's own `package.json` is never copied from the source: it is always generated.

- [ ] **Step 6: Run the tests to make sure they pass**

Run: `node --test scripts/publish/tests/assemble.test.mjs scripts/publish/tests/edition-text.test.mjs`

Expected: PASS.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(editions): assemble each edition from its manifest"
git push
```

### Task 4: the catalog seam

**Files:**
- Create: `installer/assets/lifecycle/scripts/feature-catalog-contract.mjs`
- Modify:
  - `installer/assets/lifecycle/scripts/feature-catalog.mjs`
  - `installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs`
  - `installer/assets/lifecycle/scripts/feature.mjs`
  - `installer/scripts/catalog-check.mjs`
- Test: `installer/tests/catalog-edition.test.mjs`

**Interfaces:**

```js
// installer/assets/lifecycle/scripts/feature-catalog-contract.mjs — in both editions.
// Moved verbatim from feature-catalog.mjs (lines 6–25 and 339–525 today):
export const STRENGTHS, STATUSES, CONCERNS, SUPPORTED_MAJOR, CONTRACT_VERSION, MAX_ENTRIES, MAX_BYTES;
export const SNAPSHOT_SCHEMA, SCHEMA_KEYWORDS;
export function validateSchema(value, schema, path = "") {}
export function contractMajor(snapshot) {}
export function checkSnapshot(snapshot) {}           // -> { errors: Finding[], warnings: Finding[] }
export function formatCheck({ errors, warnings }) {} // -> string[]
// Moved verbatim from feature.mjs (lines 742–757 today):
/** Runs the contract check on a snapshot file and prints its findings. 0 passes, 2 has errors, 1 unreadable. */
export function runCatalogCheck(file, out) {}

// installer/assets/lifecycle/scripts/feature-catalog.mjs — Pro only.
// Re-exports every name above except runCatalogCheck, so existing imports keep working.
/**
 * Runs `feature.mjs catalog <action>`: consult, get or check, with today's behaviour and output.
 * Throws Error (not UsageError) for bad usage, with today's messages:
 *   "catalog needs one of consult, get or check", "--<key> is required",
 *   "no saved snapshot at <path>; run catalog consult first".
 * @param {{action?: string, id?: string, snapshot?: string, file?: string}} opts
 * @param {{out: (line: string) => void, cwd: string, io?: CatalogIo}} ctx  io defaults to makeCatalogIo()
 * @returns {Promise<number>|number}
 */
export function runCatalogCommand(opts, { out, cwd, io }) {}

// installer/assets/lifecycle/scripts/feature.mjs
// catalog(opts, ctx): imports ./feature-catalog.mjs on demand; on ERR_MODULE_NOT_FOUND for that
// file throws UsageError("catalog consult is part of Pencils Down Pro"); otherwise delegates.
// main(argv, { gh, out, cwd, io }) — io has no default any more.
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/catalog-edition.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import * as contract from "../assets/lifecycle/scripts/feature-catalog-contract.mjs";
import { ROOT, editionTree } from "./helpers/editions.mjs";
import { repoWith, snapshot } from "./helpers/catalog-fixtures.mjs";

const SCRIPTS = "installer/assets/lifecycle/scripts";
const REFUSAL = "catalog consult is part of Pencils Down Pro";
const run = (script, args, cwd) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8" });

test("the contract module exports no consult function", () => {
  for (const name of ["parseConfig", "consultText", "consultSnapshot", "getEntry", "notConsulted", "runCatalogCommand"]) {
    assert.equal(name in contract, false, name);
  }
  assert.equal(typeof contract.runCatalogCheck, "function");
});

test("free feature catalog refuses politely", () => {
  const cwd = repoWith({ config: { source: { path: "catalog/snapshot.json" } }, files: { "catalog/snapshot.json": snapshot() } });
  const result = run(join(editionTree("free"), SCRIPTS, "feature.mjs"), ["catalog", "consult"], cwd);
  const output = `${result.stdout}${result.stderr}`;
  assert.notEqual(result.status, 0);
  assert.match(output, new RegExp(`feature catalog: ${REFUSAL}`));
  assert.doesNotMatch(output, /^\s+at /m);
});

test("pro feature catalog consults as before", () => {
  const cwd = repoWith({ config: { source: { path: "catalog/snapshot.json" } }, files: { "catalog/snapshot.json": snapshot() } });
  const result = run(join(editionTree("pro"), SCRIPTS, "feature.mjs"), ["catalog", "consult"], cwd);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).status, "consulted");
});

test("catalog check works in the free edition", () => {
  const example = join(ROOT, "installer/assets/catalog-contract/1.0.0/example-snapshot.json");
  const result = run(join(editionTree("free"), "installer/scripts/catalog-check.mjs"), [example], ROOT);
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
});

test("the contract folder is byte-identical in both editions", () => {
  const folder = "installer/assets/catalog-contract/1.0.0";
  for (const name of readdirSync(join(ROOT, folder))) {
    const source = readFileSync(join(ROOT, folder, name));
    assert.ok(readFileSync(join(editionTree("free"), folder, name)).equals(source), `free ${name}`);
    assert.ok(readFileSync(join(editionTree("pro"), folder, name)).equals(source), `pro ${name}`);
  }
});

test("free feature.mjs names catalog consult only in its refusal", () => {
  const text = readFileSync(join(editionTree("free"), SCRIPTS, "feature.mjs"), "utf8");
  assert.equal(text.split(/catalog consult/i).length - 1, 1);
});
```

Check `catalog-check.mjs`'s argument form against `installer/tests/catalog-check.test.mjs` before relying on `[example]`. If it takes `--file <path>`, pass that.

- [ ] **Step 2: Run it to make sure it fails**

Run: `node --test installer/tests/catalog-edition.test.mjs`

Expected: FAIL. `feature-catalog-contract.mjs` cannot be found.

- [ ] **Step 3: Create `feature-catalog-contract.mjs`**

1. Move these from `feature-catalog.mjs` into the new file, keeping their doc comments:
   - the constants on lines 6–25;
   - everything from `SNAPSHOT_SCHEMA` (line 339) through `formatCheck` (ending before `getEntry`, line 526);
   - any private helper that only the moved code uses, such as `toFinding`.
2. Copy, rather than move, the private helpers `isObject` and `nonEmpty`, which both files use.
3. Add `import { readFileSync } from "node:fs";`.
4. Move `runCatalogCheck` from `feature.mjs` unchanged.
5. Head the file with a comment: "The catalog contract check, with no consult logic. Both editions ship it: `pencils-down-catalog-check` runs it for catalog providers, and the Pro consult validates snapshots with it."

- [ ] **Step 4: Rework `feature-catalog.mjs`**

1. Add at the top:

   ```js
   import { existsSync, readFileSync } from "node:fs";
   import { join, resolve } from "node:path";
   import { CONCERNS, MAX_BYTES, MAX_ENTRIES, STATUSES, STRENGTHS, SUPPORTED_MAJOR, checkSnapshot, contractMajor } from "./feature-catalog-contract.mjs";
   import { makeCatalogIo, readSnapshot, saveSnapshot } from "./feature-catalog-fetch.mjs";

   export {
     STRENGTHS, STATUSES, CONCERNS, SUPPORTED_MAJOR, CONTRACT_VERSION, MAX_ENTRIES, MAX_BYTES,
     SNAPSHOT_SCHEMA, SCHEMA_KEYWORDS, validateSchema, contractMajor, checkSnapshot, formatCheck,
   } from "./feature-catalog-contract.mjs";
   ```

   Import only the names the remaining code uses. Find them with `node --check` and the test run.
2. Move `catalogConsult`, `catalogGet` and the `catalog` dispatcher from `feature.mjs` (lines 714–766 today) here. Rename the dispatcher to `runCatalogCommand` and export it.
3. Bring their helpers: `printJson`, `isoDate`, and a local `need(opts, ...keys)` that throws `new Error(\`--${key} is required\`)`. The `check` action calls `runCatalogCheck`, imported from the contract module.
4. `runCatalogCommand` uses `io ?? makeCatalogIo()`.
5. Update the file's head comment: it now holds the consult's rules and its command, Pro only.

- [ ] **Step 5: Rework `feature-catalog-fetch.mjs` and `catalog-check.mjs`**

- In `feature-catalog-fetch.mjs`, change `import { MAX_BYTES } from "./feature-catalog.mjs";` to import from `./feature-catalog-contract.mjs`. This breaks what would otherwise be an import cycle.
- In `catalog-check.mjs`, change `import { runCatalogCheck } from "../assets/lifecycle/scripts/feature.mjs";` to `from "../assets/lifecycle/scripts/feature-catalog-contract.mjs"`.

- [ ] **Step 6: Rework `feature.mjs`**

1. Delete lines 11–12, the two static catalog imports.
2. Delete `printJson`, `isoDate`, `catalogConsult`, `catalogGet` and `runCatalogCheck`, but only if no other function in the file uses them: `grep -n "printJson\|isoDate" installer/assets/lifecycle/scripts/feature.mjs`.
3. Replace the `catalog` function with:

   ```js
   async function catalog(opts, ctx) {
     let module;
     try {
       module = await import("./feature-catalog.mjs");
     } catch (error) {
       if (error.code === "ERR_MODULE_NOT_FOUND" && String(error.message).includes("feature-catalog")) {
         throw new UsageError("catalog consult is part of Pencils Down Pro");
       }
       throw error;
     }
     return module.runCatalogCommand(opts, ctx);
   }
   ```

4. Change `main`'s signature to `export function main(argv, { gh, out = console.log, cwd = process.cwd(), io } = {})`.

`main` already turns a rejected promise into `feature catalog: <message>` with exit 1, so the refusal needs no other handling. `runCatalogCommand` was synchronous for `get` and `check`, but through `catalog` every action is now asynchronous. The test `existing subcommands still return synchronously` is about the other commands and is unaffected. Any test that awaited a synchronous `get` still works.

- [ ] **Step 7: Run the tests to make sure they pass**

Run: `node --test installer/tests/catalog-edition.test.mjs installer/tests/catalog-*.test.mjs`

Expected: PASS. Every existing catalog test passes without being edited, apart from changing an import path if one imported `runCatalogCheck` from `feature.mjs`.

- [ ] **Step 8: Run the whole suite**

Run: `node --test installer/tests/*.test.mjs scripts/publish/tests/*.test.mjs`

Expected: PASS.

- [ ] **Step 9: Commit and push**

```
git add -A
git commit -m "refactor(catalog): split the contract check from the pro consult"
git push
```

### Task 5: the stack seam and the installer in each edition

**Files:**
- Create: `installer/scripts/stacks.mjs`
- Modify: `installer/scripts/init-files.mjs`
- Create: `installer/tests/fixtures/pro-golden.json`
- Test: `installer/tests/editions-install.test.mjs`

**Interfaces:**

```js
// installer/scripts/stacks.mjs — its own module so init-files.mjs (a script with top-level effects)
// need not be importable. This replaces the plan's "export from init-files.mjs".
/** Every stack Pencils Down knows. A stack is available when some asset under assets/files ends ".<stack>". */
export const STACKS = ["dotnet"];
/** Sorted available stacks plus "none", e.g. ["dotnet", "none"] in Pro, ["none"] in free. */
export function availableStacks(filesDir) {}
/** "dotnet" when available, otherwise "none". */
export function defaultStack(filesDir) {}
```

- [ ] **Step 1: Capture the golden list from today's installer, before any change**

Run this from the repo root, before editing `init-files.mjs`:

```
node --input-type=module -e '
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const stub = (name, file) => { const d = mkdtempSync(join(tmpdir(), name)); mkdirSync(join(d, "bin")); writeFileSync(join(d, "bin", file), ""); return d; };
const paths = (stack) => {
  const target = mkdtempSync(join(tmpdir(), "golden-")); mkdirSync(join(target, ".git"));
  const r = spawnSync(process.execPath, ["installer/scripts/init-files.mjs", "--target", target, "--name", "Demo", "--description", "A demo", "--owner", "someone", "--stack", stack, "--narrative", stub("n-", "narrative.mjs"), "--ontology-kit", stub("o-", "install-ontology.mjs"), "--dry-run"], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stdout + r.stderr);
  return [...r.stdout.matchAll(/^\s+(?:created|updated)\s+(\S+)/gm)].map((m) => m[1]).sort();
};
const commit = (await import("node:child_process")).execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
writeFileSync("installer/tests/fixtures/pro-golden.json", JSON.stringify({ capturedFrom: commit, dotnet: paths("dotnet"), none: paths("none") }, null, 2) + "\n");
'
```

Open the file. `dotnet` lists `docs/architecture-baseline.md`, `.github/workflows/dotnet-build.yml` and the `feature-analyze` skill in all three skill folders. `none` lists neither .NET file.

- [ ] **Step 2: Write the failing test**

Create `installer/tests/editions-install.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT, editionTree } from "./helpers/editions.mjs";
import { availableStacks } from "../scripts/stacks.mjs";

const GOLDEN = JSON.parse(readFileSync(join(ROOT, "installer/tests/fixtures/pro-golden.json"), "utf8"));
const SKILL_DIRS = [".claude/skills", ".agents/skills", ".kiro/skills"];
const REFUSAL = "init-repo: the dotnet stack is part of Pencils Down Pro";

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "edition-target-"));
  mkdirSync(join(dir, ".git"));
  return dir;
}

function stub(name, file) {
  const dir = mkdtempSync(join(tmpdir(), `${name}-`));
  mkdirSync(join(dir, "bin"));
  writeFileSync(join(dir, "bin", file), "");
  return dir;
}

function init(edition, ...args) {
  const script = join(editionTree(edition), "installer/scripts/init-files.mjs");
  const result = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  return { code: result.status, output: `${result.stdout}${result.stderr}` };
}

function fullDryRun(edition, dir, ...stack) {
  return init(edition, "--target", dir, "--name", "Demo", "--description", "A demo", "--owner", "someone", ...stack,
    "--narrative", stub("narrative", "narrative.mjs"), "--ontology-kit", stub("ontology-kit", "install-ontology.mjs"), "--dry-run");
}

const written = (output) => [...output.matchAll(/^\s+(?:created|updated)\s+(\S+)/gm)].map((m) => m[1]).sort();

test("free installer defaults to stack none", () => {
  const { code, output } = fullDryRun("free", repo());
  assert.equal(code, 0, output);
  assert.match(output, /\(stack: none\)/);
});

test("free installer refuses stack dotnet", () => {
  const dir = repo();
  const { code, output } = fullDryRun("free", dir, "--stack", "dotnet");
  assert.equal(code, 1);
  assert.match(output, new RegExp(REFUSAL.replace(/\./g, "\\.")));
  assert.doesNotMatch(output, /^\s+at /m);
  assert.equal(existsSync(join(dir, "AGENTS.md")), false);
});

test("free installer writes seven skills in each skill folder", () => {
  const dir = repo();
  const { code, output } = init("free", "--target", dir, "--skills-only");
  assert.equal(code, 0, output);
  for (const folder of SKILL_DIRS) {
    for (const skill of ["feature", "feature-po", "feature-analyst", "feature-architect", "feature-dev", "feature-user", "feature-park"]) {
      assert.ok(existsSync(join(dir, folder, skill, "SKILL.md")), `${folder}/${skill}`);
    }
    assert.equal(existsSync(join(dir, folder, "feature-analyze")), false, folder);
  }
});

test("free installer writes no catalog consult scripts", () => {
  const dir = repo();
  init("free", "--target", dir, "--skills-only");
  assert.equal(existsSync(join(dir, "scripts/feature-catalog.mjs")), false);
  assert.equal(existsSync(join(dir, "scripts/feature-catalog-fetch.mjs")), false);
  assert.equal(existsSync(join(dir, "scripts/feature-catalog-contract.mjs")), true);
});

test("pro installer writes what today's installer writes", () => {
  for (const stack of ["dotnet", "none"]) {
    const { code, output } = fullDryRun("pro", repo(), "--stack", stack);
    assert.equal(code, 0, output);
    assert.deepEqual(written(output), GOLDEN[stack], stack);
  }
});

test("pro installer defaults to stack dotnet", () => {
  const { code, output } = fullDryRun("pro", repo());
  assert.equal(code, 0, output);
  assert.match(output, /\(stack: dotnet\)/);
});

test("free kit refresh leaves a pro skill in place", () => {
  const dir = repo();
  const path = join(dir, ".claude/skills/feature-analyze/SKILL.md");
  mkdirSync(join(dir, ".claude/skills/feature-analyze"), { recursive: true });
  writeFileSync(path, "from an earlier install\n");
  const { code, output } = init("free", "--target", dir, "--skills-only");
  assert.equal(code, 0, output);
  assert.equal(readFileSync(path, "utf8"), "from an earlier install\n");
  assert.doesNotMatch(output, /feature-analyze/);
});

test("available stacks come from the assets", () => {
  assert.deepEqual(availableStacks(join(ROOT, "installer/assets/files")), ["dotnet", "none"]);
  assert.deepEqual(availableStacks(join(editionTree("free"), "installer/assets/files")), ["none"]);
});
```

The golden list is captured after Task 4, so it already includes `scripts/feature-catalog-contract.mjs`. Task 4 added that file deliberately, and it is the only difference from the installer before this increment.

- [ ] **Step 3: Run it to make sure it fails**

Run: `node --test installer/tests/editions-install.test.mjs`

Expected: FAIL. `stacks.mjs` cannot be found.

- [ ] **Step 4: Implement `installer/scripts/stacks.mjs`**

Walk `filesDir` recursively. A stack is available when any file name ends with `.${stack}`. Return `["none", ...available].sort()`. `defaultStack` returns `availableStacks(dir).includes("dotnet") ? "dotnet" : "none"`.

- [ ] **Step 5: Use it in `init-files.mjs`**

1. Import: `import { STACKS, availableStacks, defaultStack } from "./stacks.mjs";`.
2. Change `const args = { stack: "dotnet" };` to `const args = {};`.
3. Replace the stack check with:

   ```js
   const stacks = availableStacks(join(ASSETS, "files"));
   args.stack ??= defaultStack(join(ASSETS, "files"));
   if (STACKS.includes(args.stack) && !stacks.includes(args.stack)) fail(`the ${args.stack} stack is part of Pencils Down Pro`);
   if (!stacks.includes(args.stack)) fail(`--stack must be one of: ${stacks.join(", ")}`);
   ```

   `fail` prefixes `init-repo: ` and exits 1. The usage comment at the top of the file says `[--stack <stack>]`.
4. The asset loop's `.dotnet` handling stays as it is. In the free edition there are no `.dotnet` files to skip.

- [ ] **Step 6: Run the tests to make sure they pass**

Run: `node --test installer/tests/editions-install.test.mjs installer/tests/init-files.test.mjs`

Expected: PASS. In `init-files.test.mjs`, the existing message test for an unknown stack may expect `--stack must be "dotnet" or "none"`. If so, change it to the new message `--stack must be one of: dotnet, none`.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(init-repo): offer only the stacks an edition ships"
git push
```

### Task 6: boundary, licences and edition docs

**Files:**
- Modify:
  - `publish/free.json` (`forbidden`)
  - `LICENSE`
  - `package.json`
  - `plugins/pencils-down/.claude-plugin/plugin.json`
  - `installer/tests/plugin-folder.test.mjs`
- Fill in:
  - `publish/free/LICENSE`, `publish/free/README.md`, `publish/free/pages.yml`
  - `publish/pro/README.md`, `publish/pro/LICENSE`
  - `plugins/pencils-down-pro/README.md`
- Test: `scripts/publish/tests/boundary.test.mjs`

**Interfaces:**

```js
// scripts/publish/boundary.mjs (create)
/**
 * Lists boundary breaches in an assembled tree: files matching manifest.forbidden.paths, and text files
 * (any file that decodes as UTF-8 without U+FFFD) outside forbidden.textIgnore that contain a
 * forbidden.text string. The exact refusal "catalog consult is part of Pencils Down Pro" is removed from
 * a file's text before the search. Returns "<path>: path" and "<path>: <string>" lines, sorted.
 */
export function boundaryBreaches(manifest, treeDir) {}
```

- [ ] **Step 1: Fill in the free manifest's `forbidden`**

```json
"forbidden": {
  "paths": [
    "**/feature-analyze/**",
    "**/feature-catalog.mjs",
    "**/feature-catalog-fetch.mjs",
    "**/*.dotnet",
    "plugins/pencils-down-pro/**"
  ],
  "text": ["feature-analyze", "Catalog consult", "catalog consult", "dotnet-build", "Blazor", "<!-- pro -->", "<!-- /pro -->", "<!-- free -->", "<!-- /free -->", "if:dotnet", "{{EDITION_REPO}}"],
  "textIgnore": ["installer/assets/catalog-contract/**"]
}
```

- [ ] **Step 2: Write the failing test**

Create `scripts/publish/tests/boundary.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadManifest } from "../assemble.mjs";
import { boundaryBreaches } from "../boundary.mjs";
import { ROOT, editionTree } from "../../../installer/tests/helpers/editions.mjs";

const FREE = loadManifest(join(ROOT, "publish/free.json"));

test("the free edition has no pro paths", () => {
  assert.deepEqual(boundaryBreaches(FREE, editionTree("free")).filter((l) => l.endsWith(": path")), []);
});

test("the free edition has no pro text", () => {
  assert.deepEqual(boundaryBreaches(FREE, editionTree("free")).filter((l) => !l.endsWith(": path")), []);
});

test("the boundary check catches a planted breach", () => {
  const dir = mkdtempSync(join(tmpdir(), "boundary-"));
  mkdirSync(join(dir, "x/feature-analyze"), { recursive: true });
  writeFileSync(join(dir, "x/feature-analyze/SKILL.md"), "run feature-analyze");
  writeFileSync(join(dir, "a.md"), "uses dotnet-build here");
  writeFileSync(join(dir, "b.mjs"), 'throw new Error("catalog consult is part of Pencils Down Pro")');
  assert.deepEqual(boundaryBreaches(FREE, dir), ["a.md: dotnet-build", "x/feature-analyze/SKILL.md: feature-analyze", "x/feature-analyze/SKILL.md: path"]);
});

test("no edition leaves a placeholder but the commit pin", () => {
  for (const edition of ["free", "pro"]) {
    const tree = editionTree(edition);
    const manifest = loadManifest(join(ROOT, `publish/${edition}.json`));
    for (const pin of manifest.pinFiles) {
      const text = readFileSync(join(tree, pin), "utf8");
      assert.doesNotMatch(text, /\{\{EDITION_REPO\}\}/, pin);
      assert.match(text, /\{\{INSTALLER_COMMIT\}\}/, pin);
    }
  }
});

test("the free licence is PolyForm Shield 1.0.0 with the notice", () => {
  const text = readFileSync(join(editionTree("free"), "LICENSE"), "utf8");
  assert.match(text.split("\n")[0], /^# PolyForm Shield License 1\.0\.0$/);
  assert.match(text, /^Required Notice: Copyright \(c\) 2026 James Mitchell$/m);
});

test("the pro licence is the commercial placeholder", () => {
  assert.match(readFileSync(join(editionTree("pro"), "LICENSE"), "utf8"), /^Pencils Down Pro is commercial software\./);
});

test("the dev repo is not MIT any more", () => {
  assert.doesNotMatch(readFileSync(join(ROOT, "LICENSE"), "utf8"), /MIT License/);
  assert.equal(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).license, "UNLICENSED");
});
```

The superpowers plan names a test `edition manifests reject a file outside include`. It is covered by `assemble copies only included paths` in Task 3, so it is not repeated here.

- [ ] **Step 3: Run it to make sure it fails**

Run: `node --test scripts/publish/tests/boundary.test.mjs`

Expected: FAIL. `boundary.mjs` cannot be found.

- [ ] **Step 4: Implement `scripts/publish/boundary.mjs`**

Walk the tree recursively. Use `matchGlob` from `glob.mjs` for paths and for `textIgnore`. Decode each file with `buffer.toString("utf8")`, and skip the file if the result contains `�`. Remove the exact refusal string before searching. Sort the result with the default string sort.

- [ ] **Step 5: Licences**

1. **`publish/free/LICENSE`.** Download the PolyForm Shield 1.0.0 Markdown from `https://polyformproject.org/licenses/shield/1.0.0/` (its Markdown source is `https://github.com/polyformproject/polyform-licenses/blob/1.0.0/PolyForm-Shield-1.0.0.md`). Keep the text unaltered. Its first line must be `# PolyForm Shield License 1.0.0`. Append a blank line and `Required Notice: Copyright (c) 2026 James Mitchell`.
2. **`publish/pro/LICENSE`:**

   ```
   Pencils Down Pro is commercial software. Use requires a licence agreement with James Mitchell.
   All rights reserved.
   ```

3. **`LICENSE` (dev repo):**

   ```
   Copyright (c) 2026 James Mitchell. All rights reserved.

   This repository is private. Its published editions carry their own licences: the free edition
   (jamiemitchellconsultants/pencils-down) under PolyForm Shield 1.0.0, and Pencils Down Pro
   (jamiemitchellconsultants/pencils-down-pro) under a commercial licence. Copies of this repository
   made before 2026-12-09 under the MIT licence remain under that licence.
   ```

4. **`package.json`:** set `"license": "UNLICENSED"`.
5. **`plugins/pencils-down/.claude-plugin/plugin.json`:** set `"license": "SEE LICENSE IN LICENSE"`.
6. **`site/index.html`.** It is published with the free edition only, and is not a transformed text file. Rewrite the sentence around line 172 that names `feature-analyze`, so the page describes only the free edition. Add one short paragraph near the install section naming Pencils Down Pro, as the free README does.

- [ ] **Step 6: Edition docs**

1. **`publish/free/README.md`.** Start from today's `README.md`, then make these changes:
   - drop the `.NET build workflow` and `Architecture baseline` rows and the `feature-analyze` skill row;
   - change "Eight portable skills" to "Seven portable skills";
   - drop "and its developer phase can use Superpowers plans as input" only if it mentions analyze, and otherwise keep it;
   - in the Spec Kit row of "How it compares", replace "(see `feature-analyze`)" with "(in Pencils Down Pro, see below)";
   - drop the "Repository layout" and "Contributing" sections;
   - set "License" to "Free to use under [PolyForm Shield 1.0.0](LICENSE)."

   Then add two sections before "License":

   ```markdown
   ## Pencils Down Pro

   Pencils Down Pro adds, for organisations:

   - `feature-analyze`, which checks a feature's vision, behaviours and architecture against each other;
   - catalog consult, which has the architect follow your organisation's architecture catalog and record any departure;
   - the architecture baseline, a ready-made house deployment standard the architect starts from;
   - the .NET stack: the build workflow and the .NET sections of `AGENTS.md`.

   Ask at <contact address James chooses>.

   ## Upgrading from before 1.3.0

   Pencils Down moved to this repository in 1.3.0. If `/init-repo` fails to fetch its installer, run
   `/plugin marketplace update pencils-down` and try again. Files already installed in your repositories
   keep working.
   ```

   Leave the contact line as `<contact address James chooses>`. The boundary test does not look for it, and Task 11 asks James for it.
2. **`publish/free/pages.yml`.** A copy of today's `.github/workflows/pages.yml`.
3. **`publish/pro/README.md`:**

   ````markdown
   # Pencils Down Pro

   Pencils Down with feature-analyze, catalog consult, the architecture baseline and the .NET stack.
   Use is under the licence agreement you have with James Mitchell (see LICENSE).

   ## Install

   Your GitHub account needs read access to this repository. Then, in a terminal:

   ```
   gh auth setup-git
   ```

   In Claude Code, remove the free plugin if you have it, and install Pro:

   ```
   /plugin uninstall pencils-down@pencils-down
   /plugin marketplace add jamiemitchellconsultants/pencils-down-pro
   /plugin install pencils-down-pro@pencils-down-pro
   ```

   Then run `/init-repo` as usual. To update, run `/plugin marketplace update pencils-down-pro`.

   If fetching the installer fails with a git authentication error, run `gh auth setup-git` again and
   check that `gh auth status` shows the account that has access.
   ````

4. **`plugins/pencils-down-pro/README.md`.** A copy of the free plugin's README, resolved for Pro. The title is "Pencils Down Pro plugin". It says it fetches the installer from `pencils-down-pro`, and the "In CI" bullet keeps the .NET sentence without markers. Its licence line is "See LICENSE in jamiemitchellconsultants/pencils-down-pro."

- [ ] **Step 7: Extend `installer/tests/plugin-folder.test.mjs`**

Turn `PLUGIN` into a list and loop the first four tests over both folders, so each test name gains the folder:

```js
const PLUGINS = ["plugins/pencils-down", "plugins/pencils-down-pro"];
const files = (plugin) =>
  execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", plugin], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);

for (const plugin of PLUGINS) {
  test(`${plugin} holds only Markdown, JSON and images`, () => {
    const refused = files(plugin).filter((f) => !/\.(md|json)$/.test(f) && !IMAGE.test(f));
    assert.deepEqual(refused, []);
  });
  // … the same loop body for "no plugin file starts with #!", "no CLAUDE.md or AGENTS.md", and the 500 KiB test.
}
```

Leave `the marketplace ships the plugin folder` checking the free marketplace only.

- [ ] **Step 8: Run the whole suite**

Run: `node --test installer/tests/*.test.mjs scripts/publish/tests/*.test.mjs`

Expected: PASS. Any boundary breach the free text test reports is real. Fix it at the source with an edition block, or extend the free manifest's `exclude`. Do not weaken `forbidden`.

- [ ] **Step 9: Commit and push**

```
git add -A
git commit -m "feat(editions): licences, edition docs and the free boundary"
git push
```
