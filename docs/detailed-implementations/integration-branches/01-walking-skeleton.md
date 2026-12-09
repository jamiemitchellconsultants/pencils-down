# 01 — Walking skeleton: a protected project branch (Tasks 1–5)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment records how trunk features behave today, before anything changes, and then lets a feature start on its own protected `ProjectBranch`. It delivers B1, B2, B14, B30, B31, B32 and B33, and its tasks respect Q1, Q6 and Q7. It depends on nothing. When it is done, `start --project` creates `project/<slug>` and records it in the parent marker, `status` shows it, init-repo's settings script protects every project branch with one ruleset, and every trunk command behaves byte for byte as before. Task 4 also builds `start`'s refusals for lite features and unprotected repositories, because `start` is not safe without them; B21 and B34 are completed, and counted, in increment 04.

### Task 1: Record trunk behaviour before anything changes

**Files:**
- Test: `installer/tests/fixtures/trunk-golden.json` (generated in Step 2)
- Test: `installer/tests/helpers/record-trunk.mjs`
- Test: `installer/tests/helpers/trunk-scenarios.mjs`
- Test: `installer/tests/trunk-regression.test.mjs`

**Interfaces:**

```js
// Produces (installer/tests/helpers/trunk-scenarios.mjs):
export const SCENARIOS; // { [name]: { argv: string[], gh: fakeGh options, files?: { [name]: text } } }, one per trunk command
export function runScenario(scenario) {} // -> { code, output, calls }, calls = every fake gh method call, reads included, in order
export function runAll() {} // -> { [name]: runScenario(SCENARIOS[name]) }
// Produces (installer/tests/helpers/record-trunk.mjs): writes installer/tests/fixtures/trunk-golden.json from runAll().
// installer/tests/fixtures/trunk-golden.json is the "before" of Q1. It is generated once, here, and never regenerated.
```

- [ ] **Step 1: Write the recorder and the test**

Create `installer/tests/helpers/record-trunk.mjs`:

```js
// Records how trunk features behave today, into fixtures/trunk-golden.json. Run it once, before
// any integration-branches change, and never again: the golden file is the "before" of Q1.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runAll } from "./trunk-scenarios.mjs";

const file = join(dirname(fileURLToPath(import.meta.url)), "../fixtures/trunk-golden.json");
writeFileSync(file, `${JSON.stringify(runAll(), null, 2)}\n`);
console.log(`wrote ${file}`);
```

Create `installer/tests/helpers/trunk-scenarios.mjs`:

```js
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderParentBody, renderSubIssueBody } from "../../assets/lifecycle/scripts/feature-lib.mjs";
import { fullState } from "./fixtures.mjs";
import { fakeGh, run, tempDir } from "./fake-gh.mjs";

// Wraps a fake gh so every method call, reads included, is recorded in order (Q1).
function recording(gh) {
  const log = [];
  const wrapped = {};
  for (const [name, value] of Object.entries(gh)) {
    wrapped[name] = typeof value === "function"
      ? (...args) => {
          log.push([name, ...args]);
          return value(...args);
        }
      : value;
  }
  return { gh: wrapped, log };
}

const trunkParent = { number: 1, title: "Feature: Demo", body: renderParentBody({ name: "Demo", slug: "demo", mode: "full" }) };
const sub = (phaseId) => ({ number: 0, title: "", body: renderSubIssueBody({ phaseId, parentNumber: 1 }), state: "open", labels: [] });
const architecture = "---\nfeature: 1\nslug: demo\nphase: architect\nsources: [02-behaviours.md]\n---\n";

// Each scenario is a trunk feature command, as it ran before integration branches existed.
export const SCENARIOS = {
  "start full": { argv: ["start", "--name", "Demo", "--owner", "jamie"], gh: {} },
  "start lite": { argv: ["start", "--name", "Small Fix", "--lite"], gh: {} },
  "status list": { argv: ["status"], gh: { features: [trunkParent] } },
  "status current": {
    argv: ["status", "--feature", "1"],
    gh: { states: { 1: fullState(["po"]) }, linkedPrs: { 11: [{ number: 7, state: "open" }] } },
  },
  "status done": { argv: ["status", "--feature", "1"], gh: { states: { 1: fullState(["po", "analyst", "architect", "dev-plan", "dev-build", "user"]) } } },
  "gate closed": { argv: ["gate", "--feature", "1", "--phase", "architect"], gh: { states: { 1: fullState(["po"]) } } },
  "gate open": { argv: ["gate", "--feature", "1", "--phase", "analyst"], gh: { states: { 1: fullState(["po"]) } } },
  tick: {
    argv: ["tick", "--feature", "1", "--phase", "analyst", "--text", "each behaviour is a Given/When/Then scenario"],
    gh: { states: { 1: fullState(["po"]) } },
  },
  handoff: { argv: ["handoff", "--feature", "1", "--body-file", "body.md"], gh: {}, files: { "body.md": "handoff text" } },
  pushback: {
    argv: ["pushback", "--feature", "1", "--from", "architect", "--to", "analyst", "--body-file", "body.md"],
    gh: { states: { 1: fullState(["po", "analyst"]) } },
    files: { "body.md": "pushback text" },
  },
  "clear-pushback": { argv: ["clear-pushback", "--feature", "1", "--phase", "analyst"], gh: { states: { 1: fullState(["po"]) } } },
  "gate-pr not a phase": { argv: ["gate-pr", "--pr", "9"], gh: { pr: { body: "See #3", files: ["README.md"], labels: [] } } },
  "gate-pr open": {
    argv: ["gate-pr", "--pr", "9"],
    gh: {
      pr: { body: "Closes #12", files: ["docs/features/demo/03-architecture.md"], labels: [], head: "feature/demo/architect" },
      issues: { 12: sub("architect") },
      features: [trunkParent],
      states: { 1: fullState(["po", "analyst"]) },
      prFiles: { "docs/features/demo/03-architecture.md": architecture },
    },
  },
  "gate-pr closed": {
    argv: ["gate-pr", "--pr", "9"],
    gh: { pr: { body: "Closes #12", files: [], labels: [], head: "feature/demo/architect" }, issues: { 12: sub("architect") }, states: { 1: fullState(["po"]) } },
  },
};

export function runScenario({ argv, gh: options, files = {} }) {
  const cwd = tempDir();
  for (const [name, text] of Object.entries(files)) writeFileSync(join(cwd, name), text);
  const { gh, log } = recording(fakeGh(options));
  const { code, output } = run(argv, gh, cwd);
  return { code, output, calls: JSON.parse(JSON.stringify(log)) };
}

export function runAll() {
  return Object.fromEntries(Object.entries(SCENARIOS).map(([name, scenario]) => [name, runScenario(scenario)]));
}
```

Create `installer/tests/trunk-regression.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SCENARIOS, runScenario } from "./helpers/trunk-scenarios.mjs";

const GOLDEN = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fixtures/trunk-golden.json"), "utf8"));

test("the golden file covers every trunk scenario", () => {
  assert.deepEqual(Object.keys(GOLDEN).sort(), Object.keys(SCENARIOS).sort());
});

for (const [name, scenario] of Object.entries(SCENARIOS)) {
  test(`trunk ${name} is unchanged`, () => {
    assert.deepEqual(runScenario(scenario), GOLDEN[name]);
  });
}
```

- [ ] **Step 2: Record the golden file, before any other change**

Run: `node installer/tests/helpers/record-trunk.mjs`
Expected: `wrote …/installer/tests/fixtures/trunk-golden.json`. The file has 14 top-level keys, one per scenario. Never run this script again: the later tasks must leave every trunk scenario exactly as recorded here.

- [ ] **Step 3: Run the test to verify it passes**

Run: `node --test installer/tests/trunk-regression.test.mjs`
Expected: PASS, 15 tests.

- [ ] **Step 4: Commit and push**

```
git add -A
git commit -m "test(lifecycle): record trunk feature behaviour before integration branches"
git push
```

### Task 2: The parent marker's base

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-lib.mjs`
- Test: `installer/tests/project-lib.test.mjs`

**Interfaces:**

```js
// Produces (feature-lib.mjs):
export function projectBranchFor(slug) {} // -> "project/<slug>"
export function renderParentBody({ name, slug, mode, owner, base }) {} // base is optional; with none the marker is unchanged
export function parseParent(body) {} // -> { slug, mode } for trunk, { slug, mode, base } for a project feature, or null
export function setParentBase(body, base) {} // -> body with base=<base> added to the marker
// setParentMode(body, mode) now keeps the base. Only bases matching project/<slug> are read (0005).
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/project-lib.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseParent,
  projectBranchFor,
  renderParentBody,
  setParentBase,
  setParentMode,
} from "../assets/lifecycle/scripts/feature-lib.mjs";

// Task 2: the parent marker's base

test("a trunk marker reads as it did before", () => {
  const body = renderParentBody({ name: "Demo", slug: "demo", mode: "full" });
  assert.ok(body.startsWith("<!-- feature: slug=demo mode=full -->\n"));
  assert.deepEqual(parseParent(body), { slug: "demo", mode: "full" });
});

test("a project marker carries the base", () => {
  const body = renderParentBody({ name: "Demo", slug: "demo", mode: "full", base: "project/demo" });
  assert.ok(body.startsWith("<!-- feature: slug=demo mode=full base=project/demo -->\n"));
  assert.deepEqual(parseParent(body), { slug: "demo", mode: "full", base: "project/demo" });
});

test("a base outside project/ is not a feature marker", () => {
  assert.equal(parseParent("<!-- feature: slug=demo mode=full base=main -->"), null);
});

test("the project branch is project/<slug>", () => {
  assert.equal(projectBranchFor("booking-reminders"), "project/booking-reminders");
});

test("setParentBase adds the base and keeps the rest of the body", () => {
  const body = renderParentBody({ name: "Demo", slug: "demo", mode: "full", owner: "jamie" });
  const moved = setParentBase(body, "project/demo");
  assert.deepEqual(parseParent(moved), { slug: "demo", mode: "full", base: "project/demo" });
  assert.equal(moved.replace(" base=project/demo", ""), body);
});

test("setParentMode keeps the base", () => {
  const body = renderParentBody({ name: "Demo", slug: "demo", mode: "lite", base: "project/demo" });
  assert.deepEqual(parseParent(setParentMode(body, "full")), { slug: "demo", mode: "full", base: "project/demo" });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-lib.test.mjs`
Expected: FAIL: `projectBranchFor` and `setParentBase` are not exported, and the marker has no base.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature-lib.mjs`, replace:

```js
  ],
};

const PARENT_MARKER = /<!--\s*feature:\s*slug=([a-z0-9-]+)\s+mode=(full|lite)\s*-->/;
const PHASE_MARKER = /<!--\s*feature-phase:\s*([a-z-]+)\s*-->/;
const PHASE_OF = /Phase of #(\d+)\./;
const CHECKBOX = /^(\s*[-*+]\s+)\[([ xX])\]\s+(.*?)\s*$/;
```

with:

```js
  ],
};

const PARENT_MARKER = /<!--\s*feature:\s*slug=([a-z0-9-]+)\s+mode=(full|lite)(?:\s+base=(project\/[a-z0-9-]+))?\s*-->/;
const PHASE_MARKER = /<!--\s*feature-phase:\s*([a-z-]+)\s*-->/;
const PHASE_OF = /Phase of #(\d+)\./;
const CHECKBOX = /^(\s*[-*+]\s+)\[([ xX])\]\s+(.*?)\s*$/;
```

In `installer/assets/lifecycle/scripts/feature-lib.mjs`, replace:

```js
  });
}

export function renderParentBody({ name, slug, mode, owner }) {
  const lines = [`<!-- feature: slug=${slug} mode=${mode} -->`, "", `**Feature:** ${name}`];
  if (owner) lines.push(`**Owner:** ${owner}`);
  lines.push(`**Artefacts:** docs/features/${slug}/`, "");
  if (mode === "full") {
```

with:

```js
  });
}

// A trunk feature has no base, so its marker reads exactly as it did before project branches (0005).
const marker = (slug, mode, base) => `<!-- feature: slug=${slug} mode=${mode}${base ? ` base=${base}` : ""} -->`;

export function projectBranchFor(slug) {
  return `project/${slug}`;
}

export function renderParentBody({ name, slug, mode, owner, base }) {
  const lines = [marker(slug, mode, base), "", `**Feature:** ${name}`];
  if (owner) lines.push(`**Owner:** ${owner}`);
  lines.push(`**Artefacts:** docs/features/${slug}/`, "");
  if (mode === "full") {
```

In `installer/assets/lifecycle/scripts/feature-lib.mjs`, replace:

```js

export function parseParent(body) {
  const m = (body ?? "").match(PARENT_MARKER);
  return m ? { slug: m[1], mode: m[2] } : null;
}

export function setParentMode(body, mode) {
  return body.replace(PARENT_MARKER, (_, slug) => `<!-- feature: slug=${slug} mode=${mode} -->`);
}

export function renderSubIssueBody({ phaseId, parentNumber, mode = "full", ticked = new Set() }) {
```

with:

```js

export function parseParent(body) {
  const m = (body ?? "").match(PARENT_MARKER);
  if (!m) return null;
  return m[3] ? { slug: m[1], mode: m[2], base: m[3] } : { slug: m[1], mode: m[2] };
}

export function setParentMode(body, mode) {
  return body.replace(PARENT_MARKER, (_, slug, _mode, base) => marker(slug, mode, base));
}

export function setParentBase(body, base) {
  return body.replace(PARENT_MARKER, (_, slug, mode) => marker(slug, mode, base));
}

export function renderSubIssueBody({ phaseId, parentNumber, mode = "full", ticked = new Set() }) {
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 436 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): record a feature's base in its parent marker"
git push
```

### Task 3: Branches and the project ruleset in the GitHub adapter

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-gh.mjs`
- Modify: `installer/assets/lifecycle/scripts/feature-lib.mjs`
- Test: `installer/tests/feature-gh.test.mjs`
- Test: `installer/tests/project-gh.test.mjs`

**Interfaces:**

```js
// Consumes: parseParent's base (Task 2).
// Produces (feature-lib.mjs):
export const PROJECT_RULESET = "pencils-down project branches";
export const PROJECT_REF_PATTERN = "refs/heads/project/*";
// Produces (feature-gh.mjs, on the object makeGh returns):
defaultBranch() {} // -> "main" (GET repos/{owner}/{repo} --jq .default_branch)
branchExists(branch) {} // -> boolean, exact match through git/matching-refs
createBranch(branch, from) {} // POST git/refs at the head of from
projectRuleset() {} // -> { protected: true } | { protected: false, reason }; a GitHub refusal is a reason, not a throw (B34)
loadFeature(n) {} // a full project feature also carries base
```

- [ ] **Step 1: Write the failing test**

In `installer/tests/feature-gh.test.mjs`, replace:

```js
    ["user --jq .login", "alice\n"],
    [`POST ${REPO}/issues -f`, { number: 12 }],
    ["issues/2 --jq .id", "123\n"],
    ["issues/1/sub_issues --paginate", [[{ number: 2, body: renderSubIssueBody({ phaseId: "po", parentNumber: 1 }) }]]],
    ["issues/2/timeline?", [[]]],
    ["pulls/8/files?", [[]]],
```

with:

```js
    ["user --jq .login", "alice\n"],
    [`POST ${REPO}/issues -f`, { number: 12 }],
    ["issues/2 --jq .id", "123\n"],
    ["--jq .default_branch", "main\n"],
    ["git/matching-refs/", []],
    ["git/ref/heads/main --jq", "abc\n"],
    ["rulesets?per_page=100", [[{ id: 5, name: "pencils-down project branches" }]]],
    ["rulesets/5", { enforcement: "active", conditions: { ref_name: { include: ["refs/heads/project/*"] } } }],
    ["issues/1/sub_issues --paginate", [[{ number: 2, body: renderSubIssueBody({ phaseId: "po", parentNumber: 1 }) }]]],
    ["issues/2/timeline?", [[]]],
    ["pulls/8/files?", [[]]],
```

In `installer/tests/feature-gh.test.mjs`, replace:

```js
    addLabels: () => gh.addLabels(1, ["pushback"]),
    removeLabels: () => gh.removeLabels(1, ["feature", "absent"]),
    editBody: () => gh.editBody(1, "new"),
  };
  assert.deepEqual(Object.keys(operations).sort(), Object.keys(gh).sort());
  for (const [name, run] of Object.entries(operations)) {
```

with:

```js
    addLabels: () => gh.addLabels(1, ["pushback"]),
    removeLabels: () => gh.removeLabels(1, ["feature", "absent"]),
    editBody: () => gh.editBody(1, "new"),
    defaultBranch: () => gh.defaultBranch(),
    branchExists: () => gh.branchExists("project/demo"),
    createBranch: () => gh.createBranch("project/demo", "main"),
    projectRuleset: () => gh.projectRuleset(),
  };
  assert.deepEqual(Object.keys(operations).sort(), Object.keys(gh).sort());
  for (const [name, run] of Object.entries(operations)) {
```

In `installer/tests/feature-gh.test.mjs`, replace:

```js
    assert.ok(operationCalls.length > 0, name);
    for (const args of operationCalls) {
      assert.equal(args[0], "api", `gh ${args.join(" ")}`);
      assert.ok(args.some((arg) => arg === "user" || arg.startsWith(`${REPO}/`)), `gh ${args.join(" ")}`);
      assert.ok(!args.includes("graphql"), `gh ${args.join(" ")}`);
    }
  }
```

with:

```js
    assert.ok(operationCalls.length > 0, name);
    for (const args of operationCalls) {
      assert.equal(args[0], "api", `gh ${args.join(" ")}`);
      assert.ok(args.some((arg) => arg === "user" || arg === REPO || arg.startsWith(`${REPO}/`)), `gh ${args.join(" ")}`);
      assert.ok(!args.includes("graphql"), `gh ${args.join(" ")}`);
    }
  }
```

Create `installer/tests/project-gh.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeGh } from "../assets/lifecycle/scripts/feature-gh.mjs";
import { renderParentBody, renderSubIssueBody } from "../assets/lifecycle/scripts/feature-lib.mjs";

const REPO = "repos/{owner}/{repo}";

// responses: [[substring of the joined args, string, JSON-able value or Error], ...]; first match wins.
function scripted(responses) {
  const calls = [];
  const runner = (args) => {
    calls.push(args);
    const joined = args.join(" ");
    const hit = responses.find(([match]) => joined.includes(match));
    if (!hit) throw new Error(`unexpected gh ${joined}`);
    if (hit[1] instanceof Error) throw hit[1];
    return typeof hit[1] === "string" ? hit[1] : JSON.stringify(hit[1]);
  };
  return { calls, gh: makeGh(runner) };
}

const ACTIVE = { enforcement: "active", conditions: { ref_name: { include: ["refs/heads/project/*"], exclude: [] } } };
const listed = [[{ id: 5, name: "pencils-down project branches" }]];

// Task 3: branches and the ruleset

test("defaultBranch reads the repository's default branch", () => {
  const { gh, calls } = scripted([["--jq .default_branch", "trunk\n"]]);
  assert.equal(gh.defaultBranch(), "trunk");
  assert.deepEqual(calls, [["api", REPO, "--jq", ".default_branch"]]);
});

test("branchExists matches the exact branch only", () => {
  const { gh, calls } = scripted([["matching-refs", [{ ref: "refs/heads/project/demo-2" }]]]);
  assert.equal(gh.branchExists("project/demo"), false);
  assert.deepEqual(calls, [["api", `${REPO}/git/matching-refs/heads/project/demo`]]);
  const found = scripted([["matching-refs", [{ ref: "refs/heads/project/demo" }]]]);
  assert.equal(found.gh.branchExists("project/demo"), true);
});

test("createBranch points a new branch at the head of another", () => {
  const { gh, calls } = scripted([["git/ref/heads/main", "abc123\n"], ["POST", ""]]);
  gh.createBranch("project/demo", "main");
  assert.deepEqual(calls, [
    ["api", `${REPO}/git/ref/heads/main`, "--jq", ".object.sha"],
    ["api", "-X", "POST", `${REPO}/git/refs`, "-f", "ref=refs/heads/project/demo", "-f", "sha=abc123"],
  ]);
});

test("projectRuleset finds the active ruleset by name", () => {
  const { gh } = scripted([["rulesets?per_page=100", listed], ["rulesets/5", ACTIVE]]);
  assert.deepEqual(gh.projectRuleset(), { protected: true });
});

test("projectRuleset reports a missing ruleset", () => {
  const { gh } = scripted([["rulesets?per_page=100", [[{ id: 1, name: "other" }]]]]);
  const result = gh.projectRuleset();
  assert.equal(result.protected, false);
  assert.match(result.reason, /no "pencils-down project branches" ruleset/);
});

test("projectRuleset reports a ruleset that is not active", () => {
  const { gh } = scripted([["rulesets?per_page=100", listed], ["rulesets/5", { ...ACTIVE, enforcement: "evaluate" }]]);
  assert.match(gh.projectRuleset().reason, /evaluate, not active/);
});

test("projectRuleset reports a ruleset that does not cover project branches", () => {
  const { gh } = scripted([["rulesets?per_page=100", listed], ["rulesets/5", { ...ACTIVE, conditions: { ref_name: { include: ["refs/heads/main"] } } }]]);
  assert.match(gh.projectRuleset().reason, /does not cover refs\/heads\/project\/\*/);
});

test("projectRuleset turns GitHub's refusal into a reason", () => {
  const { gh } = scripted([["rulesets?per_page=100", new Error("HTTP 403: Upgrade to GitHub Pro")]]);
  const result = gh.projectRuleset();
  assert.equal(result.protected, false);
  assert.match(result.reason, /Upgrade to GitHub Pro/);
});

test("loadFeature returns a project feature's base", () => {
  const parent = { number: 1, body: renderParentBody({ name: "Demo", slug: "demo", mode: "full", base: "project/demo" }), state: "open", labels: [] };
  const { gh } = scripted([
    ["sub_issues", [[{ number: 2, state: "open", labels: [], body: renderSubIssueBody({ phaseId: "po", parentNumber: 1 }) }]]],
    ["issues/1", parent],
  ]);
  assert.equal(gh.loadFeature(1).base, "project/demo");
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-gh.test.mjs`
Expected: FAIL: `gh.defaultBranch is not a function`, and the every-operation test lists operations the adapter does not have.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature-gh.mjs`, replace:

```js
// which Claude Code cloud sessions block.

import { execFileSync } from "node:child_process";
import { parseParent, parseSubIssue } from "./feature-lib.mjs";

export const AUTH_HINT = "Check that gh is installed and authenticated: run gh auth status.";
```

with:

```js
// which Claude Code cloud sessions block.

import { execFileSync } from "node:child_process";
import { PROJECT_REF_PATTERN, PROJECT_RULESET, parseParent, parseSubIssue } from "./feature-lib.mjs";

export const AUTH_HINT = "Check that gh is installed and authenticated: run gh auth status.";
```

In `installer/assets/lifecycle/scripts/feature-gh.mjs`, replace:

```js
const labelNames = (labels) => (labels ?? []).map((l) => (typeof l === "string" ? l : l.name));
const lower = (value) => String(value).toLowerCase();
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Tells whether a pull request body closes an issue in its own repository with a closing keyword.
```

with:

```js
const labelNames = (labels) => (labels ?? []).map((l) => (typeof l === "string" ? l : l.name));
const lower = (value) => String(value).toLowerCase();
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const refPath = (branch) => branch.split("/").map(encodeURIComponent).join("/");

/**
 * Tells whether a pull request body closes an issue in its own repository with a closing keyword.
```

In `installer/assets/lifecycle/scripts/feature-gh.mjs`, replace:

```js
          : [];
      });
      if (subIssues.length === 0) throw new Error(`feature #${number} has no readable sub-issues, so its gates cannot be evaluated`);
      return { number, slug: marker.slug, mode: "full", subIssues };
    },

    comment(number, body) {
```

with:

```js
          : [];
      });
      if (subIssues.length === 0) throw new Error(`feature #${number} has no readable sub-issues, so its gates cannot be evaluated`);
      return { number, slug: marker.slug, mode: "full", subIssues, ...(marker.base ? { base: marker.base } : {}) };
    },

    defaultBranch() {
      return runner(["api", REPO, "--jq", ".default_branch"]).trim();
    },

    // matching-refs is a prefix match, so the exact ref is looked for in what it returns.
    branchExists(branch) {
      return json([`${REPO}/git/matching-refs/heads/${refPath(branch)}`]).some((r) => r.ref === `refs/heads/${branch}`);
    },

    createBranch(branch, from) {
      const sha = runner(["api", `${REPO}/git/ref/heads/${refPath(from)}`, "--jq", ".object.sha"]).trim();
      runner(["api", "-X", "POST", `${REPO}/git/refs`, "-f", `ref=refs/heads/${branch}`, "-f", `sha=${sha}`]);
    },

    // Where GitHub offers no rulesets the API refuses, and that refusal is the reason given (B34).
    projectRuleset() {
      let rulesets;
      try {
        rulesets = list(`${REPO}/rulesets?per_page=100`);
      } catch (error) {
        return { protected: false, reason: `GitHub refused to list rulesets: ${error.message}` };
      }
      const summary = rulesets.find((r) => r.name === PROJECT_RULESET);
      if (!summary) return { protected: false, reason: `there is no "${PROJECT_RULESET}" ruleset; run init-repo's settings step` };
      const ruleset = json([`${REPO}/rulesets/${summary.id}`]);
      if (ruleset.enforcement !== "active") return { protected: false, reason: `the "${PROJECT_RULESET}" ruleset is ${ruleset.enforcement}, not active` };
      if (!(ruleset.conditions?.ref_name?.include ?? []).includes(PROJECT_REF_PATTERN)) {
        return { protected: false, reason: `the "${PROJECT_RULESET}" ruleset does not cover ${PROJECT_REF_PATTERN}` };
      }
      return { protected: true };
    },

    comment(number, body) {
```

In `installer/assets/lifecycle/scripts/feature-lib.mjs`, replace:

```js
// A trunk feature has no base, so its marker reads exactly as it did before project branches (0005).
const marker = (slug, mode, base) => `<!-- feature: slug=${slug} mode=${mode}${base ? ` base=${base}` : ""} -->`;

export function projectBranchFor(slug) {
  return `project/${slug}`;
}
```

with:

```js
// A trunk feature has no base, so its marker reads exactly as it did before project branches (0005).
const marker = (slug, mode, base) => `<!-- feature: slug=${slug} mode=${mode}${base ? ` base=${base}` : ""} -->`;

export const PROJECT_RULESET = "pencils-down project branches";
export const PROJECT_REF_PATTERN = "refs/heads/project/*";

export function projectBranchFor(slug) {
  return `project/${slug}`;
}
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 445 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): read and create branches and check the project ruleset"
git push
```

### Task 4: start --project and the branch in status

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature.mjs`
- Test: `installer/tests/helpers/fake-gh.mjs`
- Test: `installer/tests/project-cli.test.mjs`

**Interfaces:**

```js
// Consumes: projectBranchFor, renderParentBody({ base }) (Task 2); projectRuleset, branchExists, defaultBranch, createBranch (Task 3).
// Produces (feature.mjs):
export const LIFECYCLE_CONFIG = ".pencils-down/lifecycle.json"; // { "branchStrategy": "trunk" | "project" }
// start --project | --trunk: with neither, the repository default from LIFECYCLE_CONFIG, else trunk; --lite runs on trunk.
//   A project start checks the ruleset and that project/<slug> does not exist, then creates the branch, then the issues.
// status --feature <n> prints "branch strategy: project, on project/<slug>" for a project feature, nothing new for trunk.
// status lists a project feature as "#<n> <title> (full mode, project/<slug>)".
// Test support (helpers/fake-gh.mjs): fakeGh({ ruleset, branches, defaultBranch }) and a recorded createBranch call.
```

- [ ] **Step 1: Write the failing test**

In `installer/tests/helpers/fake-gh.mjs`, replace:

```js
// New issues are numbered from 100. failWith makes every method throw that message.
// prFiles maps a path to its content at the PR head; reading any other path throws, as does
// every read when readFails is set.
export function fakeGh({ features = [], states = {}, issues = {}, pr, sideIssues = [], linkedPrs = {}, prFiles = {}, readFails, failWith } = {}) {
  const calls = [];
  let nextNumber = 100;
  const guard = (fn) => (...args) => {
```

with:

```js
// New issues are numbered from 100. failWith makes every method throw that message.
// prFiles maps a path to its content at the PR head; reading any other path throws, as does
// every read when readFails is set.
// ruleset is what projectRuleset() answers; branches lists the branches that exist.
export function fakeGh({
  features = [],
  states = {},
  issues = {},
  pr,
  sideIssues = [],
  linkedPrs = {},
  prFiles = {},
  readFails,
  failWith,
  ruleset = { protected: true },
  branches = ["main"],
  defaultBranch = "main",
} = {}) {
  const calls = [];
  let nextNumber = 100;
  const guard = (fn) => (...args) => {
```

In `installer/tests/helpers/fake-gh.mjs`, replace:

```js
    addLabels: record("addLabels"),
    removeLabels: record("removeLabels"),
    editBody: record("editBody"),
  };
}
```

with:

```js
    addLabels: record("addLabels"),
    removeLabels: record("removeLabels"),
    editBody: record("editBody"),
    projectRuleset: guard(() => ruleset),
    branchExists: guard((name) => branches.includes(name)),
    defaultBranch: guard(() => defaultBranch),
    createBranch: record("createBranch"),
  };
}
```

Create `installer/tests/project-cli.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseParent, renderParentBody } from "../assets/lifecycle/scripts/feature-lib.mjs";
import { fullState } from "./helpers/fixtures.mjs";
import { fakeGh, run, tempDir } from "./helpers/fake-gh.mjs";

const projectState = (closed, overrides) => ({ ...fullState(closed, overrides), base: "project/demo" });

function repoWithDefault(strategy) {
  const cwd = tempDir();
  mkdirSync(join(cwd, ".pencils-down"));
  writeFileSync(join(cwd, ".pencils-down/lifecycle.json"), JSON.stringify({ branchStrategy: strategy }));
  return cwd;
}

const creates = (gh) => gh.calls.filter((c) => c[0] === "createIssue").map((c) => c[1]);

// Task 4: starting on a project branch

test("start --project creates the branch before any issue and records the base", () => {
  const gh = fakeGh();
  const { code, output } = run(["start", "--name", "Demo", "--project"], gh);
  assert.equal(code, 0, output);
  assert.deepEqual(gh.calls[0], ["createBranch", "project/demo", "main"]);
  assert.deepEqual(parseParent(creates(gh)[0].body), { slug: "demo", mode: "full", base: "project/demo" });
  assert.equal(creates(gh).length, 7);
  assert.match(output, /created branch project\/demo from main/);
  assert.match(output, /every phase pull request targets project\/demo/);
});

test("start --project branches from the repository's default branch", () => {
  const gh = fakeGh({ defaultBranch: "trunk" });
  run(["start", "--name", "Demo", "--project"], gh);
  assert.deepEqual(gh.calls[0], ["createBranch", "project/demo", "trunk"]);
});

test("start uses the repository default when no option is given", () => {
  const gh = fakeGh();
  const { code } = run(["start", "--name", "Demo"], gh, repoWithDefault("project"));
  assert.equal(code, 0);
  assert.equal(parseParent(creates(gh)[0].body).base, "project/demo");
});

test("start --trunk overrides a project default", () => {
  const gh = fakeGh();
  run(["start", "--name", "Demo", "--trunk"], gh, repoWithDefault("project"));
  assert.equal(parseParent(creates(gh)[0].body).base, undefined);
  assert.equal(gh.calls.some((c) => c[0] === "createBranch"), false);
});

test("start with no option and no default runs on trunk", () => {
  const gh = fakeGh();
  run(["start", "--name", "Demo"], gh);
  assert.equal(parseParent(creates(gh)[0].body).base, undefined);
});

test("start refuses --project with --trunk", () => {
  const gh = fakeGh();
  const { code, output } = run(["start", "--name", "Demo", "--project", "--trunk"], gh);
  assert.equal(code, 1);
  assert.match(output, /not both/);
  assert.deepEqual(gh.calls, []);
});

test("start refuses an unreadable default", () => {
  const cwd = tempDir();
  mkdirSync(join(cwd, ".pencils-down"));
  writeFileSync(join(cwd, ".pencils-down/lifecycle.json"), "{");
  const { code, output } = run(["start", "--name", "Demo"], fakeGh(), cwd);
  assert.equal(code, 1);
  assert.match(output, /lifecycle.json is not valid JSON/);
});

test("start refuses an unknown default", () => {
  const { code, output } = run(["start", "--name", "Demo"], fakeGh(), repoWithDefault("release"));
  assert.equal(code, 1);
  assert.match(output, /expected trunk or project/);
});

test("start refuses a branch that already exists", () => {
  const gh = fakeGh({ branches: ["main", "project/demo"] });
  const { code, output, cwd } = run(["start", "--name", "Demo", "--project"], gh);
  assert.equal(code, 1);
  assert.match(output, /branch project\/demo already exists; nothing created/);
  assert.deepEqual(gh.calls, []);
  assert.equal(existsSync(join(cwd, "docs")), false);
});

test("start refuses a lite project feature", () => {
  const gh = fakeGh();
  const { code, output } = run(["start", "--name", "Demo", "--lite", "--project"], gh);
  assert.equal(code, 1);
  assert.match(output, /lite features run on trunk/);
  assert.match(output, /promoted to full mode it can be moved/);
  assert.deepEqual(gh.calls, []);
});

test("a lite start runs on trunk even when the default is project", () => {
  const gh = fakeGh();
  const { code } = run(["start", "--name", "Demo", "--lite"], gh, repoWithDefault("project"));
  assert.equal(code, 0);
  assert.equal(parseParent(creates(gh)[0].body).base, undefined);
});

test("start refuses a project feature where branches cannot be protected", () => {
  const gh = fakeGh({ ruleset: { protected: false, reason: "GitHub refused to list rulesets: HTTP 403" } });
  const { code, output } = run(["start", "--name", "Demo", "--project"], gh);
  assert.equal(code, 1);
  assert.match(output, /project branches cannot be protected here: GitHub refused to list rulesets: HTTP 403/);
  assert.match(output, /run on trunk instead/);
  assert.deepEqual(gh.calls, []);
});

test("status shows a project feature's branch", () => {
  const { output } = run(["status", "--feature", "1"], fakeGh({ states: { 1: projectState(["po"]) } }));
  assert.match(output, /^feature #1 demo \(full mode\)\nbranch strategy: project, on project\/demo$/m);
});

test("status lists a project feature with its branch", () => {
  const features = [{ number: 1, title: "Feature: Demo", body: renderParentBody({ name: "Demo", slug: "demo", mode: "full", base: "project/demo" }) }];
  const { output } = run(["status"], fakeGh({ features }));
  assert.equal(output, "#1 Feature: Demo (full mode, project/demo)");
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-cli.test.mjs`
Expected: FAIL: `--project` is an unexpected argument, and `fakeGh` has no `projectRuleset`.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  parseParent,
  parseSubIssue,
  phaseIndex,
  renderParentBody,
  renderSubIssueBody,
  setParentMode,
```

with:

```js
  parseParent,
  parseSubIssue,
  phaseIndex,
  projectBranchFor,
  renderParentBody,
  renderSubIssueBody,
  setParentMode,
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const FLAGS = new Set(["lite"]);

function parseOptions(argv) {
  const opts = {};
```

with:

```js

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const FLAGS = new Set(["lite", "project", "trunk"]);

function parseOptions(argv) {
  const opts = {};
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  return sub;
}

function start(opts, { gh, out, cwd }) {
  need(opts, "name");
  const slug = opts.slug ?? slugify(opts.name);
  if (!SLUG.test(slug)) throw new UsageError(`--slug must match ${SLUG} (lowercase words joined by single hyphens)`);
  const mode = opts.lite ? "lite" : "full";
  const existing = gh.listFeatures().find((f) => parseParent(f.body)?.slug === slug);
  if (existing) {
    out(`feature "${slug}" already exists as #${existing.number}; nothing created`);
    return 1;
  }
  const parent = gh.createIssue({
    title: `Feature: ${opts.name}`,
    body: renderParentBody({ name: opts.name, slug, mode, owner: opts.owner }),
    labels: ["feature"],
    assignee: opts.owner,
  });
```

with:

```js
  return sub;
}

export const LIFECYCLE_CONFIG = ".pencils-down/lifecycle.json";
const STRATEGIES = ["trunk", "project"];

// The repository default init-repo records (B16); with no file the default is trunk (B15).
function repositoryStrategy(cwd) {
  const file = join(cwd, LIFECYCLE_CONFIG);
  if (!existsSync(file)) return "trunk";
  let config;
  try {
    config = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`${LIFECYCLE_CONFIG} is not valid JSON: ${error.message}`);
  }
  const strategy = config.branchStrategy ?? "trunk";
  if (!STRATEGIES.includes(strategy)) throw new Error(`${LIFECYCLE_CONFIG} sets branchStrategy to "${strategy}"; expected trunk or project`);
  return strategy;
}

function chooseStrategy(opts, cwd) {
  if (opts.project && opts.trunk) throw new UsageError("pass --project or --trunk, not both");
  if (opts.project) return "project";
  if (opts.trunk || opts.lite) return "trunk";
  return repositoryStrategy(cwd);
}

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
  if (gh.branchExists(branch)) {
    out(`branch ${branch} already exists; nothing created`);
    return true;
  }
  return false;
}

function start(opts, { gh, out, cwd }) {
  need(opts, "name");
  const slug = opts.slug ?? slugify(opts.name);
  if (!SLUG.test(slug)) throw new UsageError(`--slug must match ${SLUG} (lowercase words joined by single hyphens)`);
  const mode = opts.lite ? "lite" : "full";
  if (opts.lite && opts.project) {
    throw new UsageError("lite features run on trunk. Start it without --project; once promoted to full mode it can be moved to a project branch.");
  }
  const strategy = chooseStrategy(opts, cwd);
  const existing = gh.listFeatures().find((f) => parseParent(f.body)?.slug === slug);
  if (existing) {
    out(`feature "${slug}" already exists as #${existing.number}; nothing created`);
    return 1;
  }
  let base;
  if (strategy === "project") {
    if (refuseProjectBranch(gh, slug, out)) return 1;
    base = projectBranchFor(slug);
    const from = gh.defaultBranch();
    gh.createBranch(base, from);
    out(`created branch ${base} from ${from}`);
  }
  const parent = gh.createIssue({
    title: `Feature: ${opts.name}`,
    body: renderParentBody({ name: opts.name, slug, mode, owner: opts.owner, base }),
    labels: ["feature"],
    assignee: opts.owner,
  });
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, ".gitkeep"), "");
  out(`started feature #${parent} (${mode} mode) in docs/features/${slug}/`);
  out(`next: run the ${nextSkill(PHASES[0].id)} skill`);
  return 0;
}
```

with:

```js
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, ".gitkeep"), "");
  out(`started feature #${parent} (${mode} mode) in docs/features/${slug}/`);
  if (base) out(`branch strategy: project; every phase pull request targets ${base}`);
  out(`next: run the ${nextSkill(PHASES[0].id)} skill`);
  return 0;
}
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  if (opts.feature === undefined) {
    const features = gh.listFeatures();
    if (features.length === 0) out("no open features");
    for (const f of features) out(`#${f.number} ${f.title} (${parseParent(f.body)?.mode ?? "unknown"} mode)`);
    return 0;
  }
  const n = issueNumber(opts, "feature");
  const state = gh.loadFeature(n);
  out(`feature #${n} ${state.slug} (${state.mode} mode)`);
  for (const s of state.subIssues ?? []) {
    if (s.labels.includes("pushback")) out(`pushback: ${getPhase(s.phaseId).title} (#${s.number})`);
  }
```

with:

```js
  if (opts.feature === undefined) {
    const features = gh.listFeatures();
    if (features.length === 0) out("no open features");
    for (const f of features) {
      const marker = parseParent(f.body);
      out(`#${f.number} ${f.title} (${marker?.mode ?? "unknown"} mode${marker?.base ? `, ${marker.base}` : ""})`);
    }
    return 0;
  }
  const n = issueNumber(opts, "feature");
  const state = gh.loadFeature(n);
  out(`feature #${n} ${state.slug} (${state.mode} mode)`);
  if (state.base) out(`branch strategy: project, on ${state.base}`);
  for (const s of state.subIssues ?? []) {
    if (s.labels.includes("pushback")) out(`pushback: ${getPhase(s.phaseId).title} (#${s.number})`);
  }
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 459 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): start a feature on its own project branch"
git push
```

### Task 5: One ruleset protects every project branch

**Files:**
- Modify: `installer/scripts/apply-github-settings.sh`
- Test: `installer/tests/project-settings.test.mjs`

**Interfaces:**

```js
// Produces (installer/scripts/apply-github-settings.sh): after branch protection, one ruleset named
//   "pencils-down project branches" for refs/heads/project/*, created by POST or, when one of that name exists,
//   updated by PUT. Its last line is one of:
//   "project-branch ruleset: applied" | "project-branch ruleset: dry run" | "project-branch ruleset: not available: <why>"
//   A refusal is reported and the script still exits 0 (B34). --dry-run prints the ruleset JSON (B33).
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/project-settings.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PROJECT_REF_PATTERN, PROJECT_RULESET } from "../assets/lifecycle/scripts/feature-lib.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "../scripts/apply-github-settings.sh");

// A gh on PATH that logs each call, and each body piped to a rulesets call, to GH_LOG.
const FAKE_GH = `#!/usr/bin/env bash
echo "$*" >> "$GH_LOG"
case "$*" in
  *"rulesets?per_page"*)
    if [ -n "$GH_LIST_FAIL" ]; then echo "$GH_LIST_FAIL" >&2; exit 1; fi
    printf '%s' "$GH_RULESET_ID" ;;
  *rulesets*)
    cat >> "$GH_LOG"
    if [ -n "$GH_WRITE_FAIL" ]; then echo "$GH_WRITE_FAIL" >&2; exit 1; fi ;;
  *"--input -"*) cat > /dev/null ;;
esac
`;

function applyWithFakeGh(env = {}) {
  const dir = mkdtempSync(join(tmpdir(), "fake-gh-"));
  writeFileSync(join(dir, "gh"), FAKE_GH);
  chmodSync(join(dir, "gh"), 0o755);
  const log = join(dir, "log");
  writeFileSync(log, "");
  const result = spawnSync("bash", [SCRIPT, "--repo", "o/r", "--stack", "none"], {
    encoding: "utf8",
    input: "",
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GH_LOG: log, ...env },
  });
  return { code: result.status, out: result.stdout, err: result.stderr, log: readFileSync(log, "utf8") };
}

function dryRunJson() {
  const result = spawnSync("bash", [SCRIPT, "--repo", "o/r", "--stack", "none", "--dry-run"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const blocks = result.stdout.match(/^\{\n[\s\S]*?\n\}$/gm).map((block) => JSON.parse(block));
  assert.equal(blocks.length, 2);
  return { protection: blocks[0], ruleset: blocks[1], out: result.stdout };
}

const rule = (ruleset, type) => ruleset.rules.find((r) => r.type === type);

// Task 5: one ruleset protects every project branch

test("the ruleset covers every project branch by name", () => {
  const { ruleset } = dryRunJson();
  assert.equal(ruleset.name, PROJECT_RULESET);
  assert.equal(ruleset.target, "branch");
  assert.equal(ruleset.enforcement, "active");
  assert.deepEqual(ruleset.conditions.ref_name.include, [PROJECT_REF_PATTERN]);
});

test("project branches get the default branch's protection", () => {
  const { protection, ruleset } = dryRunJson();
  const reviews = protection.required_pull_request_reviews;
  const pr = rule(ruleset, "pull_request").parameters;
  assert.ok(reviews && pr, "a pull request is required on both");
  assert.equal(pr.required_approving_review_count, reviews.required_approving_review_count);
  assert.equal(pr.require_code_owner_review, reviews.require_code_owner_reviews);
  assert.equal(pr.dismiss_stale_reviews_on_push, reviews.dismiss_stale_reviews);
  const checks = rule(ruleset, "required_status_checks").parameters;
  assert.deepEqual(checks.required_status_checks.map((c) => c.context), protection.required_status_checks.contexts);
  assert.equal(checks.strict_required_status_checks_policy, protection.required_status_checks.strict);
  assert.equal(protection.allow_force_pushes, false);
  assert.ok(rule(ruleset, "non_fast_forward"), "no force-push");
  assert.equal(protection.allow_deletions, false);
  assert.ok(rule(ruleset, "deletion"), "no deletion");
  assert.equal(protection.enforce_admins, false);
  assert.deepEqual(ruleset.bypass_actors, [{ actor_id: 5, actor_type: "RepositoryRole", bypass_mode: "always" }]);
});

test("dry run shows the ruleset and changes nothing", () => {
  const { out } = dryRunJson();
  assert.match(out, /project-branch ruleset: dry run/);
});

test("a first run creates the ruleset", () => {
  const { code, out, log } = applyWithFakeGh({ GH_RULESET_ID: "" });
  assert.equal(code, 0);
  assert.match(log, /^api -X POST repos\/o\/r\/rulesets --input -$/m);
  assert.match(log, /"name": "pencils-down project branches"/);
  assert.match(out, /project-branch ruleset: applied/);
});

test("a second run updates the ruleset it finds by name", () => {
  const { code, log } = applyWithFakeGh({ GH_RULESET_ID: "42" });
  assert.equal(code, 0);
  assert.match(log, /^api -X PUT repos\/o\/r\/rulesets\/42 --input -$/m);
  assert.doesNotMatch(log, /-X POST repos\/o\/r\/rulesets/);
});

test("where rulesets are refused it says why and applies everything else", () => {
  const { code, out, log } = applyWithFakeGh({ GH_LIST_FAIL: "HTTP 403: Upgrade to GitHub Pro" });
  assert.equal(code, 0);
  assert.match(out, /project-branch ruleset: not available: HTTP 403: Upgrade to GitHub Pro/);
  assert.match(out, /features run on trunk/);
  assert.match(log, /branches\/main\/protection/);
  assert.match(out, /Done\./);
});

test("a refused create is reported the same way", () => {
  const { code, out } = applyWithFakeGh({ GH_RULESET_ID: "", GH_WRITE_FAIL: "HTTP 403: rulesets need GitHub Team" });
  assert.equal(code, 0);
  assert.match(out, /project-branch ruleset: not available: HTTP 403: rulesets need GitHub Team/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-settings.test.mjs`
Expected: FAIL: the dry run prints one JSON block, not two, and nothing calls the rulesets endpoint.

- [ ] **Step 3: Write the code**

In `installer/scripts/apply-github-settings.sh`, replace:

```bash
#   - branch protection on the default branch: PR required, one code-owner approval,
#     `ai-fingerprint` and `feature-gate` required, admins NOT enforced (owner override),
#     no force-push/deletion
#
# Usage: apply-github-settings.sh --repo <owner/name> [--branch main] [--stack dotnet|none] [--dry-run]
#
```

with:

```bash
#   - branch protection on the default branch: PR required, one code-owner approval,
#     `ai-fingerprint` and `feature-gate` required, admins NOT enforced (owner override),
#     no force-push/deletion
#   - one ruleset, "pencils-down project branches", giving every project/* branch the same rules,
#     with repository admins as the bypass. It is found by name, so a second run updates it. Where
#     GitHub offers no rulesets the script says so and why, and everything else is still applied.
#     The last line it prints for it is "project-branch ruleset: applied", "... : dry run" or
#     "... : not available: <why>"; init-repo reads that line.
#
# Usage: apply-github-settings.sh --repo <owner/name> [--branch main] [--stack dotnet|none] [--dry-run]
#
```

In `installer/scripts/apply-github-settings.sh`, replace:

```bash
  printf '%s' "$protection" | gh api -X PUT "repos/$repo/branches/$branch/protection" --input - \
    --jq '{checks: .required_status_checks.checks, enforce_admins: .enforce_admins.enabled, codeowners: .required_pull_request_reviews.require_code_owner_reviews}'
fi
echo "Done."
```

with:

```bash
  printf '%s' "$protection" | gh api -X PUT "repos/$repo/branches/$branch/protection" --input - \
    --jq '{checks: .required_status_checks.checks, enforce_admins: .enforce_admins.enabled, codeowners: .required_pull_request_reviews.require_code_owner_reviews}'
fi
echo "Ruleset for project branches"
# actor_id 5 is the repository admin role: admins bypass it, as they bypass the default branch's protection.
ruleset=$(cat <<'JSON'
{
  "name": "pencils-down project branches",
  "target": "branch",
  "enforcement": "active",
  "conditions": {"ref_name": {"include": ["refs/heads/project/*"], "exclude": []}},
  "bypass_actors": [{"actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "always"}],
  "rules": [
    {"type": "pull_request", "parameters": {
      "required_approving_review_count": 1,
      "require_code_owner_review": true,
      "dismiss_stale_reviews_on_push": false,
      "require_last_push_approval": false,
      "required_review_thread_resolution": false
    }},
    {"type": "required_status_checks", "parameters": {
      "strict_required_status_checks_policy": false,
      "required_status_checks": [{"context": "ai-fingerprint"}, {"context": "feature-gate"}]
    }},
    {"type": "non_fast_forward"},
    {"type": "deletion"}
  ]
}
JSON
)
echo "  gh api repos/$repo/rulesets (create, or update the one named \"pencils-down project branches\") --input - <<< (ruleset JSON)"
if [ "$dry" -eq 1 ]; then
  printf '%s\n' "$ruleset"
  echo "project-branch ruleset: dry run"
elif existing=$(gh api "repos/$repo/rulesets?per_page=100" --jq '.[] | select(.name == "pencils-down project branches") | .id' 2>&1); then
  if [ -n "$existing" ]; then
    method=PUT; endpoint="repos/$repo/rulesets/$existing"
  else
    method=POST; endpoint="repos/$repo/rulesets"
  fi
  if result=$(printf '%s' "$ruleset" | gh api -X "$method" "$endpoint" --input - 2>&1 >/dev/null); then
    echo "project-branch ruleset: applied"
  else
    echo "project-branch ruleset: not available: $result"
    echo "  Project branches cannot be protected here, so project features will be refused and features run on trunk."
  fi
else
  echo "project-branch ruleset: not available: $existing"
  echo "  Project branches cannot be protected here, so project features will be refused and features run on trunk."
fi
echo "Done."
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 466 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(init-repo): protect every project branch with one ruleset"
git push
```

When the last task is committed and CI is green, post a handoff naming the next increment, and stop.
