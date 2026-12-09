# 03 — Acceptance and landing (Tasks 10–16)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment adds the landing rules and the landing check in `feature-gate`, reopening acceptance with `pushback --from user --to user`, the `refresh` job that keeps the landing check fresh, and the skill text for accepting the `ProjectBranch` and opening the `LandingPullRequest`. It delivers B22, B23, B24, B25, B26, B27 and B28, and its tasks respect Q4 and Q5. It depends on increments 01 and 02. When it is done, a project feature goes from start to landed, end to end.

### Task 10: The landing rules

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-lib.mjs`
- Test: `installer/tests/project-lib.test.mjs`

**Interfaces:**

```js
// Consumes: PHASES, subIssueFor, classifyPr, getPhase.
// Produces (feature-lib.mjs); merged is [{ number, head, body, mergedAt }] for pull requests merged into the project branch:
export function isExemptHead(head, slug) {} // feature/<slug>/sync-* and automation/narrative-pr-* (B26)
export function acceptanceTime(state, merged) {} // -> mergedAt of the latest merge that closes the user sub-issue, or null
export function adrCollisions(addedPaths, defaultNames) {} // -> [{ path, number, other }] (0010)
export function landingReasons({ state, merged, addedAdrs, defaultAdrNames, defaultBranch }) {} // -> string[]; empty means it can land
```

- [ ] **Step 1: Write the failing test**

In `installer/tests/project-lib.test.mjs`, replace:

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
```

with:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PHASES,
  acceptanceTime,
  adrCollisions,
  isExemptHead,
  landingReasons,
  parseParent,
  projectBranchFor,
  renderParentBody,
  setParentBase,
  setParentMode,
} from "../assets/lifecycle/scripts/feature-lib.mjs";
import { fullState } from "./helpers/fixtures.mjs";

// Task 2: the parent marker's base
```

Append to `installer/tests/project-lib.test.mjs`:

```js

// Task 10: the landing rules

const ALL = PHASES.map((p) => p.id);
const landing = (closed = ALL, overrides) => ({ ...fullState(closed, overrides), base: "project/demo" });
const pr = (number, head, mergedAt, body = "") => ({ number, head, body, mergedAt });
const accepted = pr(30, "feature/demo/user", "2026-12-01T10:00:00Z", "Closes #15");
const reasonsFor = (merged, extra = {}) => landingReasons({ state: landing(), merged, defaultBranch: "main", ...extra });

test("sync and narrative heads are exempt", () => {
  assert.equal(isExemptHead("feature/demo/sync-20261201", "demo"), true);
  assert.equal(isExemptHead("automation/narrative-pr-30", "demo"), true);
  assert.equal(isExemptHead("feature/other/sync-20261201", "demo"), false);
  assert.equal(isExemptHead("fix/typo", "demo"), false);
});

test("acceptance is the latest merge that closes the user sub-issue", () => {
  const amendment = pr(34, "feature/demo/user-amend", "2026-12-03T09:00:00Z", "Closes #15");
  assert.equal(acceptanceTime(landing(), [accepted, pr(31, "fix/a", "2026-12-02T00:00:00Z"), amendment]), "2026-12-03T09:00:00Z");
  assert.equal(acceptanceTime(landing(), [pr(31, "fix/a", "2026-12-02T00:00:00Z")]), null);
});

test("landing passes when every phase is done and nothing merged after acceptance", () => {
  assert.deepEqual(reasonsFor([pr(29, "feature/demo/dev-build", "2026-11-30T00:00:00Z", "Closes #14"), accepted]), []);
});

test("landing names each phase that is not done or in pushback", () => {
  const state = landing(["po", "analyst", "architect", "dev-plan"], { architect: { labels: ["phase:architect", "pushback"] } });
  const reasons = landingReasons({ state, merged: [], defaultBranch: "main" });
  assert.deepEqual(reasons, [
    "[Architect] Structure (#12) has pushback.",
    "[Dev] Build (#14) is not done.",
    "[User] Docs & acceptance (#15) is not done.",
  ]);
});

test("a merge after acceptance blocks landing", () => {
  const reasons = reasonsFor([accepted, pr(31, "fix/typo", "2026-12-01T10:00:01Z")]);
  assert.equal(reasons.length, 1);
  assert.match(reasons[0], /^#31 \(fix\/typo\) merged into project\/demo after acceptance, so it was not accepted\./);
  assert.match(reasons[0], /pushback --feature 1 --from user --to user --body-file <file>/);
});

test("a fix merged between the user merge and the sub-issue's close counts", () => {
  assert.equal(reasonsFor([accepted, pr(31, "fix/late", "2026-12-01T10:01:00Z")]).length, 1);
});

test("a user-phase amendment after the merge clears it", () => {
  const amendment = pr(34, "feature/demo/user-amend", "2026-12-03T09:00:00Z", "Closes #15");
  assert.deepEqual(reasonsFor([accepted, pr(31, "fix/typo", "2026-12-02T00:00:00Z"), amendment]), []);
});

test("syncs and narrative proposals after acceptance do not block landing", () => {
  assert.deepEqual(reasonsFor([accepted, pr(32, "feature/demo/sync-20261202", "2026-12-02T00:00:00Z"), pr(33, "automation/narrative-pr-30", "2026-12-02T01:00:00Z")]), []);
});

test("acceptance with no merged user pull request is not known", () => {
  const [reason] = reasonsFor([pr(31, "fix/typo", "2026-12-02T00:00:00Z")]);
  assert.match(reason, /no pull request merged into project\/demo closes \[User\] Docs & acceptance \(#15\)/);
});

test("an added ADR that reuses a number on the default branch is a collision", () => {
  assert.deepEqual(adrCollisions(["docs/adr/0011-ours.md", "docs/adr/0012-new.md", "docs/features/demo/03-architecture.md"], ["0011-theirs.md", "0010-old.md"]), [
    { path: "docs/adr/0011-ours.md", number: "0011", other: "docs/adr/0011-theirs.md" },
  ]);
  assert.deepEqual(adrCollisions(["docs/adr/0011-same.md"], ["0011-same.md"]), []);
});

test("landing reports ADR collisions", () => {
  const reasons = reasonsFor([accepted], { addedAdrs: ["docs/adr/0011-ours.md"], defaultAdrNames: ["0011-theirs.md"] });
  assert.deepEqual(reasons, ["docs/adr/0011-ours.md reuses ADR number 0011, which docs/adr/0011-theirs.md already has on main. Renumber it on project/demo."]);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-lib.test.mjs`
Expected: FAIL: `landingReasons` and the other functions are not exported.

- [ ] **Step 3: Write the code**

Append to `installer/assets/lifecycle/scripts/feature-lib.mjs`:

```js

// Landing rules (0007, 0010). `merged` lists the pull requests merged into the project branch,
// each { number, head, body, mergedAt } with mergedAt an ISO 8601 time.

export function isExemptHead(head, slug) {
  return head.startsWith(`feature/${slug}/sync-`) || head.startsWith("automation/narrative-pr-");
}

const closesNumber = (body, number) => classifyPr({ body, files: [], labels: [] }).closes.includes(number);

// Acceptance is the merge of the latest pull request that closes the user sub-issue: the user phase
// pull request or a later user-phase amendment. The sub-issue's own close follows it by a minute or
// two, and a fix merged in that gap must count as after acceptance.
export function acceptanceTime(state, merged) {
  const user = subIssueFor(state, "user");
  if (!user) return null;
  const times = merged.filter((m) => closesNumber(m.body, user.number)).map((m) => m.mergedAt).sort();
  return times.at(-1) ?? null;
}

const ADR_NUMBER = /^docs\/adr\/(\d{4})-[^/]+\.md$/;

// ADRs the branch adds whose number a different ADR on the default branch already has.
export function adrCollisions(addedPaths, defaultNames) {
  const onDefault = new Map(defaultNames.map((name) => [name.slice(0, 4), name]));
  return addedPaths.flatMap((path) => {
    const number = path.match(ADR_NUMBER)?.[1];
    const other = number && onDefault.get(number);
    return other && `docs/adr/${other}` !== path ? [{ path, number, other: `docs/adr/${other}` }] : [];
  });
}

export function landingReasons({ state, merged, addedAdrs = [], defaultAdrNames = [], defaultBranch }) {
  const reasons = [];
  const reopen = `node scripts/feature.mjs pushback --feature ${state.number} --from user --to user --body-file <file>`;
  for (const p of PHASES) {
    const sub = subIssueFor(state, p.id);
    if (!sub) reasons.push(`${p.title} has no sub-issue on feature #${state.number}.`);
    else if (sub.labels.includes("pushback")) reasons.push(`${p.title} (#${sub.number}) has pushback.`);
    else if (sub.state !== "closed") reasons.push(`${p.title} (#${sub.number}) is not done.`);
  }
  if (reasons.length === 0) {
    const accepted = acceptanceTime(state, merged);
    const user = subIssueFor(state, "user");
    if (accepted === null) {
      reasons.push(`no pull request merged into ${state.base} closes ${getPhase("user").title} (#${user.number}), so what was accepted is not known. Reopen acceptance with ${reopen}.`);
    } else {
      const after = merged
        .filter((m) => m.mergedAt > accepted && !closesNumber(m.body, user.number) && !isExemptHead(m.head, state.slug))
        .sort((a, b) => a.mergedAt.localeCompare(b.mergedAt));
      for (const m of after) {
        reasons.push(`#${m.number} (${m.head}) merged into ${state.base} after acceptance, so it was not accepted. Reopen acceptance with ${reopen}.`);
      }
    }
  }
  for (const c of adrCollisions(addedAdrs, defaultAdrNames)) {
    reasons.push(`${c.path} reuses ADR number ${c.number}, which ${c.other} already has on ${defaultBranch}. Renumber it on ${state.base}.`);
  }
  return reasons;
}
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 506 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): add the landing rules"
git push
```

### Task 11: What landing reads from GitHub

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-gh.mjs`
- Test: `installer/tests/feature-gh.test.mjs`
- Test: `installer/tests/helpers/fake-gh.mjs`
- Test: `installer/tests/project-gh.test.mjs`

**Interfaces:**

```js
// Produces (feature-gh.mjs):
mergedPullsInto(base) {} // -> [{ number, head, body, mergedAt }], merged pull requests only
openPullFrom(head, base) {} // -> { number, headSha } for a same-repository open pull request, or null
adrNames(ref) {} // -> ADR file names in docs/adr/ on ref; [] when the folder is missing (404)
compare(base, head) {} // -> { ahead, behind }
rerunGate(headSha) {} // re-runs the newest feature-gate run for the commit -> run id, or null when there is none
// viewPr also returns added (files the pull request adds); loadFeature adds closed for a project feature.
// Test support: fakeGh({ merged, openPulls, adrs, compare, runs }) and a recorded rerunGate call.
```

- [ ] **Step 1: Write the failing test**

In `installer/tests/feature-gh.test.mjs`, replace:

```js
    }],
  ]);
  assert.deepEqual(gh.viewPr(5), {
    body: "Closes #1", files: ["a.md", "b.md"], deleted: ["b.md"], labels: ["x"], head: "feature/demo/build", headSha: "abc",
    base: "project/demo", defaultBranch: "main", merged: true, mergedAt: "2026-12-01T10:00:00Z",
  });
  assert.deepEqual(calls, [
```

with:

```js
    }],
  ]);
  assert.deepEqual(gh.viewPr(5), {
    body: "Closes #1", files: ["a.md", "b.md"], deleted: ["b.md"], added: ["a.md"], labels: ["x"], head: "feature/demo/build", headSha: "abc",
    base: "project/demo", defaultBranch: "main", merged: true, mergedAt: "2026-12-01T10:00:00Z",
  });
  assert.deepEqual(calls, [
```

In `installer/tests/feature-gh.test.mjs`, replace:

```js
    ["issues/2 --jq .id", "123\n"],
    ["--jq .default_branch", "main\n"],
    ["issues/8/comments?", [[{ body: "hi" }]]],
    ["git/matching-refs/", []],
    ["git/ref/heads/main --jq", "abc\n"],
    ["rulesets?per_page=100", [[{ id: 5, name: "pencils-down project branches" }]]],
```

with:

```js
    ["issues/2 --jq .id", "123\n"],
    ["--jq .default_branch", "main\n"],
    ["issues/8/comments?", [[{ body: "hi" }]]],
    ["pulls?state=closed", [[]]],
    ["pulls?state=open", [[]]],
    ["contents/docs/adr?ref", []],
    ["compare/", { ahead_by: 0, behind_by: 0 }],
    ["feature-gate.yml/runs", { workflow_runs: [{ id: 3 }] }],
    ["git/matching-refs/", []],
    ["git/ref/heads/main --jq", "abc\n"],
    ["rulesets?per_page=100", [[{ id: 5, name: "pencils-down project branches" }]]],
```

In `installer/tests/feature-gh.test.mjs`, replace:

```js
    createBranch: () => gh.createBranch("project/demo", "main"),
    projectRuleset: () => gh.projectRuleset(),
    commentBodies: () => gh.commentBodies(8),
  };
  assert.deepEqual(Object.keys(operations).sort(), Object.keys(gh).sort());
  for (const [name, run] of Object.entries(operations)) {
```

with:

```js
    createBranch: () => gh.createBranch("project/demo", "main"),
    projectRuleset: () => gh.projectRuleset(),
    commentBodies: () => gh.commentBodies(8),
    mergedPullsInto: () => gh.mergedPullsInto("project/demo"),
    openPullFrom: () => gh.openPullFrom("project/demo", "main"),
    adrNames: () => gh.adrNames("main"),
    compare: () => gh.compare("main", "project/demo"),
    rerunGate: () => gh.rerunGate("abc"),
  };
  assert.deepEqual(Object.keys(operations).sort(), Object.keys(gh).sort());
  for (const [name, run] of Object.entries(operations)) {
```

In `installer/tests/helpers/fake-gh.mjs`, replace:

```js
// New issues are numbered from 100. failWith makes every method throw that message.
// prFiles maps a path to its content at the PR head; reading any other path throws, as does
// every read when readFails is set.
// ruleset is what projectRuleset() answers; branches lists the branches that exist.
export function fakeGh({
  features = [],
  states = {},
```

with:

```js
// New issues are numbered from 100. failWith makes every method throw that message.
// prFiles maps a path to its content at the PR head; reading any other path throws, as does
// every read when readFails is set.
// ruleset is what projectRuleset() answers; branches lists the branches that exist. merged maps a
// base to its merged pull requests, openPulls a head to its open pull request, adrs a ref to its
// ADR file names, compare "base...head" to { ahead, behind }, and runs a head sha to a run id.
export function fakeGh({
  features = [],
  states = {},
```

In `installer/tests/helpers/fake-gh.mjs`, replace:

```js
  branches = ["main"],
  defaultBranch = "main",
  prComments = [],
} = {}) {
  const calls = [];
  let nextNumber = 100;
```

with:

```js
  branches = ["main"],
  defaultBranch = "main",
  prComments = [],
  merged = {},
  openPulls = {},
  adrs = {},
  compare = {},
  runs = {},
} = {}) {
  const calls = [];
  let nextNumber = 100;
```

In `installer/tests/helpers/fake-gh.mjs`, replace:

```js
    defaultBranch: guard(() => defaultBranch),
    createBranch: record("createBranch"),
    commentBodies: guard(() => prComments),
  };
}
```

with:

```js
    defaultBranch: guard(() => defaultBranch),
    createBranch: record("createBranch"),
    commentBodies: guard(() => prComments),
    mergedPullsInto: guard((base) => merged[base] ?? []),
    openPullFrom: guard((head) => openPulls[head] ?? null),
    adrNames: guard((ref) => adrs[ref] ?? []),
    compare: guard((base, head) => compare[`${base}...${head}`] ?? { ahead: 0, behind: 0 }),
    rerunGate: guard((sha) => {
      calls.push(["rerunGate", sha]);
      return runs[sha] ?? null;
    }),
  };
}
```

Append to `installer/tests/project-gh.test.mjs`:

```js

// Task 11: what landing reads

test("mergedPullsInto lists merged pull requests into a branch", () => {
  const { gh, calls } = scripted([["pulls?state=closed", [[
    { number: 30, head: { ref: "feature/demo/user" }, body: "Closes #15", merged_at: "2026-12-01T10:00:00Z" },
    { number: 31, head: { ref: "fix/abandoned" }, body: null, merged_at: null },
  ]]]]);
  assert.deepEqual(gh.mergedPullsInto("project/demo"), [{ number: 30, head: "feature/demo/user", body: "Closes #15", mergedAt: "2026-12-01T10:00:00Z" }]);
  assert.deepEqual(calls, [["api", `${REPO}/pulls?state=closed&base=project%2Fdemo&per_page=100`, "--paginate", "--slurp"]]);
});

test("openPullFrom finds a same-repository pull request only", () => {
  const repo = { full_name: "o/r" };
  const { gh } = scripted([["pulls?state=open", [[
    { number: 40, head: { ref: "project/demo", sha: "f1", repo: { full_name: "fork/r" } }, base: { repo } },
    { number: 41, head: { ref: "project/demo", sha: "s1", repo }, base: { repo } },
  ]]]]);
  assert.deepEqual(gh.openPullFrom("project/demo", "main"), { number: 41, headSha: "s1" });
  const none = scripted([["pulls?state=open", [[]]]]);
  assert.equal(none.gh.openPullFrom("project/demo", "main"), null);
});

test("adrNames lists the ADR files on a branch", () => {
  const { gh, calls } = scripted([["contents/docs/adr", [{ name: "0001-a.md", type: "file" }, { name: "drafts", type: "dir" }]]]);
  assert.deepEqual(gh.adrNames("main"), ["0001-a.md"]);
  assert.deepEqual(calls, [["api", `${REPO}/contents/docs/adr?ref=main`]]);
});

test("adrNames is empty where there is no docs/adr folder", () => {
  const { gh } = scripted([["contents/docs/adr", new Error("gh api repos/{owner}/{repo}/contents/docs/adr?ref=main failed: HTTP 404: Not Found")]]);
  assert.deepEqual(gh.adrNames("main"), []);
});

test("adrNames passes on other errors", () => {
  const { gh } = scripted([["contents/docs/adr", new Error("HTTP 401: Bad credentials")]]);
  assert.throws(() => gh.adrNames("main"), /401/);
});

test("compare says how far one branch is ahead of and behind another", () => {
  const { gh, calls } = scripted([["compare/", { ahead_by: 2, behind_by: 5 }]]);
  assert.deepEqual(gh.compare("main", "project/demo"), { ahead: 2, behind: 5 });
  assert.deepEqual(calls, [["api", `${REPO}/compare/main...project/demo`]]);
});

test("rerunGate re-runs the newest feature-gate run for a commit", () => {
  const { gh, calls } = scripted([["feature-gate.yml/runs", { workflow_runs: [{ id: 77 }] }], ["POST", ""]]);
  assert.equal(gh.rerunGate("abc"), 77);
  assert.deepEqual(calls, [
    ["api", `${REPO}/actions/workflows/feature-gate.yml/runs?head_sha=abc&per_page=1`],
    ["api", "-X", "POST", `${REPO}/actions/runs/77/rerun`],
  ]);
});

test("rerunGate returns null when there is no run", () => {
  const { gh, calls } = scripted([["feature-gate.yml/runs", { workflow_runs: [] }]]);
  assert.equal(gh.rerunGate("abc"), null);
  assert.equal(calls.length, 1);
});

test("loadFeature says whether a project feature's parent is closed", () => {
  const parent = { number: 1, body: renderParentBody({ name: "Demo", slug: "demo", mode: "full", base: "project/demo" }), state: "CLOSED", labels: [] };
  const { gh } = scripted([
    ["sub_issues", [[{ number: 2, state: "closed", labels: [], body: renderSubIssueBody({ phaseId: "po", parentNumber: 1 }) }]]],
    ["issues/1", parent],
  ]);
  assert.equal(gh.loadFeature(1).closed, true);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-gh.test.mjs`
Expected: FAIL: `gh.mergedPullsInto is not a function`, and `viewPr` returns no `added`.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature-gh.mjs`, replace:

```js
        body: pr.body ?? "",
        files: files.map((f) => f.filename),
        deleted: files.filter((f) => f.status === "removed").map((f) => f.filename),
        labels: labelNames(pr.labels),
        head: pr.head?.ref ?? "",
        headSha: pr.head?.sha ?? "",
```

with:

```js
        body: pr.body ?? "",
        files: files.map((f) => f.filename),
        deleted: files.filter((f) => f.status === "removed").map((f) => f.filename),
        added: files.filter((f) => f.status === "added").map((f) => f.filename),
        labels: labelNames(pr.labels),
        head: pr.head?.ref ?? "",
        headSha: pr.head?.sha ?? "",
```

In `installer/assets/lifecycle/scripts/feature-gh.mjs`, replace:

```js
      };
    },

    commentBodies(number) {
      return list(`${REPO}/issues/${number}/comments?per_page=100`).map((c) => c.body ?? "");
    },
```

with:

```js
      };
    },

    mergedPullsInto(base) {
      return list(`${REPO}/pulls?state=closed&base=${encodeURIComponent(base)}&per_page=100`)
        .filter((pr) => pr.merged_at)
        .map((pr) => ({ number: pr.number, head: pr.head?.ref ?? "", body: pr.body ?? "", mergedAt: pr.merged_at }));
    },

    // Only a same-repository head counts, so a fork's branch of the same name is never taken for it.
    openPullFrom(head, base) {
      const pr = list(`${REPO}/pulls?state=open&base=${encodeURIComponent(base)}&per_page=100`).find(
        (p) => p.head?.ref === head && p.head?.repo?.full_name === p.base?.repo?.full_name,
      );
      return pr ? { number: pr.number, headSha: pr.head.sha } : null;
    },

    // A branch with no docs/adr folder answers 404, which means it has no ADRs.
    adrNames(ref) {
      try {
        return json([`${REPO}/contents/docs/adr?ref=${encodeURIComponent(ref)}`]).filter((f) => f.type === "file").map((f) => f.name);
      } catch (error) {
        if (/\b404\b|Not Found/.test(error.message)) return [];
        throw error;
      }
    },

    compare(base, head) {
      const result = json([`${REPO}/compare/${refPath(base)}...${refPath(head)}`]);
      return { ahead: result.ahead_by, behind: result.behind_by };
    },

    // Re-runs the newest feature-gate run for a commit, and returns its id, or null when there is none.
    rerunGate(headSha) {
      const runs = json([`${REPO}/actions/workflows/feature-gate.yml/runs?head_sha=${headSha}&per_page=1`]).workflow_runs ?? [];
      if (runs.length === 0) return null;
      runner(["api", "-X", "POST", `${REPO}/actions/runs/${runs[0].id}/rerun`]);
      return runs[0].id;
    },

    commentBodies(number) {
      return list(`${REPO}/issues/${number}/comments?per_page=100`).map((c) => c.body ?? "");
    },
```

In `installer/assets/lifecycle/scripts/feature-gh.mjs`, replace:

```js
          : [];
      });
      if (subIssues.length === 0) throw new Error(`feature #${number} has no readable sub-issues, so its gates cannot be evaluated`);
      return { number, slug: marker.slug, mode: "full", subIssues, ...(marker.base ? { base: marker.base } : {}) };
    },

    defaultBranch() {
```

with:

```js
          : [];
      });
      if (subIssues.length === 0) throw new Error(`feature #${number} has no readable sub-issues, so its gates cannot be evaluated`);
      return {
        number,
        slug: marker.slug,
        mode: "full",
        subIssues,
        ...(marker.base ? { base: marker.base, closed: parent.state === "closed" } : {}),
      };
    },

    defaultBranch() {
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 515 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): read merges, ADRs and runs for landing"
git push
```

### Task 12: The landing check in gate-pr

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature.mjs`
- Test: `installer/tests/helpers/fake-gh.mjs`
- Test: `installer/tests/project-cli.test.mjs`

**Interfaces:**

```js
// Consumes: landingReasons (Task 10); mergedPullsInto, adrNames, viewPr's added (Task 11).
// Produces (feature.mjs gate-pr): a pull request from an open feature's project branch into the default branch is
//   checked by the landing rules: "landing feature #<n> from project/<slug>: ready" (exit 0) or ": not ready" with
//   the reasons (exit 2). The gate-override label passes it, as it passes a phase pull request.
```

- [ ] **Step 1: Write the failing test**

In `installer/tests/helpers/fake-gh.mjs`, replace:

```js
    listSideIssues: guard(() => sideIssues),
    linkedPullRequests: guard((n) => linkedPrs[n] ?? []),
    viewIssue: guard((n) => issues[n] ?? { number: n, title: "", body: "", state: "open", labels: [] }),
    viewPr: guard(() => ({ deleted: [], headSha: "head", ...(pr ?? { body: "", files: [], labels: [] }) })),
    readPrFile: guard((path, sha) => {
      calls.push(["readPrFile", path, sha]);
      if (readFails) throw new Error(readFails);
```

with:

```js
    listSideIssues: guard(() => sideIssues),
    linkedPullRequests: guard((n) => linkedPrs[n] ?? []),
    viewIssue: guard((n) => issues[n] ?? { number: n, title: "", body: "", state: "open", labels: [] }),
    viewPr: guard(() => ({ deleted: [], added: [], headSha: "head", ...(pr ?? { body: "", files: [], labels: [] }) })),
    readPrFile: guard((path, sha) => {
      calls.push(["readPrFile", path, sha]);
      if (readFails) throw new Error(readFails);
```

Append to `installer/tests/project-cli.test.mjs`:

```js

// Task 12: the landing check

const ALL_PHASES = ["po", "analyst", "architect", "dev-plan", "dev-build", "user"];
const acceptedPr = { number: 30, head: "feature/demo/user", body: "Closes #15", mergedAt: "2026-12-01T10:00:00Z" };
const landingPr = (extra = {}) => ({
  body: "Closes #1",
  files: ["docs/features/demo/05-acceptance.md", "src/a.js"],
  added: [],
  labels: [],
  head: "project/demo",
  base: "main",
  defaultBranch: "main",
  ...extra,
});
const landingGh = ({ state = projectState(ALL_PHASES), merged = [acceptedPr], ...rest } = {}) => fakeGh({
  pr: landingPr(rest.pr),
  features: [projectParent(1, "demo")],
  states: { 1: state },
  merged: { "project/demo": merged },
  adrs: rest.adrs ?? {},
});

test("gate-pr passes a landing pull request once everything is accepted", () => {
  const { code, output } = run(["gate-pr", "--pr", "50"], landingGh());
  assert.equal(code, 0, output);
  assert.equal(output, "landing feature #1 from project/demo: ready");
});

test("gate-pr fails landing while a phase is unfinished", () => {
  const { code, output } = run(["gate-pr", "--pr", "50"], landingGh({ state: projectState(["po", "analyst", "architect", "dev-plan", "dev-build"]) }));
  assert.equal(code, 2);
  assert.match(output, /landing feature #1 from project\/demo: not ready\n {2}- \[User\] Docs & acceptance \(#15\) is not done\./);
});

test("gate-pr fails landing after an unaccepted merge, naming it", () => {
  const fix = { number: 31, head: "fix/typo", body: "", mergedAt: "2026-12-02T00:00:00Z" };
  const { code, output } = run(["gate-pr", "--pr", "50"], landingGh({ merged: [acceptedPr, fix] }));
  assert.equal(code, 2);
  assert.match(output, /#31 \(fix\/typo\) merged into project\/demo after acceptance/);
});

test("gate-pr ignores a sync merged after acceptance", () => {
  const sync = { number: 32, head: "feature/demo/sync-20261202", body: "", mergedAt: "2026-12-02T00:00:00Z" };
  assert.equal(run(["gate-pr", "--pr", "50"], landingGh({ merged: [acceptedPr, sync] })).code, 0);
});

test("gate-pr fails landing on an ADR number the default branch already uses", () => {
  const gh = landingGh({ pr: { added: ["docs/adr/0011-ours.md", "docs/features/demo/05-acceptance.md"] }, adrs: { main: ["0011-theirs.md"] } });
  const { code, output } = run(["gate-pr", "--pr", "50"], gh);
  assert.equal(code, 2);
  assert.match(output, /docs\/adr\/0011-ours\.md reuses ADR number 0011/);
});

test("gate-pr lets the override label through a landing", () => {
  const gh = landingGh({ state: projectState([]), pr: { labels: ["gate-override"] } });
  const { code, output } = run(["gate-pr", "--pr", "50"], gh);
  assert.equal(code, 0);
  assert.match(output, /gate-override label present/);
});

test("being behind the default branch fails nothing", () => {
  const gh = landingGh();
  gh.compare = () => ({ ahead: 3, behind: 40 });
  assert.equal(run(["gate-pr", "--pr", "50"], gh).code, 0);
});

test("a project branch into a branch other than the default is not a landing", () => {
  const gh = landingGh({ pr: { base: "release" } });
  const { output } = run(["gate-pr", "--pr", "50"], gh);
  assert.doesNotMatch(output, /landing feature/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-cli.test.mjs`
Expected: FAIL: the landing pull request is classified as a phase pull request and fails the base rule.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  getPhase,
  isAdrPath,
  isArtefactName,
  nextSkill,
  parseLiteSections,
  parseFrontmatter,
```

with:

```js
  getPhase,
  isAdrPath,
  isArtefactName,
  landingReasons,
  nextSkill,
  parseLiteSections,
  parseFrontmatter,
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  return m ? BRANCH_PHASE[m[1]] : null;
}

function gatePr(opts, { gh, out }) {
  need(opts, "pr");
  const pr = gh.viewPr(issueNumber(opts, "pr"));
  const { phasePr, slugs, closes, override } = classifyPr(pr);
  if (!phasePr) {
    out("not a phase PR: the feature gate does not apply");
    return 0;
  }
  if (override) {
    out("gate-override label present: the feature gate is not enforced. Give the reason in the Narrative sections.");
    return 0;
  }
  // feature number → the phases the PR is for (null means "its current phase").
```

with:

```js
  return m ? BRANCH_PHASE[m[1]] : null;
}

const OVERRIDDEN = "gate-override label present: the feature gate is not enforced. Give the reason in the Narrative sections.";

// A landing pull request comes from an open feature's project branch into the default branch.
function landingFeature(pr, gh) {
  const head = pr.head ?? "";
  if (!head.startsWith("project/") || pr.base !== pr.defaultBranch) return null;
  return gh.listFeatures().find((f) => parseParent(f.body)?.base === head) ?? null;
}

// Nothing lands while a phase is unfinished or in pushback, or after a change acceptance did not
// see, or with an ADR number the default branch already uses (B24, B25, B26, 0010).
function checkLanding(pr, feature, gh, out) {
  if (pr.labels.includes("gate-override")) {
    out(OVERRIDDEN);
    return 0;
  }
  const state = gh.loadFeature(feature.number);
  const reasons = landingReasons({
    state,
    merged: gh.mergedPullsInto(state.base),
    addedAdrs: (pr.added ?? []).filter(isAdrPath),
    defaultAdrNames: gh.adrNames(pr.defaultBranch),
    defaultBranch: pr.defaultBranch,
  });
  out(`landing feature #${state.number} from ${state.base}: ${reasons.length > 0 ? "not ready" : "ready"}`);
  for (const reason of reasons) out(`  - ${reason}`);
  return reasons.length > 0 ? 2 : 0;
}

function gatePr(opts, { gh, out }) {
  need(opts, "pr");
  const pr = gh.viewPr(issueNumber(opts, "pr"));
  const landing = landingFeature(pr, gh);
  if (landing) return checkLanding(pr, landing, gh, out);
  const { phasePr, slugs, closes, override } = classifyPr(pr);
  if (!phasePr) {
    out("not a phase PR: the feature gate does not apply");
    return 0;
  }
  if (override) {
    out(OVERRIDDEN);
    return 0;
  }
  // feature number → the phases the PR is for (null means "its current phase").
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 523 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): check a landing pull request in feature-gate"
git push
```

### Task 13: Reopening acceptance

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature.mjs`
- Test: `installer/tests/project-cli.test.mjs`

**Interfaces:**

```js
// Produces (feature.mjs): pushback --feature <n> --from user --to user --body-file <file>
//   for a project feature only: comments the body on the user sub-issue, reopens it and labels it pushback (0007).
//   For a trunk feature it is a usage error; any other --to that is not earlier than --from still is.
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/project-cli.test.mjs`:

```js

// Task 13: reopening acceptance

function bodyFile() {
  const cwd = tempDir();
  writeFileSync(join(cwd, "why.md"), "A fix merged after acceptance.");
  return cwd;
}

test("pushback from user to user reopens a project feature's acceptance", () => {
  const gh = fakeGh({ states: { 1: projectState(ALL_PHASES) } });
  const { code, output } = run(["pushback", "--feature", "1", "--from", "user", "--to", "user", "--body-file", "why.md"], gh, bodyFile());
  assert.equal(code, 0, output);
  assert.deepEqual(gh.calls, [["comment", 15, "A fix merged after acceptance."], ["reopen", 15], ["addLabels", 15, ["pushback"]]]);
  assert.match(output, /acceptance reopened on \[User\] Docs & acceptance \(#15\)/);
  assert.match(output, /fails until a user-phase amendment merges into project\/demo/);
  assert.match(output, /re-run feature-user in amendment mode/);
});

test("pushback from user to user is refused for a trunk feature", () => {
  const gh = fakeGh({ states: { 1: fullState(ALL_PHASES) } });
  const { code, output } = run(["pushback", "--feature", "1", "--from", "user", "--to", "user", "--body-file", "why.md"], gh, bodyFile());
  assert.equal(code, 1);
  assert.match(output, /reopens a project feature's acceptance only/);
  assert.deepEqual(gh.calls, []);
});

test("pushback to the same phase is still refused for other phases", () => {
  const { code, output } = run(["pushback", "--feature", "1", "--from", "architect", "--to", "architect", "--body-file", "why.md"], fakeGh(), bodyFile());
  assert.equal(code, 1);
  assert.match(output, /--to must be an earlier phase than --from/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-cli.test.mjs`
Expected: FAIL: `--to must be an earlier phase than --from`.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  need(opts, "feature", "from", "to");
  const from = phaseOption(opts, "from");
  const to = phaseOption(opts, "to");
  if (phaseIndex(to) >= phaseIndex(from)) throw new UsageError("--to must be an earlier phase than --from");
  const body = readBodyFile(opts, cwd);
  const n = issueNumber(opts, "feature");
  const state = gh.loadFeature(n);
  if (state.mode === "lite") {
    gh.editBody(n, untickSection(state.body, to));
    gh.comment(n, body);
```

with:

```js
  need(opts, "feature", "from", "to");
  const from = phaseOption(opts, "from");
  const to = phaseOption(opts, "to");
  const acceptance = from === "user" && to === "user";
  if (!acceptance && phaseIndex(to) >= phaseIndex(from)) throw new UsageError("--to must be an earlier phase than --from");
  const body = readBodyFile(opts, cwd);
  const n = issueNumber(opts, "feature");
  const state = gh.loadFeature(n);
  if (acceptance) return reopenAcceptance(state, body, { gh, out });
  if (state.mode === "lite") {
    gh.editBody(n, untickSection(state.body, to));
    gh.comment(n, body);
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  return 0;
}

function park(opts, { gh, out, cwd }) {
  need(opts, "feature", "title");
  const n = issueNumber(opts, "feature");
```

with:

```js
  return 0;
}

// A project feature's acceptance is reopened by pushback from the user phase to itself (0007).
function reopenAcceptance(state, body, { gh, out }) {
  if (!state.base) {
    throw new UsageError("--from user --to user reopens a project feature's acceptance only; otherwise --to must be an earlier phase than --from");
  }
  const user = findSub(state, "user");
  gh.comment(user.number, body);
  gh.reopen(user.number);
  gh.addLabels(user.number, ["pushback"]);
  out(`acceptance reopened on ${getPhase("user").title} (#${user.number}).`);
  out(`The landing check fails until a user-phase amendment merges into ${state.base}.`);
  out(`Checkpoint reached: stop and take a break, then re-run ${nextSkill("user")} in amendment mode.`);
  return 0;
}

function park(opts, { gh, out, cwd }) {
  need(opts, "feature", "title");
  const n = issueNumber(opts, "feature");
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 526 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): reopen a project feature's acceptance with pushback"
git push
```

### Task 14: Keeping the landing check fresh

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature.mjs`
- Modify: `installer/assets/lifecycle/workflows/feature-project.yml`
- Test: `installer/tests/project-cli.test.mjs`
- Test: `installer/tests/project-workflow.test.mjs`

**Interfaces:**

```js
// Consumes: openPullFrom, rerunGate (Task 11); defaultBranch (Task 3).
// Produces (feature.mjs): refresh-landing --branch <project/slug> | --issue <sub-issue>
//   re-runs the open landing pull request's feature-gate run; exit 0 when there is nothing to refresh.
// Produces (feature-project.yml): on issues [reopened, labeled] too; job refresh needs record, runs if always() and
//   either a merged pull request into project/* or a reopened or pushback-labelled issue, with actions: write.
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/project-cli.test.mjs`:

```js

// Task 14: refreshing the landing check

const landingOpen = { "project/demo": { number: 50, headSha: "land1" } };

test("refresh-landing re-runs the landing pull request's gate after a merge", () => {
  const gh = fakeGh({ openPulls: landingOpen, runs: { land1: 77 } });
  const { code, output } = run(["refresh-landing", "--branch", "project/demo"], gh);
  assert.equal(code, 0);
  assert.deepEqual(gh.calls, [["rerunGate", "land1"]]);
  assert.equal(output, "re-ran feature-gate (run 77) on landing pull request #50");
});

test("refresh-landing finds the branch from a reopened sub-issue", () => {
  const gh = fakeGh({ issues: { 15: subOf(1, "user") }, states: { 1: projectState(ALL_PHASES) }, openPulls: landingOpen, runs: { land1: 77 } });
  run(["refresh-landing", "--issue", "15"], gh);
  assert.deepEqual(gh.calls, [["rerunGate", "land1"]]);
});

test("refresh-landing does nothing for a trunk feature's sub-issue", () => {
  const gh = fakeGh({ issues: { 15: subOf(1, "user") }, states: { 1: fullState(ALL_PHASES) } });
  const { code, output } = run(["refresh-landing", "--issue", "15"], gh);
  assert.equal(code, 0);
  assert.deepEqual(gh.calls, []);
  assert.match(output, /runs on trunk; nothing to refresh/);
});

test("refresh-landing does nothing for an issue that is not a sub-issue", () => {
  const gh = fakeGh({ issues: { 30: { body: "a bug", state: "open", labels: [] } } });
  const { output } = run(["refresh-landing", "--issue", "30"], gh);
  assert.match(output, /#30 is not a phase sub-issue; nothing to refresh/);
});

test("refresh-landing does nothing without a landing pull request", () => {
  const gh = fakeGh();
  const { output } = run(["refresh-landing", "--branch", "project/demo"], gh);
  assert.deepEqual(gh.calls, []);
  assert.match(output, /no open landing pull request from project\/demo/);
});

test("refresh-landing says when the gate has not run yet", () => {
  const gh = fakeGh({ openPulls: landingOpen });
  const { output } = run(["refresh-landing", "--branch", "project/demo"], gh);
  assert.match(output, /#50 has no feature-gate run yet/);
});

test("refresh-landing needs a branch or an issue", () => {
  const { code, output } = run(["refresh-landing"], fakeGh());
  assert.equal(code, 1);
  assert.match(output, /needs --branch or --issue/);
});
```

In `installer/tests/project-workflow.test.mjs`, replace:

```js
});

test("record runs only for merged pull requests into a project branch", () => {
  assert.match(job("record"), /if: github\.event\.pull_request\.merged == true && startsWith\(github\.event\.pull_request\.base\.ref, 'project\/'\)/);
});

test("record can write only to issues", () => {
```

with:

```js
});

test("record runs only for merged pull requests into a project branch", () => {
  assert.match(job("record"), /if: github\.event_name == 'pull_request' && github\.event\.pull_request\.merged == true && startsWith\(github\.event\.pull_request\.base\.ref, 'project\/'\)/);
});

test("record can write only to issues", () => {
```

Append to `installer/tests/project-workflow.test.mjs`:

```js

// Task 14: the refresh job

test("the workflow also runs when an issue is reopened or labelled", () => {
  assert.match(CODE, /^ {2}issues:\n {4}types: \[reopened, labeled\]$/m);
});

test("refresh runs after record whatever its result, and on its own for issues", () => {
  const text = job("refresh");
  assert.match(text, /needs: record/);
  assert.match(text, /always\(\) && \(/);
  assert.match(text, /github\.event_name == 'pull_request' && github\.event\.pull_request\.merged == true && startsWith\(github\.event\.pull_request\.base\.ref, 'project\/'\)/);
  assert.match(text, /github\.event_name == 'issues' && \(github\.event\.action == 'reopened' \|\| github\.event\.label\.name == 'pushback'\)/);
});

test("refresh can write only to Actions", () => {
  assert.deepEqual(permissions(job("refresh")), { actions: "write", contents: "read", issues: "read", "pull-requests": "read" });
});

test("refresh runs refresh-landing from the default branch", () => {
  const text = job("refresh");
  assert.match(text, /ref: \$\{\{ github\.event\.repository\.default_branch \}\}/);
  assert.match(text, /refresh-landing --branch "\$BRANCH"/);
  assert.match(text, /refresh-landing --issue "\$ISSUE"/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-cli.test.mjs installer/tests/project-workflow.test.mjs`
Expected: FAIL: `refresh-landing` prints the usage line, and the workflow has no refresh job.

- [ ] **Step 3: Write the code**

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

// Re-runs the open landing pull request's feature-gate check, so it reflects a recorded merge or a
// pushback at once (B27, Q4). The project workflow calls it with --branch after a merge into a
// project branch, and with --issue when a sub-issue is reopened or labelled pushback.
function refreshLanding(opts, { gh, out }) {
  let base;
  if (opts.branch !== undefined) {
    base = opts.branch;
  } else if (opts.issue !== undefined) {
    const n = issueNumber(opts, "issue");
    const sub = parseSubIssue(gh.viewIssue(n).body);
    if (!sub?.parentNumber) {
      out(`#${n} is not a phase sub-issue; nothing to refresh`);
      return 0;
    }
    base = gh.loadFeature(sub.parentNumber).base;
    if (!base) {
      out(`feature #${sub.parentNumber} runs on trunk; nothing to refresh`);
      return 0;
    }
  } else {
    throw new UsageError("refresh-landing needs --branch or --issue");
  }
  if (!base.startsWith("project/")) {
    out(`${base} is not a project branch; nothing to refresh`);
    return 0;
  }
  const pr = gh.openPullFrom(base, gh.defaultBranch());
  if (!pr) {
    out(`no open landing pull request from ${base}; nothing to refresh`);
    return 0;
  }
  const id = gh.rerunGate(pr.headSha);
  out(id === null ? `landing pull request #${pr.number} has no feature-gate run yet; its first run will be current` : `re-ran feature-gate (run ${id}) on landing pull request #${pr.number}`);
  return 0;
}

const BRANCH_PHASE = { design: "architect", plan: "dev-plan", build: "dev-build" };

function litePhaseFromBranch(head) {
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  tick,
  "clear-pushback": clearPushback,
  "record-merge": recordMerge,
  promote,
  catalog,
};
```

with:

```js
  tick,
  "clear-pushback": clearPushback,
  "record-merge": recordMerge,
  "refresh-landing": refreshLanding,
  promote,
  catalog,
};
```

In `installer/assets/lifecycle/workflows/feature-project.yml`, replace:

```yaml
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
```

with:

```yaml
# sub-issue a merged pull request into a project/* branch names (0006). It runs on pull_request,
# never pull_request_target: a pull request from a fork gets a read-only token, so its merge is not
# recorded here, and node scripts/feature.mjs status gives the record-merge command for it.
# The refresh job re-runs the open landing pull request's feature-gate check after such a merge,
# whatever record did, and when a sub-issue is reopened or labelled pushback (0007).

name: feature-project

on:
  pull_request:
    types: [closed]
  issues:
    types: [reopened, labeled]

permissions: {}

jobs:
  record:
    if: github.event_name == 'pull_request' && github.event.pull_request.merged == true && startsWith(github.event.pull_request.base.ref, 'project/')
    runs-on: ubuntu-latest
    permissions:
      contents: read
```

Append to `installer/assets/lifecycle/workflows/feature-project.yml`:

```yaml

  refresh:
    needs: record
    if: >-
      always() && (
        (github.event_name == 'pull_request' && github.event.pull_request.merged == true && startsWith(github.event.pull_request.base.ref, 'project/')) ||
        (github.event_name == 'issues' && (github.event.action == 'reopened' || github.event.label.name == 'pushback'))
      )
    runs-on: ubuntu-latest
    permissions:
      actions: write
      contents: read
      issues: read
      pull-requests: read
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.event.repository.default_branch }}
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: |
          if [ "$EVENT" = "pull_request" ]; then
            node scripts/feature.mjs refresh-landing --branch "$BRANCH"
          else
            node scripts/feature.mjs refresh-landing --issue "$ISSUE"
          fi
        env:
          GH_TOKEN: ${{ github.token }}
          EVENT: ${{ github.event_name }}
          BRANCH: ${{ github.event.pull_request.base.ref }}
          ISSUE: ${{ github.event.issue.number }}
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 537 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): keep the landing check fresh after merges and pushback"
git push
```

### Task 15: Status after acceptance and after landing

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature.mjs`
- Test: `installer/tests/project-cli.test.mjs`

**Interfaces:**

```js
// Consumes: compare, openPullFrom, loadFeature's closed (Task 11).
// Produces (feature.mjs status --feature <n>): for a closed project feature, "landed: every commit on <base> is on
//   <default>, and the feature is done", or "closed without landing: …"; for an open one whose phases are all done,
//   the landing pull request that is open, or how to open one.
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/project-cli.test.mjs`:

```js

// Task 15: status after acceptance and after landing

test("status reports a landed project feature as done", () => {
  const gh = fakeGh({ states: { 1: { ...projectState(ALL_PHASES), closed: true } }, compare: { "main...project/demo": { ahead: 0, behind: 4 } } });
  const { code, output } = run(["status", "--feature", "1"], gh);
  assert.equal(code, 0);
  assert.equal(output, "feature #1 demo (full mode)\nbranch strategy: project, on project/demo\nlanded: every commit on project/demo is on main, and the feature is done");
});

test("status says when a project feature was closed without landing", () => {
  const gh = fakeGh({ states: { 1: { ...projectState(["po"]), closed: true } }, compare: { "main...project/demo": { ahead: 3, behind: 0 } } });
  const { output } = run(["status", "--feature", "1"], gh);
  assert.match(output, /closed without landing: project\/demo has 3 commits that main does not/);
});

test("status points an accepted project feature at landing", () => {
  const { output } = run(["status", "--feature", "1"], fakeGh({ states: { 1: projectState(ALL_PHASES) } }));
  assert.match(output, /all phases are done\nnext: land the feature: ask the feature skill to open the landing pull request from project\/demo into main/);
});

test("status names an open landing pull request", () => {
  const gh = fakeGh({ states: { 1: projectState(ALL_PHASES) }, openPulls: { "project/demo": { number: 50, headSha: "land1" } } });
  assert.match(run(["status", "--feature", "1"], gh).output, /next: landing pull request #50 is open/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-cli.test.mjs`
Expected: FAIL: status prints the phases of a landed feature instead of reporting it landed.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  const state = gh.loadFeature(n);
  out(`feature #${n} ${state.slug} (${state.mode} mode)`);
  if (state.base) out(`branch strategy: project, on ${state.base}`);
  for (const s of state.subIssues ?? []) {
    if (s.labels.includes("pushback")) out(`pushback: ${getPhase(s.phaseId).title} (#${s.number})`);
  }
```

with:

```js
  const state = gh.loadFeature(n);
  out(`feature #${n} ${state.slug} (${state.mode} mode)`);
  if (state.base) out(`branch strategy: project, on ${state.base}`);
  if (state.base && state.closed) return reportClosedProject(state, gh, out);
  for (const s of state.subIssues ?? []) {
    if (s.labels.includes("pushback")) out(`pushback: ${getPhase(s.phaseId).title} (#${s.number})`);
  }
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  const current = currentPhase(state);
  if (current === null) {
    out("all phases are done");
    return 0;
  }
  const result = evaluateGate(state, current);
```

with:

```js
  const current = currentPhase(state);
  if (current === null) {
    out("all phases are done");
    if (state.base) reportLanding(state, gh, out);
    return 0;
  }
  const result = evaluateGate(state, current);
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  return 0;
}

function gate(opts, { gh, out }) {
  need(opts, "feature", "phase");
  const phaseId = phaseOption(opts, "phase");
```

with:

```js
  return 0;
}

// B28: a project feature is done when its landing pull request has merged and closed the parent.
function reportClosedProject(state, gh, out) {
  const defaultBranch = gh.defaultBranch();
  const { ahead } = gh.compare(defaultBranch, state.base);
  if (ahead === 0) out(`landed: every commit on ${state.base} is on ${defaultBranch}, and the feature is done`);
  else out(`closed without landing: ${state.base} has ${ahead} commit${ahead === 1 ? "" : "s"} that ${defaultBranch} does not`);
  return 0;
}

function reportLanding(state, gh, out) {
  const defaultBranch = gh.defaultBranch();
  const landing = gh.openPullFrom(state.base, defaultBranch);
  if (landing) out(`next: landing pull request #${landing.number} is open; its feature-gate check says whether it can merge`);
  else out(`next: land the feature: ask the feature skill to open the landing pull request from ${state.base} into ${defaultBranch}`);
}

function gate(opts, { gh, out }) {
  need(opts, "feature", "phase");
  const phaseId = phaseOption(opts, "phase");
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 541 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): report landing and a landed feature in status"
git push
```

### Task 16: Accepting, landing and ADR numbers in the skills

**Files:**
- Modify: `installer/assets/lifecycle/skills/feature-architect/SKILL.md`
- Modify: `installer/assets/lifecycle/skills/feature-user/SKILL.md`
- Modify: `installer/assets/lifecycle/skills/feature/SKILL.md`
- Test: `installer/tests/project-skills.test.mjs`

**Interfaces:**

```js
// Produces (skill text, no code):
// feature-user: accepts the project branch, names the accepted commit, and leaves a project feature's parent open.
// feature: new sections "Landing a project feature" and "Reopening acceptance"; its description names landing.
// feature-architect: numbers a new ADR after the highest on the default branch and every origin/project/* branch.
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/project-skills.test.mjs`:

```js

// Task 16: acceptance, landing and ADR numbers

test("feature-user accepts the project branch and names the commit", () => {
  const work = section(readSkill("feature-user"), "## Work");
  assert.ok(work.includes("05-acceptance.md` names the project branch and the commit that was accepted"));
  assert.ok(work.includes("git rev-parse origin/<base>"));
});

test("feature-user leaves a project feature's parent open", () => {
  const checkpoint = section(readSkill("feature-user"), "## Checkpoint");
  assert.ok(checkpoint.includes("For a project feature, leave the parent issue open"));
  assert.ok(checkpoint.indexOf("For a trunk feature") < checkpoint.indexOf("state=closed"));
});

test("the feature skill opens a landing pull request and never merges it", () => {
  const landing = section(readSkill("feature"), "## Landing a project feature");
  for (const needle of [
    "Closes #<n>",
    "merge commit",
    "AI-Fingerprint footer",
    "no narrative-required label",
    "--jq .allow_merge_commit",
    "Carry on either way",
    '-f "head=project/<slug>" -f "base=<default>"',
    "Never merge it",
  ]) {
    assert.ok(landing.includes(needle), needle);
  }
});

test("the feature skill reopens acceptance with pushback from user to user", () => {
  const reopen = section(readSkill("feature"), "## Reopening acceptance");
  assert.ok(reopen.includes("--from user --to user"));
  assert.ok(reopen.includes("feature-user in amendment mode"));
});

test("the feature skill's description names landing", () => {
  assert.match(readSkill("feature").split("\n").find((l) => l.startsWith("description:")), /landing a feature that runs on a project branch/);
});

test("feature-architect numbers ADRs across project branches", () => {
  const work = section(readSkill("feature-architect"), "## Work");
  assert.ok(work.includes("every `origin/project/*` branch"));
  assert.ok(work.includes("git ls-tree --name-only origin/<branch> docs/adr/"));
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-skills.test.mjs`
Expected: FAIL: the new sections and sentences are missing.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/skills/feature-architect/SKILL.md`, replace:

```markdown
   - Decisions, which links to the ADRs.

   When the repo has a catalog config, Deployment and runtime also holds a Catalog guidance subsection, as Catalog consult below describes.
5. For each significant decision, write `docs/adr/NNNN-<title>.md` from `../feature/templates/adr.md`, numbering it after the highest existing file in `docs/adr/` (0001 if there are none). Link each ADR from `03-architecture.md` and from the pull request's Narrative sections. Fill in its frontmatter: `status` (proposed, accepted, superseded or deprecated), `date`, and `feature`, the parent issue number. When a new ADR replaces an earlier one, list the earlier number in the new ADR's `supersedes`, and set the earlier ADR's `status` to superseded and its `superseded-by` to the new number. An ADR for a departure from the baseline starts its Context by naming the baseline line it departs from.
6. Show the architecture, take the user's steering, and regenerate it until they accept it. Tick the exit criteria as they are met.

## Catalog consult
```

with:

```markdown
   - Decisions, which links to the ADRs.

   When the repo has a catalog config, Deployment and runtime also holds a Catalog guidance subsection, as Catalog consult below describes.
5. For each significant decision, write `docs/adr/NNNN-<title>.md` from `../feature/templates/adr.md`, numbering it after the highest existing file in `docs/adr/` (0001 if there are none). When the repo has project branches, numbers are shared across them: run `git fetch origin`, list `docs/adr/` on the default branch and on every `origin/project/*` branch (`git ls-tree --name-only origin/<branch> docs/adr/`), and number after the highest of them all. The landing check fails an ADR whose number the default branch already uses. Link each ADR from `03-architecture.md` and from the pull request's Narrative sections. Fill in its frontmatter: `status` (proposed, accepted, superseded or deprecated), `date`, and `feature`, the parent issue number. When a new ADR replaces an earlier one, list the earlier number in the new ADR's `supersedes`, and set the earlier ADR's `status` to superseded and its `superseded-by` to the new number. An ADR for a departure from the baseline starts its Context by naming the baseline line it departs from.
6. Show the architecture, take the user's steering, and regenerate it until they accept it. Tick the exit criteria as they are met.

## Catalog consult
```

In `installer/assets/lifecycle/skills/feature-user/SKILL.md`, replace:

```markdown
   - a scripted walkthrough in `05-acceptance.md`: numbered steps, each with its expected result;
   - an executable acceptance test that automates the same scenario, in the repo's test suite and following its conventions.
5. For each quality attribute id, write an acceptance check: an executable check in the repo's test suite where the attribute can be measured (a load test, an accessibility scan, a security check), otherwise a scripted inspection with its expected result in `05-acceptance.md`.
6. Run both layers, and the quality attribute checks, in each environment: first in a local build, then in the deployed environment from the runbook. In each environment:
   1. The person acting as user follows each walkthrough and says pass or fail for every step. Record the results.
   2. Once their walkthrough has passed, show them the executable test and ask them to approve it. Then run it and record the result.
   3. Follow each scripted inspection and say pass or fail, then run each executable quality attribute check. Record the results.
```

with:

```markdown
   - a scripted walkthrough in `05-acceptance.md`: numbered steps, each with its expected result;
   - an executable acceptance test that automates the same scenario, in the repo's test suite and following its conventions.
5. For each quality attribute id, write an acceptance check: an executable check in the repo's test suite where the attribute can be measured (a load test, an accessibility scan, a security check), otherwise a scripted inspection with its expected result in `05-acceptance.md`.
6. Run both layers, and the quality attribute checks, in each environment: first in a local build, then in the deployed environment from the runbook. For a project feature, both are built from its project branch, deployed by the repo's own means, and `05-acceptance.md` names the project branch and the commit that was accepted (`git rev-parse origin/<base>`). In each environment:
   1. The person acting as user follows each walkthrough and says pass or fail for every step. Record the results.
   2. Once their walkthrough has passed, show them the executable test and ask them to approve it. Then run it and record the result.
   3. Follow each scripted inspection and say pass or fail, then run each executable quality attribute check. Record the results.
```

In `installer/assets/lifecycle/skills/feature-user/SKILL.md`, replace:

````markdown

## Checkpoint

Open the phase pull request, or in lite mode the build pull request, as persona-common describes. Post a handoff that summarises the acceptance results. Then stop and suggest a break. Once the pull request has merged and `node scripts/feature.mjs status --feature <n>` reports that all phases are done, post a completion comment and close the parent issue. Replace `<n>` with its issue number.

```sh
gh api -X POST 'repos/{owner}/{repo}/issues/<n>/comments' -f 'body=All phases done.'
````

with:

````markdown

## Checkpoint

Open the phase pull request, or in lite mode the build pull request, as persona-common describes. Post a handoff that summarises the acceptance results. Then stop and suggest a break.

For a project feature, leave the parent issue open when all phases are done: its landing pull request closes it when it merges into the default branch, and the landing check needs the feature open. Say that the next step is landing, through the feature skill.

For a trunk feature, once the pull request has merged and `node scripts/feature.mjs status --feature <n>` reports that all phases are done, post a completion comment and close the parent issue. Replace `<n>` with its issue number.

```sh
gh api -X POST 'repos/{owner}/{repo}/issues/<n>/comments' -f 'body=All phases done.'
````

In `installer/assets/lifecycle/skills/feature/SKILL.md`, replace:

```markdown
---
name: feature
description: Use when starting a new feature, asking where a feature is, resuming one after a break, recording pushback against an earlier phase, or promoting a lite feature to full mode. It is the entry point to the persona workflow of product owner, analyst, architect, developer and user.
---

# Feature
```

with:

```markdown
---
name: feature
description: Use when starting a new feature, asking where a feature is, resuming one after a break, recording pushback against an earlier phase, promoting a lite feature to full mode, or landing a feature that runs on a project branch, or reopening its acceptance. It is the entry point to the persona workflow of product owner, analyst, architect, developer and user.
---

# Feature
```

In `installer/assets/lifecycle/skills/feature/SKILL.md`, replace:

```markdown
3. Run `node scripts/feature.mjs pushback --feature <n> --from <finding phase> --to <earlier phase> --body-file <file>`.
4. This is a checkpoint. Stop, suggest a break, and say that the next step is the earlier role's skill in amendment mode.

## Promoting a lite feature to full mode

1. Run `node scripts/feature.mjs promote --feature <n>`. It creates the sub-issues, closes the ones whose sections are done, and lists the numbered files.
```

with:

````markdown
3. Run `node scripts/feature.mjs pushback --feature <n> --from <finding phase> --to <earlier phase> --body-file <file>`.
4. This is a checkpoint. Stop, suggest a break, and say that the next step is the earlier role's skill in amendment mode.

## Landing a project feature

A project feature reaches the default branch through one landing pull request, once its user phase is done. It may be opened at any time; its feature-gate check decides when it can merge.

1. Run `node scripts/feature.mjs status --feature <n>`. It names the project branch, and says whether a landing pull request is already open; if one is, show it and stop.
2. Check whether the repository allows merge commits: `gh api 'repos/{owner}/{repo}' --jq .allow_merge_commit`. If it prints `false`, warn the user that a squash or rebase landing drops the branch's commits, and with them the merge commits its decision history cites, and suggest allowing merge commits in the repository's settings. Carry on either way.
3. Run `git fetch origin`, then compute the fingerprint as AGENTS.md describes, with the project branch as `HEAD` and the default branch as `<base>`: `git merge-base origin/<default> origin/project/<slug>`, then hash `git diff` from that merge base to `origin/project/<slug>`.
4. Write the body to a scratch file. It starts with `Closes #<n>`, asks the reviewer to land it with a merge commit, and ends with the AI-Fingerprint footer. It carries no Narrative sections, because each phase's decisions are already recorded.
5. Open it with the REST API, with `head=project/<slug>` and `base=<default>`, and add no narrative-required label:

   ```sh
   gh api -X POST 'repos/{owner}/{repo}/pulls' \
     -f "title=Land feature: <name>" -f "head=project/<slug>" -f "base=<default>" -F "body=@$body_file"
   ```

6. Stop. Never merge it. Tell the user its number, and that its feature-gate check fails while any phase is unfinished or in pushback, or while anything merged into the project branch after acceptance.

## Reopening acceptance

When a pull request other than a sync or a narrative proposal merges into a project branch after acceptance, the landing check names it. To accept again:

1. Fill in `templates/pushback.md`, saying which merges acceptance did not see. Write it to a scratch file.
2. Run `node scripts/feature.mjs pushback --feature <n> --from user --to user --body-file <file>`.
3. This is a checkpoint. Stop, suggest a break, and say that the next step is feature-user in amendment mode. Its amendment pull request into the project branch is the new acceptance.

## Promoting a lite feature to full mode

1. Run `node scripts/feature.mjs promote --feature <n>`. It creates the sub-issues, closes the ones whose sections are done, and lists the numbered files.
````

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 547 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): describe landing, reopening acceptance and shared ADR numbers"
git push
```

When the last task is committed and CI is green, post a handoff naming the next increment, and stop.
