# 02 — Phases on the project branch (Tasks 6–9)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment makes every phase run against the `ProjectBranch`: a phase merge into it closes its sub-issue, a phase pull request aimed at the wrong base fails the gate, and the persona skills branch from, target, read from and fingerprint against the feature's base. It delivers B3, B4, B5, B6, B7, B8, B9, B11, B12, B13, B17 and B39, and its tasks respect Q2, Q3 and Q7. It depends on increment 01. When it is done, a project feature can run from the PO vision to the user phase with each gate opening as the phase before it merges.

### Task 6: record-merge

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-gh.mjs`
- Modify: `installer/assets/lifecycle/scripts/feature.mjs`
- Test: `installer/tests/feature-gh.test.mjs`
- Test: `installer/tests/helpers/fake-gh.mjs`
- Test: `installer/tests/project-cli.test.mjs`

**Interfaces:**

```js
// Consumes: parseParent's base (Task 2); classifyPr's closes; parseSubIssue.
// Produces (feature-gh.mjs): viewPr(n) also returns base, defaultBranch, merged and mergedAt;
commentBodies(number) {} // -> string[], the bodies of an issue's or pull request's comments
// Produces (feature.mjs): record-merge --pr <n>
//   closes each sub-issue the merged pull request names that belongs to the open feature whose base is the
//   pull request's base, comments "Closed by #<n>, merged into <base>." on it, and comments once on the pull
//   request about any reference it ignored. Exit 0 for every outcome; a second run changes nothing (Q2).
// Test support: fakeGh({ prComments }).
```

- [ ] **Step 1: Write the failing test**

In `installer/tests/feature-gh.test.mjs`, replace:

```js
  const filesPath = `${REPO}/pulls/5/files?per_page=100`;
  const { gh, calls } = scripted([
    [filesPath, [[{ filename: "a.md", status: "added" }], [{ filename: "b.md", status: "removed" }]]],
    ["pulls/5", { body: "Closes #1", labels: [{ name: "x" }], head: { ref: "feature/demo/build", sha: "abc" } }],
  ]);
  assert.deepEqual(gh.viewPr(5), {
    body: "Closes #1", files: ["a.md", "b.md"], deleted: ["b.md"], labels: ["x"], head: "feature/demo/build", headSha: "abc",
  });
  assert.deepEqual(calls, [
    ["api", `${REPO}/pulls/5`],
```

with:

```js
  const filesPath = `${REPO}/pulls/5/files?per_page=100`;
  const { gh, calls } = scripted([
    [filesPath, [[{ filename: "a.md", status: "added" }], [{ filename: "b.md", status: "removed" }]]],
    ["pulls/5", {
      body: "Closes #1", labels: [{ name: "x" }], head: { ref: "feature/demo/build", sha: "abc" },
      base: { ref: "project/demo", repo: { default_branch: "main" } }, merged_at: "2026-12-01T10:00:00Z",
    }],
  ]);
  assert.deepEqual(gh.viewPr(5), {
    body: "Closes #1", files: ["a.md", "b.md"], deleted: ["b.md"], labels: ["x"], head: "feature/demo/build", headSha: "abc",
    base: "project/demo", defaultBranch: "main", merged: true, mergedAt: "2026-12-01T10:00:00Z",
  });
  assert.deepEqual(calls, [
    ["api", `${REPO}/pulls/5`],
```

In `installer/tests/feature-gh.test.mjs`, replace:

```js
    [`POST ${REPO}/issues -f`, { number: 12 }],
    ["issues/2 --jq .id", "123\n"],
    ["--jq .default_branch", "main\n"],
    ["git/matching-refs/", []],
    ["git/ref/heads/main --jq", "abc\n"],
    ["rulesets?per_page=100", [[{ id: 5, name: "pencils-down project branches" }]]],
```

with:

```js
    [`POST ${REPO}/issues -f`, { number: 12 }],
    ["issues/2 --jq .id", "123\n"],
    ["--jq .default_branch", "main\n"],
    ["issues/8/comments?", [[{ body: "hi" }]]],
    ["git/matching-refs/", []],
    ["git/ref/heads/main --jq", "abc\n"],
    ["rulesets?per_page=100", [[{ id: 5, name: "pencils-down project branches" }]]],
```

In `installer/tests/feature-gh.test.mjs`, replace:

```js
    branchExists: () => gh.branchExists("project/demo"),
    createBranch: () => gh.createBranch("project/demo", "main"),
    projectRuleset: () => gh.projectRuleset(),
  };
  assert.deepEqual(Object.keys(operations).sort(), Object.keys(gh).sort());
  for (const [name, run] of Object.entries(operations)) {
```

with:

```js
    branchExists: () => gh.branchExists("project/demo"),
    createBranch: () => gh.createBranch("project/demo", "main"),
    projectRuleset: () => gh.projectRuleset(),
    commentBodies: () => gh.commentBodies(8),
  };
  assert.deepEqual(Object.keys(operations).sort(), Object.keys(gh).sort());
  for (const [name, run] of Object.entries(operations)) {
```

In `installer/tests/helpers/fake-gh.mjs`, replace:

```js
  ruleset = { protected: true },
  branches = ["main"],
  defaultBranch = "main",
} = {}) {
  const calls = [];
  let nextNumber = 100;
```

with:

```js
  ruleset = { protected: true },
  branches = ["main"],
  defaultBranch = "main",
  prComments = [],
} = {}) {
  const calls = [];
  let nextNumber = 100;
```

In `installer/tests/helpers/fake-gh.mjs`, replace:

```js
    branchExists: guard((name) => branches.includes(name)),
    defaultBranch: guard(() => defaultBranch),
    createBranch: record("createBranch"),
  };
}
```

with:

```js
    branchExists: guard((name) => branches.includes(name)),
    defaultBranch: guard(() => defaultBranch),
    createBranch: record("createBranch"),
    commentBodies: guard(() => prComments),
  };
}
```

In `installer/tests/project-cli.test.mjs`, replace:

```js
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseParent, renderParentBody } from "../assets/lifecycle/scripts/feature-lib.mjs";
import { fullState } from "./helpers/fixtures.mjs";
import { fakeGh, run, tempDir } from "./helpers/fake-gh.mjs";
```

with:

```js
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseParent, renderParentBody, renderSubIssueBody } from "../assets/lifecycle/scripts/feature-lib.mjs";
import { fullState } from "./helpers/fixtures.mjs";
import { fakeGh, run, tempDir } from "./helpers/fake-gh.mjs";
```

Append to `installer/tests/project-cli.test.mjs`:

```js

// Task 6: recording a phase merge into a project branch

const projectParent = (number, slug) => ({
  number,
  title: `Feature: ${slug}`,
  body: renderParentBody({ name: slug, slug, mode: "full", base: `project/${slug}` }),
});
const trunkParent = { number: 2, title: "Feature: other", body: renderParentBody({ name: "other", slug: "other", mode: "full" }) };
const subOf = (parentNumber, phaseId, state = "open") => ({ body: renderSubIssueBody({ phaseId, parentNumber }), state, labels: [] });
const mergedPr = (body, base = "project/demo") => ({ body, files: [], labels: [], head: "feature/demo/analyst", base, merged: true, mergedAt: "2026-12-01T10:00:00Z" });

test("record-merge closes the feature's sub-issue a merged pull request names", () => {
  const gh = fakeGh({ pr: mergedPr("Closes #11"), features: [projectParent(1, "demo")], issues: { 11: subOf(1, "analyst") } });
  const { code, output } = run(["record-merge", "--pr", "9"], gh);
  assert.equal(code, 0, output);
  assert.deepEqual(gh.calls, [["close", 11], ["comment", 11, "Closed by #9, merged into project/demo."]]);
  assert.match(output, /closed #11 \(\[Analyst\] Behaviours\): #9 merged into project\/demo/);
});

test("record-merge twice changes nothing", () => {
  const gh = fakeGh({ pr: mergedPr("Closes #11"), features: [projectParent(1, "demo")], issues: { 11: subOf(1, "analyst", "closed") } });
  const { code, output } = run(["record-merge", "--pr", "9"], gh);
  assert.equal(code, 0);
  assert.deepEqual(gh.calls, []);
  assert.match(output, /#11 \(\[Analyst\] Behaviours\) is already closed/);
});

test("record-merge does nothing for a pull request closed without merging", () => {
  const gh = fakeGh({ pr: { ...mergedPr("Closes #11"), merged: false, mergedAt: null }, features: [projectParent(1, "demo")], issues: { 11: subOf(1, "analyst") } });
  const { code, output } = run(["record-merge", "--pr", "9"], gh);
  assert.equal(code, 0);
  assert.deepEqual(gh.calls, []);
  assert.match(output, /closed without merging; nothing recorded/);
});

test("record-merge leaves merges into the default branch to GitHub", () => {
  const gh = fakeGh({ pr: mergedPr("Closes #11", "main"), features: [projectParent(1, "demo")], issues: { 11: subOf(1, "analyst") } });
  const { output } = run(["record-merge", "--pr", "9"], gh);
  assert.deepEqual(gh.calls, []);
  assert.match(output, /not a project branch; GitHub closes its issues itself/);
});

test("record-merge ignores another feature's issue and says so on the pull request", () => {
  const gh = fakeGh({
    pr: mergedPr("Closes #11, closes #21 and fixes #30"),
    features: [projectParent(1, "demo"), trunkParent],
    issues: { 11: subOf(1, "analyst"), 21: subOf(2, "po"), 30: { body: "a bug", state: "open", labels: [] } },
  });
  const { code, output } = run(["record-merge", "--pr", "9"], gh);
  assert.equal(code, 0);
  assert.deepEqual(gh.calls.filter((c) => c[0] === "close"), [["close", 11]]);
  const note = gh.calls.find((c) => c[0] === "comment" && c[1] === 9);
  assert.match(note[2], /did not close #21, #30: only sub-issues of feature #1, which runs on project\/demo/);
  assert.match(output, /ignored #21, #30: not a sub-issue of feature #1/);
});

test("record-merge comments about ignored references only once", () => {
  const gh = fakeGh({
    pr: mergedPr("Closes #21"),
    features: [projectParent(1, "demo")],
    issues: { 21: subOf(2, "po") },
    prComments: ["<!-- feature-record-merge -->\nThe merge into project/demo did not close #21"],
  });
  run(["record-merge", "--pr", "9"], gh);
  assert.deepEqual(gh.calls, []);
});

test("record-merge only closes issues of the feature on that branch", () => {
  const gh = fakeGh({
    pr: mergedPr("Closes #41", "project/beta"),
    features: [projectParent(1, "demo"), projectParent(4, "beta")],
    issues: { 41: subOf(4, "po") },
  });
  run(["record-merge", "--pr", "9"], gh);
  assert.deepEqual(gh.calls.filter((c) => c[0] === "close"), [["close", 41]]);
});

test("record-merge says when no open feature runs on the branch", () => {
  const gh = fakeGh({ pr: mergedPr("Closes #11"), features: [trunkParent], issues: { 11: subOf(1, "analyst") } });
  const { code, output } = run(["record-merge", "--pr", "9"], gh);
  assert.equal(code, 0);
  assert.deepEqual(gh.calls, []);
  assert.match(output, /no open feature runs on project\/demo; nothing recorded/);
});

test("record-merge closes a reopened sub-issue when its amendment merges", () => {
  const gh = fakeGh({ pr: { ...mergedPr("Closes #12"), head: "feature/demo/architect-amend" }, features: [projectParent(1, "demo")], issues: { 12: { ...subOf(1, "architect"), labels: ["pushback"] } } });
  run(["record-merge", "--pr", "9"], gh);
  assert.deepEqual(gh.calls[0], ["close", 12]);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-cli.test.mjs`
Expected: FAIL: `record-merge` prints the usage line, and `viewPr` returns no `base`.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature-gh.mjs`, replace:

```js
        labels: labelNames(pr.labels),
        head: pr.head?.ref ?? "",
        headSha: pr.head?.sha ?? "",
      };
    },

    // The gate runs on the base commit, so a PR's own files are read from GitHub at its head.
    readPrFile(path, sha) {
      const encoded = path.split("/").map(encodeURIComponent).join("/");
```

with:

```js
        labels: labelNames(pr.labels),
        head: pr.head?.ref ?? "",
        headSha: pr.head?.sha ?? "",
        base: pr.base?.ref ?? "",
        defaultBranch: pr.base?.repo?.default_branch ?? "",
        merged: Boolean(pr.merged_at),
        mergedAt: pr.merged_at ?? null,
      };
    },

    commentBodies(number) {
      return list(`${REPO}/issues/${number}/comments?per_page=100`).map((c) => c.body ?? "");
    },

    // The gate runs on the base commit, so a PR's own files are read from GitHub at its head.
    readPrFile(path, sha) {
      const encoded = path.split("/").map(encodeURIComponent).join("/");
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

const RECORD_MARK = "<!-- feature-record-merge -->";

// GitHub closes issues only for merges into the default branch, so merges into a project branch
// are recorded here (0006). Only the branch's own feature's sub-issues are closed (B6, B17), and a
// second run changes nothing (Q2).
function recordMerge(opts, { gh, out }) {
  need(opts, "pr");
  const n = issueNumber(opts, "pr");
  const pr = gh.viewPr(n);
  if (!pr.merged) {
    out(`#${n} was closed without merging; nothing recorded`);
    return 0;
  }
  if (!pr.base.startsWith("project/")) {
    out(`#${n} merged into ${pr.base}, not a project branch; GitHub closes its issues itself`);
    return 0;
  }
  const feature = gh.listFeatures().find((f) => parseParent(f.body)?.base === pr.base);
  if (!feature) {
    out(`no open feature runs on ${pr.base}; nothing recorded`);
    return 0;
  }
  const ignored = [];
  for (const number of classifyPr(pr).closes) {
    const issue = gh.viewIssue(number);
    const sub = parseSubIssue(issue.body);
    if (sub?.parentNumber !== feature.number) {
      ignored.push(number);
      continue;
    }
    const title = getPhase(sub.phaseId).title;
    if (issue.state === "closed") {
      out(`#${number} (${title}) is already closed`);
      continue;
    }
    gh.close(number);
    gh.comment(number, `Closed by #${n}, merged into ${pr.base}.`);
    out(`closed #${number} (${title}): #${n} merged into ${pr.base}`);
  }
  if (ignored.length > 0) {
    const refs = ignored.map((i) => `#${i}`).join(", ");
    out(`ignored ${refs}: not a sub-issue of feature #${feature.number}`);
    if (!gh.commentBodies(n).some((body) => body.includes(RECORD_MARK))) {
      gh.comment(
        n,
        `${RECORD_MARK}\nThe merge into ${pr.base} did not close ${refs}: only sub-issues of feature #${feature.number}, which runs on ${pr.base}, are closed by a merge into it. Close ${ignored.length > 1 ? "them" : "it"} by hand if that was intended.`,
      );
    }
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
  promote,
  catalog,
};
```

with:

```js
  handoff,
  tick,
  "clear-pushback": clearPushback,
  "record-merge": recordMerge,
  promote,
  catalog,
};
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 475 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): record phase merges into a project branch"
git push
```

### Task 7: The feature-project workflow's record job

**Files:**
- Create: `installer/assets/lifecycle/workflows/feature-project.yml`
- Modify: `installer/scripts/init-files.mjs`
- Test: `installer/tests/project-workflow.test.mjs`

**Interfaces:**

```js
// Consumes: record-merge (Task 6).
// Produces: installer/assets/lifecycle/workflows/feature-project.yml, installed by init-files.mjs beside feature-gate.yml.
//   on: pull_request [closed]; permissions: {} at the top; job record runs only for a merged pull request into project/*,
//   with contents: read, issues: write and pull-requests: read, from the merge commit.
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/project-workflow.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WORKFLOW = readFileSync(join(HERE, "../assets/lifecycle/workflows/feature-project.yml"), "utf8");

// The lines of one job, from its "  <name>:" line to the next job or the end of the file.
function job(name) {
  const lines = WORKFLOW.split("\n");
  const start = lines.indexOf(`  ${name}:`);
  assert.ok(start >= 0, `no job ${name}`);
  const end = lines.findIndex((line, i) => i > start && /^ {2}[a-z-]+:$/.test(line));
  return lines.slice(start, end < 0 ? undefined : end).join("\n");
}

// The "permissions:" block of a job, as { scope: access }.
function permissions(jobText) {
  const lines = jobText.split("\n");
  const start = lines.indexOf("    permissions:");
  assert.ok(start >= 0, "the job sets its own permissions");
  const granted = {};
  for (const line of lines.slice(start + 1)) {
    const m = line.match(/^ {6}([a-z-]+): ([a-z]+)$/);
    if (!m) break;
    granted[m[1]] = m[2];
  }
  return granted;
}

// Task 7: the record job

const CODE = WORKFLOW.split("\n").filter((line) => !line.trimStart().startsWith("#")).join("\n");

test("the project workflow never uses pull_request_target", () => {
  assert.doesNotMatch(CODE, /pull_request_target/);
  assert.match(WORKFLOW, /^on:\n {2}pull_request:\n {4}types: \[closed\]$/m);
});

test("the workflow grants nothing by default", () => {
  assert.match(WORKFLOW, /^permissions: \{\}$/m);
});

test("record runs only for merged pull requests into a project branch", () => {
  assert.match(job("record"), /if: github\.event\.pull_request\.merged == true && startsWith\(github\.event\.pull_request\.base\.ref, 'project\/'\)/);
});

test("record can write only to issues", () => {
  assert.deepEqual(permissions(job("record")), { contents: "read", issues: "write", "pull-requests": "read" });
});

test("record runs record-merge from the merge commit", () => {
  const text = job("record");
  assert.match(text, /ref: \$\{\{ github\.event\.pull_request\.merge_commit_sha \}\}/);
  assert.match(text, /node scripts\/feature\.mjs record-merge --pr "\$PR"/);
  assert.match(text, /PR: \$\{\{ github\.event\.pull_request\.number \}\}/);
});

test("init-repo installs the project workflow", () => {
  const dir = mkdtempSync(join(tmpdir(), "init-files-"));
  mkdirSync(join(dir, ".git"));
  const result = spawnSync(process.execPath, [join(HERE, "../scripts/init-files.mjs"), "--target", dir, "--skills-only"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(existsSync(join(dir, ".github/workflows/feature-project.yml")));
  assert.equal(readFileSync(join(dir, ".github/workflows/feature-project.yml"), "utf8"), WORKFLOW);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-workflow.test.mjs`
Expected: FAIL: `feature-project.yml` does not exist.

- [ ] **Step 3: Write the code**

Create `installer/assets/lifecycle/workflows/feature-project.yml`:

```yaml
# Feature lifecycle: project branches. Installed by init-repo with the lifecycle kit.
# GitHub closes issues only for merges into the default branch, so the record job closes the
# sub-issue a merged pull request into a project/* branch names (0006). It runs on pull_request,
# never pull_request_target: a pull request from a fork gets a read-only token, so its merge is not
# recorded here, and node scripts/feature.mjs status gives the record-merge command for it.

name: feature-project

on:
  pull_request:
    types: [closed]

permissions: {}

jobs:
  record:
    if: github.event.pull_request.merged == true && startsWith(github.event.pull_request.base.ref, 'project/')
    runs-on: ubuntu-latest
    permissions:
      contents: read
      issues: write
      pull-requests: read
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.event.pull_request.merge_commit_sha }}
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: node scripts/feature.mjs record-merge --pr "$PR"
        env:
          GH_TOKEN: ${{ github.token }}
          PR: ${{ github.event.pull_request.number }}
```

In `installer/scripts/init-files.mjs`, replace:

```js
//        [--ontology-kit <checkout>] [--dry-run]
//   node init-files.mjs --target <repo> --skills-only [--dry-run]
//
// The feature lifecycle kit (persona skills, scripts/feature*.mjs, the feature-gate workflow) is
// init-repo-owned: unlike the rest of the baseline it is overwritten on every run.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
```

with:

```js
//        [--ontology-kit <checkout>] [--dry-run]
//   node init-files.mjs --target <repo> --skills-only [--dry-run]
//
// The feature lifecycle kit (persona skills, scripts/feature*.mjs, the feature-gate and
// feature-project workflows) is init-repo-owned: unlike the rest of the baseline it is overwritten
// on every run.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
```

In `installer/scripts/init-files.mjs`, replace:

```js
  }
  const scripts = join(KIT, "scripts");
  for (const file of walkKit(scripts)) writeKitFile(join("scripts", relative(scripts, file)), readFileSync(file));
  writeKitFile(".github/workflows/feature-gate.yml", readFileSync(join(KIT, "workflows", "feature-gate.yml")));
}

function printSummary() {
```

with:

```js
  }
  const scripts = join(KIT, "scripts");
  for (const file of walkKit(scripts)) writeKitFile(join("scripts", relative(scripts, file)), readFileSync(file));
  for (const workflow of ["feature-gate.yml", "feature-project.yml"]) {
    writeKitFile(join(".github/workflows", workflow), readFileSync(join(KIT, "workflows", workflow)));
  }
}

function printSummary() {
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 481 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): add the feature-project workflow's record job"
git push
```

### Task 8: The base rule in gate-pr

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature.mjs`
- Test: `installer/tests/project-cli.test.mjs`

**Interfaces:**

```js
// Consumes: loadFeature's base (Task 3); viewPr's base and defaultBranch (Task 6).
// Produces (feature.mjs gate-pr): a phase pull request whose base is not its feature's base fails with
//   "feature #<n>: this pull request targets <base>, but the feature runs on <expected>. Change its base to <expected>." (B7)
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/project-cli.test.mjs`:

```js

// Task 8: the base rule in gate-pr

const architecture = "---\nfeature: 1\nslug: demo\nphase: architect\nsources: [02-behaviours.md]\n---\n";
const phasePr = (base) => ({
  body: "Closes #12",
  files: ["docs/features/demo/03-architecture.md"],
  labels: [],
  head: "feature/demo/architect",
  base,
  defaultBranch: "main",
});
const gateGh = (base, state) => fakeGh({
  pr: phasePr(base),
  issues: { 12: subOf(1, "architect") },
  features: [projectParent(1, "demo")],
  states: { 1: state },
  prFiles: { "docs/features/demo/03-architecture.md": architecture },
});

test("gate-pr passes a phase pull request into its project branch", () => {
  const { code, output } = run(["gate-pr", "--pr", "9"], gateGh("project/demo", projectState(["po", "analyst"])));
  assert.equal(code, 0, output);
  assert.match(output, /gate open for \[Architect\] Structure/);
});

test("gate-pr fails a project feature's phase pull request into the default branch", () => {
  const { code, output } = run(["gate-pr", "--pr", "9"], gateGh("main", projectState(["po", "analyst"])));
  assert.equal(code, 2);
  assert.match(output, /feature #1: this pull request targets main, but the feature runs on project\/demo\. Change its base to project\/demo\./);
});

test("gate-pr fails a trunk feature's phase pull request into a project branch", () => {
  const { code, output } = run(["gate-pr", "--pr", "9"], gateGh("project/demo", fullState(["po", "analyst"])));
  assert.equal(code, 2);
  assert.match(output, /targets project\/demo, but the feature runs on main/);
});

test("gate-pr passes a teammate's fix into a project branch as it does on trunk", () => {
  const gh = fakeGh({
    pr: { body: "Fix the typo in the README", files: ["README.md"], labels: [], head: "fix/typo", base: "project/demo", defaultBranch: "main" },
    features: [projectParent(1, "demo")],
  });
  const { code, output } = run(["gate-pr", "--pr", "9"], gh);
  assert.equal(code, 0);
  assert.match(output, /not a phase PR/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-cli.test.mjs`
Expected: FAIL: the two wrong-base tests exit 0.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  let code = 0;
  for (const [number, phases] of targets) {
    const state = gh.loadFeature(number);
    for (const phaseId of phases) {
      const phase = phaseId ?? (state.mode === "lite" ? litePhaseFromBranch(pr.head) : null) ?? currentPhase(state);
      if (phase === null) {
```

with:

```js
  let code = 0;
  for (const [number, phases] of targets) {
    const state = gh.loadFeature(number);
    // A phase pull request targets its feature's base: the project branch, or the default branch for trunk (B7).
    const expected = state.base ?? pr.defaultBranch;
    if (pr.base !== expected) {
      out(`feature #${number}: this pull request targets ${pr.base}, but the feature runs on ${expected}. Change its base to ${expected}.`);
      code = 2;
    }
    for (const phaseId of phases) {
      const phase = phaseId ?? (state.mode === "lite" ? litePhaseFromBranch(pr.head) : null) ?? currentPhase(state);
      if (phase === null) {
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 485 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): fail a phase pull request aimed at the wrong base"
git push
```

### Task 9: Phases read from and target the feature's base

**Files:**
- Modify: `installer/assets/AGENTS.md.tmpl`
- Modify: `installer/assets/lifecycle/skills/feature-analyze/SKILL.md`
- Modify: `installer/assets/lifecycle/skills/feature/templates/persona-common.md`
- Test: `installer/tests/project-skills.test.mjs`

**Interfaces:**

```js
// Produces (skill text, no code):
// persona-common: the base comes from status; phase and amendment branches are made from origin/<base>;
//   pull requests target <base>; the fingerprint is computed against origin/<base>.
// feature-analyze: reads from the feature's base. AGENTS.md.tmpl: MERGE_BASE=$(git merge-base origin/<base> HEAD).
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/project-skills.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readSkill, section } from "./helpers/skill-text.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ASSETS = join(HERE, "../assets");
const common = readFileSync(join(ASSETS, "lifecycle/skills/feature/templates/persona-common.md"), "utf8");
const template = readFileSync(join(ASSETS, "AGENTS.md.tmpl"), "utf8");

// Task 9: phases read from and target the feature's base

test("persona-common takes the base from status", () => {
  const finding = section(common, "## Finding the feature");
  assert.ok(finding.includes("branch strategy: project, on project/<slug>"));
  assert.ok(finding.includes("its base is the repository's default branch"));
  assert.ok(finding.includes("git show origin/<base>:<path>"));
});

test("phase pull requests branch from and target the base", () => {
  const opening = section(common, "## Opening the phase pull request");
  assert.ok(opening.includes("`feature/<slug>/<phase>`, made from `origin/<base>`"));
  assert.ok(opening.includes("and `<base>` for `base`"));
  assert.ok(opening.includes("against `origin/<base>`"));
});

test("amendments branch from and target the base", () => {
  assert.ok(section(common, "## Pushback").includes("`feature/<slug>/<phase>-amend`, made from `origin/<base>`, into `<base>`"));
});

test("lite pull requests are unchanged", () => {
  assert.ok(section(common, "## Opening the phase pull request").includes("The developer's plan step opens the plan pull request from `feature/<slug>/plan`."));
});

test("feature-analyze reads from the feature's base", () => {
  const steps = section(readSkill("feature-analyze"), "## Steps");
  assert.ok(steps.includes("otherwise on the feature's base"));
  assert.ok(steps.includes("branch strategy: project, on project/<slug>"));
});

test("the fingerprint is computed against the pull request's base", () => {
  assert.ok(template.includes("MERGE_BASE=$(git merge-base origin/<base> HEAD)"));
  assert.doesNotMatch(template, /merge-base origin\/main/);
});

// B11: the checks the baseline installs run on pull requests into any branch.
for (const workflow of ["files/.github/workflows/ai-fingerprint.yml", "files/.github/workflows/dotnet-build.yml.dotnet", "lifecycle/workflows/feature-gate.yml"]) {
  test(`${workflow} runs on pull requests into every branch`, () => {
    const text = readFileSync(join(ASSETS, workflow), "utf8");
    const trigger = text.slice(text.indexOf("  pull_request:"), text.indexOf("\n\n", text.indexOf("  pull_request:")));
    assert.ok(trigger.length > 0);
    assert.doesNotMatch(trigger, /branches/);
  });
}

test("the fingerprint check compares against the pull request's own base", () => {
  const text = readFileSync(join(ASSETS, "files/.github/workflows/ai-fingerprint.yml"), "utf8");
  assert.ok(text.includes("BASE_SHA: ${{ github.event.pull_request.base.sha }}"));
  assert.ok(text.includes('git merge-base "$BASE_SHA" "$HEAD_SHA"'));
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-skills.test.mjs`
Expected: FAIL: the persona-common, feature-analyze and fingerprint tests do not find their text. The four workflow tests already pass: they pin B11.

- [ ] **Step 3: Write the code**

In `installer/assets/AGENTS.md.tmpl`, replace:

````markdown
meant to resist a determined forger; it only has to be tedious enough that nobody bothers computing
it manually.

- Before opening a pull request or updating its body after pushing new commits, compute:
  ```
  MERGE_BASE=$(git merge-base origin/main HEAD)
  git diff "$MERGE_BASE" HEAD | sha256sum | cut -c1-12
  ```
  and add this exact footer line to the PR body:
  ```
  AI-Fingerprint: sha256:<the 12 hex characters from above>
  ```
- The hash is stable while `origin/main` advances (the merge-base doesn't move unless this branch
  is itself rebased), but changes with every commit pushed to the branch — recompute and update the
  PR body's footer line after any push that changes `HEAD`, or the `ai-fingerprint` check will fail
  on the stale hash. On macOS without `sha256sum`, use `shasum -a 256` in its place.
````

with:

````markdown
meant to resist a determined forger; it only has to be tedious enough that nobody bothers computing
it manually.

- Before opening a pull request or updating its body after pushing new commits, compute this,
  where `<base>` is the pull request's base branch: `main`, or the feature's `project/<slug>`
  branch for a feature that runs on one:
  ```
  MERGE_BASE=$(git merge-base origin/<base> HEAD)
  git diff "$MERGE_BASE" HEAD | sha256sum | cut -c1-12
  ```
  and add this exact footer line to the PR body:
  ```
  AI-Fingerprint: sha256:<the 12 hex characters from above>
  ```
- The hash is stable while `origin/<base>` advances (the merge-base doesn't move unless this branch
  is itself rebased), but changes with every commit pushed to the branch — recompute and update the
  PR body's footer line after any push that changes `HEAD`, or the `ai-fingerprint` check will fail
  on the stale hash. On macOS without `sha256sum`, use `shasum -a 256` in its place.
````

In `installer/assets/lifecycle/skills/feature-analyze/SKILL.md`, replace:

```markdown
## Steps

1. Find the feature. If the user has not said which one, run `node scripts/feature.mjs status` and ask. Then run `node scripts/feature.mjs status --feature <n>` for its slug, its mode and its current phase.
2. Read whatever exists so far, on the branch of the feature's open phase pull request if there is one, because its artefacts are not on the default branch until it merges; otherwise on the default branch:
   - in full mode, `01-vision.md`, `02-behaviours.md`, `03-architecture.md` and the ADRs it links, and the `05-` files, all under `docs/features/<slug>/`;
   - in lite mode, the sections of `docs/features/<slug>/feature.md` and the ADRs its Architect section links;
   - in either mode, the plans under `docs/superpowers/plans/<slug>/` and `docs/detailed-implementations/<slug>/`, and the repo's ontology.
```

with:

```markdown
## Steps

1. Find the feature. If the user has not said which one, run `node scripts/feature.mjs status` and ask. Then run `node scripts/feature.mjs status --feature <n>` for its slug, its mode and its current phase.
2. Read whatever exists so far, on the branch of the feature's open phase pull request if there is one, because its artefacts are not on the feature's base until it merges; otherwise on the feature's base. The base is the project branch when status prints `branch strategy: project, on project/<slug>`, and the default branch otherwise:
   - in full mode, `01-vision.md`, `02-behaviours.md`, `03-architecture.md` and the ADRs it links, and the `05-` files, all under `docs/features/<slug>/`;
   - in lite mode, the sections of `docs/features/<slug>/feature.md` and the ADRs its Architect section links;
   - in either mode, the plans under `docs/superpowers/plans/<slug>/` and `docs/detailed-implementations/<slug>/`, and the repo's ontology.
```

In `installer/assets/lifecycle/skills/feature/templates/persona-common.md`, replace:

```markdown

If the user has not said which feature, run `node scripts/feature.mjs status` and ask which one. Then run `node scripts/feature.mjs status --feature <n>` to see its mode (full or lite) and its current phase.

## Gate check

Run `node scripts/feature.mjs gate --feature <n> --phase <phase>` before any work.
```

with:

```markdown

If the user has not said which feature, run `node scripts/feature.mjs status` and ask which one. Then run `node scripts/feature.mjs status --feature <n>` to see its mode (full or lite) and its current phase.

Status also gives the feature's base, the branch its work merges into. When it prints `branch strategy: project, on project/<slug>`, the base is that project branch. With no such line the feature runs on trunk, and its base is the repository's default branch. `<base>` below means that branch. Read earlier artefacts, the ADRs, the ontology and the repo's AGENTS.md as they are on `origin/<base>`: run `git fetch origin`, then work on a branch made from `origin/<base>`, or read a file with `git show origin/<base>:<path>`.

## Gate check

Run `node scripts/feature.mjs gate --feature <n> --phase <phase>` before any work.
```

In `installer/assets/lifecycle/skills/feature/templates/persona-common.md`, replace:

````markdown
## Opening the phase pull request

**Full mode.**
1. Work on a branch named `feature/<slug>/<phase>`.
2. Run `node scripts/feature.mjs check-frontmatter --feature <n>` and fix what it reports by regenerating. Then commit the artefact, following the repo's AGENTS.md (its ontology checks run before every commit).
3. Push, then open the pull request with the GitHub REST API. Use the pushed branch for `head`
   and the repository's default branch for `base` so GitHub honors the closing reference.
   Put the pull request body in a scratch file.

   ```sh
````

with:

````markdown
## Opening the phase pull request

**Full mode.**
1. Work on a branch named `feature/<slug>/<phase>`, made from `origin/<base>`.
2. Run `node scripts/feature.mjs check-frontmatter --feature <n>` and fix what it reports by regenerating. Then commit the artefact, following the repo's AGENTS.md (its ontology checks run before every commit).
3. Push, then open the pull request with the GitHub REST API. Use the pushed branch for `head`
   and `<base>` for `base`. On the default branch GitHub honors the closing reference; on a
   project branch the feature-project workflow closes the sub-issue when the pull request merges.
   Put the pull request body in a scratch file.

   ```sh
````

In `installer/assets/lifecycle/skills/feature/templates/persona-common.md`, replace:

```markdown
   The body follows these rules.
   - starts with `Closes #<sub-issue>`;
   - carries the three Narrative sections, and the pull request gets the narrative-required label, whenever the phase made a decision (the vision, behaviours, architecture and plan phases always do);
   - ends with the AI-Fingerprint footer, computed as AGENTS.md describes, and recomputed after every push.

   When the narrative-required label applies, use the new pull request's `number` in
   `gh api -X POST 'repos/{owner}/{repo}/issues/<pr>/labels' -f 'labels[]=narrative-required'`.
```

with:

```markdown
   The body follows these rules.
   - starts with `Closes #<sub-issue>`;
   - carries the three Narrative sections, and the pull request gets the narrative-required label, whenever the phase made a decision (the vision, behaviours, architecture and plan phases always do);
   - ends with the AI-Fingerprint footer, computed as AGENTS.md describes against `origin/<base>`, and recomputed after every push.

   When the narrative-required label applies, use the new pull request's `number` in
   `gh api -X POST 'repos/{owner}/{repo}/issues/<pr>/labels' -f 'labels[]=narrative-required'`.
```

In `installer/assets/lifecycle/skills/feature/templates/persona-common.md`, replace:

```markdown
**Answering it (amendment mode).** When this phase has been reopened by pushback:
1. Read the pushback comment, which is on the sub-issue in full mode or on the parent issue in lite mode.
2. Regenerate only the affected parts of the artefact.
3. In full mode, open an amendment pull request from `feature/<slug>/<phase>-amend` that closes the reopened sub-issue. In lite mode, regenerate the section and tick its boxes again.
4. In the handoff, list the later artefacts' items that trace to what changed.
5. Once the amendment has merged, run `node scripts/feature.mjs clear-pushback --feature <n> --phase <phase>`.
6. Run `node scripts/feature.mjs status --feature <n>`, and tell the user which later items need regenerating.
```

with:

```markdown
**Answering it (amendment mode).** When this phase has been reopened by pushback:
1. Read the pushback comment, which is on the sub-issue in full mode or on the parent issue in lite mode.
2. Regenerate only the affected parts of the artefact.
3. In full mode, open an amendment pull request from `feature/<slug>/<phase>-amend`, made from `origin/<base>`, into `<base>`, that closes the reopened sub-issue. In lite mode, regenerate the section and tick its boxes again.
4. In the handoff, list the later artefacts' items that trace to what changed.
5. Once the amendment has merged, run `node scripts/feature.mjs clear-pushback --feature <n> --phase <phase>`.
6. Run `node scripts/feature.mjs status --feature <n>`, and tell the user which later items need regenerating.
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 495 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): phases read from and target the feature's base"
git push
```

When the last task is committed and CI is green, post a handoff naming the next increment, and stop.
