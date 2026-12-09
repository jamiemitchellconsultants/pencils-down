# 04 — Choosing and moving (Tasks 17–19)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment lets init-repo record the repository's default `BranchStrategy`, adds `move` for a trunk feature, and has the feature and init-repo skills ask where features run. It delivers B15, B16, B18, B19, B20, B21 and B34, and its tasks respect Q1. It depends on increment 01. When it is done, every P1 behaviour except syncing is delivered.

### Task 17: The repository's default branch strategy

**Files:**
- Modify: `installer/scripts/init-files.mjs`
- Test: `installer/tests/project-init.test.mjs`

**Interfaces:**

```js
// Produces (installer/scripts/init-files.mjs): --branch-strategy trunk|project, with or without --skills-only,
//   writes .pencils-down/lifecycle.json as { "branchStrategy": "<value>" } and reports created, updated or kept.
//   Without the option an existing file is kept and nothing is written (B16).
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/project-init.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "../scripts/init-files.mjs");
const CONFIG = ".pencils-down/lifecycle.json";

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "init-strategy-"));
  mkdirSync(join(dir, ".git"));
  return dir;
}

function initFiles(...args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { code: result.status, output: `${result.stdout}${result.stderr}` };
}

const read = (dir) => JSON.parse(readFileSync(join(dir, CONFIG), "utf8"));

// Task 17: the repository's default branch strategy

test("--branch-strategy project records the default", () => {
  const dir = repo();
  const { code, output } = initFiles("--target", dir, "--skills-only", "--branch-strategy", "project");
  assert.equal(code, 0, output);
  assert.deepEqual(read(dir), { branchStrategy: "project" });
  assert.match(output, /created {2}\.pencils-down\/lifecycle\.json \(branch strategy: project\)/);
});

test("no option writes no default", () => {
  const dir = repo();
  initFiles("--target", dir, "--skills-only");
  assert.equal(existsSync(join(dir, CONFIG)), false);
});

test("an existing default is kept without an option", () => {
  const dir = repo();
  mkdirSync(join(dir, ".pencils-down"));
  writeFileSync(join(dir, CONFIG), '{\n  "branchStrategy": "project"\n}\n');
  const { output } = initFiles("--target", dir, "--skills-only");
  assert.deepEqual(read(dir), { branchStrategy: "project" });
  assert.doesNotMatch(output, /lifecycle\.json/);
});

test("a new choice updates the default", () => {
  const dir = repo();
  initFiles("--target", dir, "--skills-only", "--branch-strategy", "project");
  const { output } = initFiles("--target", dir, "--skills-only", "--branch-strategy", "trunk");
  assert.deepEqual(read(dir), { branchStrategy: "trunk" });
  assert.match(output, /updated {2}\.pencils-down\/lifecycle\.json/);
});

test("the same choice is kept", () => {
  const dir = repo();
  initFiles("--target", dir, "--skills-only", "--branch-strategy", "project");
  assert.match(initFiles("--target", dir, "--skills-only", "--branch-strategy", "project").output, /kept {5}\.pencils-down\/lifecycle\.json/);
});

test("dry run writes no default", () => {
  const dir = repo();
  initFiles("--target", dir, "--skills-only", "--branch-strategy", "project", "--dry-run");
  assert.equal(existsSync(join(dir, CONFIG)), false);
});

test("an unknown strategy is refused", () => {
  const { code, output } = initFiles("--target", repo(), "--skills-only", "--branch-strategy", "release");
  assert.equal(code, 1);
  assert.match(output, /--branch-strategy must be "trunk" or "project"/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-init.test.mjs`
Expected: FAIL: `unknown option "--branch-strategy"`.

- [ ] **Step 3: Write the code**

In `installer/scripts/init-files.mjs`, replace:

```js
// Usage:
//   node init-files.mjs --target <repo> --name <ProjectName> --description "<one line>" \
//        --owner <github-handle> [--stack dotnet|none] [--narrative <checkout>] \
//        [--ontology-kit <checkout>] [--dry-run]
//   node init-files.mjs --target <repo> --skills-only [--dry-run]
//
// The feature lifecycle kit (persona skills, scripts/feature*.mjs, the feature-gate and
// feature-project workflows) is init-repo-owned: unlike the rest of the baseline it is overwritten
```

with:

```js
// Usage:
//   node init-files.mjs --target <repo> --name <ProjectName> --description "<one line>" \
//        --owner <github-handle> [--stack dotnet|none] [--narrative <checkout>] \
//        [--ontology-kit <checkout>] [--branch-strategy trunk|project] [--dry-run]
//   node init-files.mjs --target <repo> --skills-only [--branch-strategy trunk|project] [--dry-run]
//
// The feature lifecycle kit (persona skills, scripts/feature*.mjs, the feature-gate and
// feature-project workflows) is init-repo-owned: unlike the rest of the baseline it is overwritten
```

In `installer/scripts/init-files.mjs`, replace:

```js
const SKILL_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ASSETS = join(SKILL_ROOT, "assets");

const VALUE_OPTIONS = ["target", "name", "description", "owner", "stack", "narrative", "ontology-kit"];
const args = { stack: "dotnet" };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
```

with:

```js
const SKILL_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ASSETS = join(SKILL_ROOT, "assets");

const VALUE_OPTIONS = ["target", "name", "description", "owner", "stack", "narrative", "ontology-kit", "branch-strategy"];
const args = { stack: "dotnet" };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
```

In `installer/scripts/init-files.mjs`, replace:

```js
  if (!args[required]) fail(`--${required} is required`);
}
if (!["dotnet", "none"].includes(args.stack)) fail('--stack must be "dotnet" or "none"');

const target = resolve(args.target);
if (!existsSync(join(target, ".git"))) fail(`${target} is not a git repository — run git init first`);
```

with:

```js
  if (!args[required]) fail(`--${required} is required`);
}
if (!["dotnet", "none"].includes(args.stack)) fail('--stack must be "dotnet" or "none"');
const strategy = args["branch-strategy"];
if (strategy !== undefined && !["trunk", "project"].includes(strategy)) fail('--branch-strategy must be "trunk" or "project"');

const target = resolve(args.target);
if (!existsSync(join(target, ".git"))) fail(`${target} is not a git repository — run git init first`);
```

In `installer/scripts/init-files.mjs`, replace:

```js
  }
}

function printSummary() {
  console.log("\nSummary");
  for (const line of report) console.log(`  ${line}`);
```

with:

```js
  }
}

// The repository's default branch strategy for new features (B16). Without the option an existing
// file is kept; with no file at all, features default to trunk.
const LIFECYCLE_CONFIG = ".pencils-down/lifecycle.json";
function writeBranchStrategy() {
  if (strategy === undefined) return;
  const path = join(target, LIFECYCLE_CONFIG);
  const content = `${JSON.stringify({ branchStrategy: strategy }, null, 2)}\n`;
  const outcome = !existsSync(path) ? "created" : readFileSync(path, "utf8") === content ? "kept" : "updated";
  if (outcome !== "kept" && !args.dryRun) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  report.push(`${outcome.padEnd(8)} ${LIFECYCLE_CONFIG} (branch strategy: ${strategy})`);
}

function printSummary() {
  console.log("\nSummary");
  for (const line of report) console.log(`  ${line}`);
```

In `installer/scripts/init-files.mjs`, replace:

```js
if (args.skillsOnly) {
  console.log(`init-repo: ${args.dryRun ? "planning" : "applying"} the feature lifecycle kit in ${target}`);
  installLifecycleKit();
  printSummary();
  printAgentsSectionIfMissing();
  process.exit(0);
```

with:

```js
if (args.skillsOnly) {
  console.log(`init-repo: ${args.dryRun ? "planning" : "applying"} the feature lifecycle kit in ${target}`);
  installLifecycleKit();
  writeBranchStrategy();
  printSummary();
  printAgentsSectionIfMissing();
  process.exit(0);
```

In `installer/scripts/init-files.mjs`, replace:

```js
run("node", ["scripts/build-ontology.mjs"]);

installLifecycleKit();
printSummary();
if (agentsPreexisting) {
  console.log("\n  AGENTS.md already existed: it was kept, so merge the missing sections from");
```

with:

```js
run("node", ["scripts/build-ontology.mjs"]);

installLifecycleKit();
writeBranchStrategy();
printSummary();
if (agentsPreexisting) {
  console.log("\n  AGENTS.md already existed: it was kept, so merge the missing sections from");
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 554 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(init-repo): record the repository's default branch strategy"
git push
```

### Task 18: move

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature.mjs`
- Test: `installer/tests/project-cli.test.mjs`

**Interfaces:**

```js
// Consumes: setParentBase (Task 2); isDone; linkedPullRequests; refuseProjectBranch (Task 4).
// Produces (feature.mjs): move --feature <n> moves a full-mode trunk feature with a phase not done and no open phase
//   or amendment pull request to project/<slug>, and says which phases are already on the default branch.
//   refuseProjectBranch(gh, slug, out, trunkHint) now takes the line to print when branches cannot be protected.
```

- [ ] **Step 1: Write the failing test**

In `installer/tests/project-cli.test.mjs`, replace:

```js
  const { code, output } = run(["start", "--name", "Demo", "--project"], gh);
  assert.equal(code, 1);
  assert.match(output, /project branches cannot be protected here: GitHub refused to list rulesets: HTTP 403/);
  assert.match(output, /run on trunk instead/);
  assert.deepEqual(gh.calls, []);
});
```

with:

```js
  const { code, output } = run(["start", "--name", "Demo", "--project"], gh);
  assert.equal(code, 1);
  assert.match(output, /project branches cannot be protected here: GitHub refused to list rulesets: HTTP 403/);
  assert.match(output, /run on trunk instead: run start again with --trunk/);
  assert.deepEqual(gh.calls, []);
});
```

Append to `installer/tests/project-cli.test.mjs`:

```js

// Task 18: moving a trunk feature to a project branch

const trunkBody = renderParentBody({ name: "Demo", slug: "demo", mode: "full" });
const moveGh = (state, extra = {}) => fakeGh({ states: { 1: state }, issues: { 1: { number: 1, body: trunkBody, state: "open", labels: [] } }, ...extra });

test("move creates the branch and records the base on the parent", () => {
  const gh = moveGh(fullState(["po", "analyst"]));
  const { code, output } = run(["move", "--feature", "1"], gh);
  assert.equal(code, 0, output);
  assert.deepEqual(gh.calls[0], ["createBranch", "project/demo", "main"]);
  const edit = gh.calls.find((c) => c[0] === "editBody");
  assert.equal(edit[1], 1);
  assert.deepEqual(parseParent(edit[2]), { slug: "demo", mode: "full", base: "project/demo" });
  assert.match(output, /moved feature #1 to project\/demo, created from main/);
  assert.match(output, /already on main, and not part of the landing pull request: \[PO\] Vision, \[Analyst\] Behaviours/);
});

test("move after the build says the code is already on the default branch", () => {
  const { code, output } = run(["move", "--feature", "1"], moveGh(fullState(["po", "analyst", "architect", "dev-plan", "dev-build"])));
  assert.equal(code, 0);
  assert.match(output, /\[Dev\] Build is done, so the feature's code is already on main/);
});

test("move is refused while a phase pull request is open", () => {
  const gh = moveGh(fullState(["po"]), { linkedPrs: { 11: [{ number: 7, state: "open" }] } });
  const { code, output } = run(["move", "--feature", "1"], gh);
  assert.equal(code, 1);
  assert.match(output, /#7 is open for \[Analyst\] Behaviours/);
  assert.deepEqual(gh.calls, []);
});

test("move is refused for a project feature", () => {
  const gh = moveGh(projectState(["po"]));
  const { code, output } = run(["move", "--feature", "1"], gh);
  assert.equal(code, 1);
  assert.match(output, /already runs on project\/demo, and a project feature does not move back to trunk\. Land it, or abandon it/);
  assert.deepEqual(gh.calls, []);
});

test("move is refused for a lite feature", () => {
  const gh = fakeGh({ states: { 1: { number: 1, slug: "demo", mode: "lite", body: "", labels: [] } } });
  const { code, output } = run(["move", "--feature", "1"], gh);
  assert.equal(code, 1);
  assert.match(output, /lite features run on trunk\. Promote it first/);
  assert.deepEqual(gh.calls, []);
});

test("move is refused when every phase is done", () => {
  const { code, output } = run(["move", "--feature", "1"], moveGh(fullState(ALL_PHASES)));
  assert.equal(code, 1);
  assert.match(output, /nothing left to move/);
});

test("move is refused when the branch exists", () => {
  const gh = moveGh(fullState(["po"]), { branches: ["main", "project/demo"] });
  const { code, output } = run(["move", "--feature", "1"], gh);
  assert.equal(code, 1);
  assert.match(output, /branch project\/demo already exists/);
  assert.deepEqual(gh.calls, []);
});

test("move is refused where project branches cannot be protected", () => {
  const gh = moveGh(fullState(["po"]), { ruleset: { protected: false, reason: "there is no ruleset" } });
  const { code, output } = run(["move", "--feature", "1"], gh);
  assert.equal(code, 1);
  assert.match(output, /project branches cannot be protected here: there is no ruleset/);
  assert.match(output, /Feature #1 can carry on running on trunk\./);
  assert.deepEqual(gh.calls, []);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-cli.test.mjs`
Expected: FAIL: `move` prints the usage line.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  getPhase,
  isAdrPath,
  isArtefactName,
  landingReasons,
  nextSkill,
  parseLiteSections,
```

with:

```js
  getPhase,
  isAdrPath,
  isArtefactName,
  isDone,
  landingReasons,
  nextSkill,
  parseLiteSections,
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  projectBranchFor,
  renderParentBody,
  renderSubIssueBody,
  setParentMode,
  slugify,
  subIssueFor,
```

with:

```js
  projectBranchFor,
  renderParentBody,
  renderSubIssueBody,
  setParentBase,
  setParentMode,
  slugify,
  subIssueFor,
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
const NOT_PROTECTED = "project branches cannot be protected here";

// Checks that a project branch can be made for slug, before anything is created (B2, B34).
function refuseProjectBranch(gh, slug, out) {
  const ruleset = gh.projectRuleset();
  if (!ruleset.protected) {
    out(`${NOT_PROTECTED}: ${ruleset.reason}.`);
    out("The feature can run on trunk instead: run the command again with --trunk.");
    return true;
  }
  const branch = projectBranchFor(slug);
```

with:

```js
const NOT_PROTECTED = "project branches cannot be protected here";

// Checks that a project branch can be made for slug, before anything is created (B2, B34).
function refuseProjectBranch(gh, slug, out, trunkHint) {
  const ruleset = gh.projectRuleset();
  if (!ruleset.protected) {
    out(`${NOT_PROTECTED}: ${ruleset.reason}.`);
    out(trunkHint);
    return true;
  }
  const branch = projectBranchFor(slug);
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  }
  let base;
  if (strategy === "project") {
    if (refuseProjectBranch(gh, slug, out)) return 1;
    base = projectBranchFor(slug);
    const from = gh.defaultBranch();
    gh.createBranch(base, from);
```

with:

```js
  }
  let base;
  if (strategy === "project") {
    if (refuseProjectBranch(gh, slug, out, "The feature can run on trunk instead: run start again with --trunk.")) return 1;
    base = projectBranchFor(slug);
    const from = gh.defaultBranch();
    gh.createBranch(base, from);
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  return 0;
}

const BRANCH_PHASE = { design: "architect", plan: "dev-plan", build: "dev-build" };

function litePhaseFromBranch(head) {
```

with:

```js
  return 0;
}

// Moves a full-mode trunk feature onto a new project branch between phases (B18 to B21).
function move(opts, { gh, out }) {
  need(opts, "feature");
  const n = issueNumber(opts, "feature");
  const state = gh.loadFeature(n);
  if (state.mode === "lite") {
    out(`feature #${n} is in lite mode, and lite features run on trunk. Promote it first (node scripts/feature.mjs promote --feature ${n}), then move it.`);
    return 1;
  }
  if (state.base) {
    out(`feature #${n} already runs on ${state.base}, and a project feature does not move back to trunk. Land it, or abandon it by closing #${n}.`);
    return 1;
  }
  const done = PHASES.filter((p) => isDone(state, p.id));
  if (done.length === PHASES.length) {
    out(`every phase of feature #${n} is done; there is nothing left to move`);
    return 1;
  }
  for (const sub of state.subIssues) {
    const open = gh.linkedPullRequests(sub.number).find((pr) => pr.state === "open");
    if (open) {
      out(`#${open.number} is open for ${getPhase(sub.phaseId).title}. Merge or close it, then move the feature.`);
      return 1;
    }
  }
  if (refuseProjectBranch(gh, state.slug, out, `Feature #${n} can carry on running on trunk.`)) return 1;
  const base = projectBranchFor(state.slug);
  const from = gh.defaultBranch();
  gh.createBranch(base, from);
  gh.editBody(n, setParentBase(gh.viewIssue(n).body, base));
  out(`moved feature #${n} to ${base}, created from ${from}; every later phase pull request targets it`);
  if (done.length > 0) {
    out(`already on ${from}, and not part of the landing pull request: ${done.map((p) => p.title).join(", ")}`);
  }
  if (done.some((p) => p.id === "dev-build")) {
    out(`${getPhase("dev-build").title} is done, so the feature's code is already on ${from}.`);
  }
  return 0;
}

const BRANCH_PHASE = { design: "architect", plan: "dev-plan", build: "dev-build" };

function litePhaseFromBranch(head) {
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  handoff,
  tick,
  "clear-pushback": clearPushback,
  "record-merge": recordMerge,
  "refresh-landing": refreshLanding,
  promote,
```

with:

```js
  handoff,
  tick,
  "clear-pushback": clearPushback,
  move,
  "record-merge": recordMerge,
  "refresh-landing": refreshLanding,
  promote,
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 562 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): move a trunk feature to a project branch"
git push
```

### Task 19: Choosing and moving in the skills

**Files:**
- Modify: `installer/assets/lifecycle/skills/feature/SKILL.md`
- Test: `installer/tests/project-skills.test.mjs`
- Modify: `plugins/pencils-down/skills/init-repo/SKILL.md`

**Interfaces:**

```js
// Produces (skill text, no code):
// feature: Starting a feature asks trunk or project branch for a full-mode feature, recommending the repository default;
//   new section "Moving a feature to a project branch".
// init-repo: after the settings step, asks for the default and records project only when the ruleset applied.
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/project-skills.test.mjs`:

```js

// Task 19: choosing, moving and the repository default

const initRepo = readFileSync(join(HERE, "../../plugins/pencils-down/skills/init-repo/SKILL.md"), "utf8");

test("the feature skill asks where a full-mode feature runs, recommending the repository default", () => {
  const starting = section(readSkill("feature"), "## Starting a feature");
  for (const needle of ["ask where it runs", "Recommend the repository's default", '"branchStrategy": "project"', "`--project` or `--trunk`", "A lite feature always runs on trunk"]) {
    assert.ok(starting.includes(needle), needle);
  }
  assert.ok(starting.indexOf("ask where it runs") < starting.indexOf("node scripts/feature.mjs start"));
});

test("the feature skill moves a feature with the move command", () => {
  const moving = section(readSkill("feature"), "## Moving a feature to a project branch");
  assert.ok(moving.includes("node scripts/feature.mjs move --feature <n>"));
  assert.ok(moving.includes("It never moves back"));
  assert.ok(moving.includes("already on the default branch"));
});

test("init-repo offers project branches only when the ruleset applied", () => {
  for (const needle of [
    "project-branch ruleset: applied",
    "project-branch ruleset: not available:",
    "on trunk (recommended)",
    "--skills-only --branch-strategy project",
  ]) {
    assert.ok(initRepo.includes(needle), needle);
  }
});

test("init-repo names the project workflow", () => {
  assert.ok(initRepo.includes("the `feature-project` workflow"));
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-skills.test.mjs`
Expected: FAIL: the new sentences are missing.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/skills/feature/SKILL.md`, replace:

```markdown

1. Ask for the feature's name in a few words. Ask whether it is small enough for lite mode (one issue, one feature.md and three pull requests) or needs full mode (a sub-issue and pull request for every phase). Suggest lite for a change one person can review in one sitting.
2. Ask who owns it. Default to the current user, from `gh api user --jq .login`.
3. Run `node scripts/feature.mjs start --name "<name>" --owner <login>`. Add `--lite` for lite mode, and `--slug <slug>` if the user wants a particular folder name.
4. If it reports that the slug already exists, show the existing issue and ask whether to resume that feature instead.
5. Tell the user the parent issue number, the folder created, and that the next step is the feature-po skill. This is a natural place to stop.

## Where am I, and resuming after a break
```

with:

```markdown

1. Ask for the feature's name in a few words. Ask whether it is small enough for lite mode (one issue, one feature.md and three pull requests) or needs full mode (a sub-issue and pull request for every phase). Suggest lite for a change one person can review in one sitting.
2. Ask who owns it. Default to the current user, from `gh api user --jq .login`.
3. For a full-mode feature, ask where it runs: on trunk, where each phase merges into the default branch, or on its own project branch, where each phase merges into `project/<slug>` and the whole feature reaches the default branch through one landing pull request once it is accepted. Recommend the repository's default: project when `.pencils-down/lifecycle.json` sets `"branchStrategy": "project"`, otherwise trunk. A lite feature always runs on trunk.
4. Run `node scripts/feature.mjs start --name "<name>" --owner <login>`. Add `--project` or `--trunk` for the choice, `--lite` for lite mode, and `--slug <slug>` if the user wants a particular folder name. If it refuses a project branch, show its reason; the feature can start on trunk instead.
5. If it reports that the slug already exists, show the existing issue and ask whether to resume that feature instead.
6. Tell the user the parent issue number, the folder created, the project branch if there is one, and that the next step is the feature-po skill. This is a natural place to stop.

## Moving a feature to a project branch

A full-mode trunk feature can move to a project branch between phases. It never moves back: a project feature is landed or abandoned.

1. Run `node scripts/feature.mjs move --feature <n>`. It refuses while a phase or amendment pull request is open, for a lite feature (promote it first), for a project feature, and where project branches cannot be protected; show its reason.
2. When it moves the feature, tell the user the new branch, and which phases it says are already on the default branch. Those never pass through the landing pull request: say so plainly when the build is among them, and carry on.

## Where am I, and resuming after a break
```

In `plugins/pencils-down/skills/init-repo/SKILL.md`, replace:

```markdown
| `dotnet-build.yml` (.NET only) | Skips docs-only changes with `paths-ignore`, cancels superseded runs, `no-build-check` label as an opt-out. Deliberately not a required check: a path-filtered required check that never runs leaves a PR pending forever. |
| `docs/architecture-baseline.md` (.NET only) | The house deployment standard (Blazor WebAssembly, PostgreSQL, OIDC, Docker locally, AWS with Terraform) that `feature-architect` starts from, so a user without architecture skills is asked only where a feature leaves it. Written only when missing; after that the repo owns it. |
| `CODEOWNERS` | With branch protection, requires the owner's approval. |
| Feature lifecycle kit | The persona skills (`feature`, `feature-po`, `feature-analyst`, `feature-architect`, `feature-dev`, `feature-user`, `feature-park`, `feature-analyze`) copied into `.claude/skills/`, `.agents/skills/` and `.kiro/skills/` so Claude Code, Codex, opencode and Kiro all find them; `scripts/feature*.mjs`, which hold every gate rule; and the `feature-gate` workflow. Unlike everything else here it is **overwritten** on each run (reported `updated`), because the copies must match this marketplace. opencode reads both `.claude/skills/` and `.agents/skills/`; the copies are identical and opencode keeps one per name (logging a duplicate warning), so this is harmless. |

## 3. Replace the placeholder ontology
```

with:

```markdown
| `dotnet-build.yml` (.NET only) | Skips docs-only changes with `paths-ignore`, cancels superseded runs, `no-build-check` label as an opt-out. Deliberately not a required check: a path-filtered required check that never runs leaves a PR pending forever. |
| `docs/architecture-baseline.md` (.NET only) | The house deployment standard (Blazor WebAssembly, PostgreSQL, OIDC, Docker locally, AWS with Terraform) that `feature-architect` starts from, so a user without architecture skills is asked only where a feature leaves it. Written only when missing; after that the repo owns it. |
| `CODEOWNERS` | With branch protection, requires the owner's approval. |
| Feature lifecycle kit | The persona skills (`feature`, `feature-po`, `feature-analyst`, `feature-architect`, `feature-dev`, `feature-user`, `feature-park`, `feature-analyze`) copied into `.claude/skills/`, `.agents/skills/` and `.kiro/skills/` so Claude Code, Codex, opencode and Kiro all find them; `scripts/feature*.mjs`, which hold every gate rule; the `feature-gate` workflow; and the `feature-project` workflow, which records phase merges into a project branch and keeps its landing check fresh. Unlike everything else here it is **overwritten** on each run (reported `updated`), because the copies must match this marketplace. opencode reads both `.claude/skills/` and `.agents/skills/`; the copies are identical and opencode keeps one per name (logging a duplicate warning), so this is harmless. |

## 3. Replace the placeholder ontology
```

In `plugins/pencils-down/skills/init-repo/SKILL.md`, replace:

```markdown
`phase:` labels), sets Actions workflow permissions (Narrative opens PRs), and protects the
default branch: PR required, one code-owner approval, `ai-fingerprint` and `feature-gate`
required, `enforce_admins` off so the owner can override the merge, no force-push or deletion. The branch must already exist on the
remote. Report what changed; you cannot see GitHub's UI, so rely on the script's output.

## 5. Land it
```

with:

```markdown
`phase:` labels), sets Actions workflow permissions (Narrative opens PRs), and protects the
default branch: PR required, one code-owner approval, `ai-fingerprint` and `feature-gate`
required, `enforce_admins` off so the owner can override the merge, no force-push or deletion. The branch must already exist on the
remote. It also creates or updates one ruleset, `pencils-down project branches`, that gives every
`project/*` branch the same rules, with repository admins as the bypass. Report what changed; you cannot see GitHub's UI, so rely on the script's output.

Then ask where new features should run by default: on trunk (recommended), or each on its own
project branch. Offer project branches only when the script printed
`project-branch ruleset: applied`. Otherwise say why they are not available, from its
`project-branch ruleset: not available:` line, and keep trunk. On a choice of project branches, record it with
`npx --yes --package=github:jamiemitchellconsultants/pencils-down#4f711add33108434004a6a8fe0068a5b89d6716d pencils-down-init --target <repo> --skills-only --branch-strategy project`,
which writes `.pencils-down/lifecycle.json` for the commit in step 5. Each feature can still choose when it starts.

## 5. Land it
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 566 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): choose trunk or a project branch, and move between them"
git push
```

When the last task is committed and CI is green, post a handoff naming the next increment, and stop.
