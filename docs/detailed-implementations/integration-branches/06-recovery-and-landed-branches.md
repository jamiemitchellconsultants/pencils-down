# 06 — Recovery and landed branches (Tasks 21–22)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment delivers the P2 behaviours: a landed branch refuses new work, and `status` shows how far behind the branch is and any merge the workflow did not record. It delivers B10, B29 and B38. It depends on increments 01 to 03. When it is done, every behaviour is delivered.

### Task 21: A landed branch takes no more work

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature.mjs`
- Test: `installer/tests/project-cli.test.mjs`

**Interfaces:**

```js
// Produces (feature.mjs gate-pr): any pull request into a project/* branch that no open feature runs on fails with
//   "<base> takes no more work: its feature has landed or been closed. New work needs a new feature." (B29)
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/project-cli.test.mjs`:

```js

// Task 21: a landed branch takes no more work

test("gate-pr fails any pull request into a landed project branch", () => {
  const gh = fakeGh({ pr: { body: "Fix", files: ["src/a.js"], labels: [], head: "fix/late", base: "project/demo", defaultBranch: "main" }, features: [trunkParent] });
  const { code, output } = run(["gate-pr", "--pr", "70"], gh);
  assert.equal(code, 2);
  assert.equal(output, "project/demo takes no more work: its feature has landed or been closed. New work needs a new feature.");
});

test("gate-pr fails a sync into a landed project branch", () => {
  const gh = fakeGh({ pr: syncPr(["README.md"]), features: [] });
  assert.equal(run(["gate-pr", "--pr", "70"], gh).code, 2);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-cli.test.mjs`
Expected: FAIL: both pull requests into a landed branch exit 0.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  return reasons.length > 0 ? 2 : 0;
}

const SYNC_HEAD = /^feature\/([a-z0-9-]+)\/sync-/;

// A sync pull request brings the default branch into feature/<slug>/sync-* and then into project/<slug>.
```

with:

```js
  return reasons.length > 0 ? 2 : 0;
}

// A project branch that no open feature runs on belongs to a landed or closed feature (B29).
function isLandedBranch(pr, gh) {
  const base = pr.base ?? "";
  return base.startsWith("project/") && !gh.listFeatures().some((f) => parseParent(f.body)?.base === base);
}

const SYNC_HEAD = /^feature\/([a-z0-9-]+)\/sync-/;

// A sync pull request brings the default branch into feature/<slug>/sync-* and then into project/<slug>.
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  const pr = gh.viewPr(issueNumber(opts, "pr"));
  const landing = landingFeature(pr, gh);
  if (landing) return checkLanding(pr, landing, gh, out);
  if (isSync(pr)) return checkSync(pr, gh, out);
  const { phasePr, slugs, closes, override } = classifyPr(pr);
  if (!phasePr) {
```

with:

```js
  const pr = gh.viewPr(issueNumber(opts, "pr"));
  const landing = landingFeature(pr, gh);
  if (landing) return checkLanding(pr, landing, gh, out);
  if (isLandedBranch(pr, gh)) {
    out(`${pr.base} takes no more work: its feature has landed or been closed. New work needs a new feature.`);
    return 2;
  }
  if (isSync(pr)) return checkSync(pr, gh, out);
  const { phasePr, slugs, closes, override } = classifyPr(pr);
  if (!phasePr) {
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 574 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): refuse new work on a landed project branch"
git push
```

### Task 22: How far behind, and merges the workflow missed

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature.mjs`
- Test: `installer/tests/project-cli.test.mjs`

**Interfaces:**

```js
// Consumes: compare (Task 11); linkedPullRequests.
// Produces (feature.mjs status --feature <n>), for an open project feature only:
//   "<base> is <n> commits behind <default>" or "<base> is up to date with <default>" (B38), and, when the current
//   phase's sub-issue has a merged linked pull request and no pushback label,
//   "unrecorded merge: …" then "next: record it with node scripts/feature.mjs record-merge --pr <n>" (B10).
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/project-cli.test.mjs`:

```js

// Task 22: how far behind, and merges the workflow missed

test("status says how far the project branch is behind the default branch", () => {
  const gh = fakeGh({ states: { 1: projectState(["po"]) }, compare: { "main...project/demo": { ahead: 4, behind: 12 } } });
  assert.match(run(["status", "--feature", "1"], gh).output, /^project\/demo is 12 commits behind main$/m);
});

test("status says when the project branch is up to date", () => {
  assert.match(run(["status", "--feature", "1"], fakeGh({ states: { 1: projectState(["po"]) } })).output, /^project\/demo is up to date with main$/m);
});

test("status finds a merge the workflow did not record and gives the command", () => {
  const gh = fakeGh({ states: { 1: projectState(["po"]) }, linkedPrs: { 11: [{ number: 7, state: "merged" }] } });
  const { code, output } = run(["status", "--feature", "1"], gh);
  assert.equal(code, 0);
  assert.match(output, /unrecorded merge: #7 has merged, but \[Analyst\] Behaviours \(#11\) is still open\nnext: record it with node scripts\/feature\.mjs record-merge --pr 7$/);
});

test("status does not offer to record a pushback sub-issue's earlier merge", () => {
  const state = projectState(["po"], { analyst: { labels: ["phase:analyst", "pushback"] } });
  const gh = fakeGh({ states: { 1: state }, linkedPrs: { 11: [{ number: 7, state: "merged" }] } });
  assert.doesNotMatch(run(["status", "--feature", "1"], gh).output, /unrecorded merge/);
});

test("status never reports unrecorded merges for a trunk feature", () => {
  const gh = fakeGh({ states: { 1: fullState(["po"]) }, linkedPrs: { 11: [{ number: 7, state: "merged" }] } });
  assert.doesNotMatch(run(["status", "--feature", "1"], gh).output, /unrecorded merge|behind/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-cli.test.mjs`
Expected: FAIL: status prints neither line.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  out(`feature #${n} ${state.slug} (${state.mode} mode)`);
  if (state.base) out(`branch strategy: project, on ${state.base}`);
  if (state.base && state.closed) return reportClosedProject(state, gh, out);
  for (const s of state.subIssues ?? []) {
    if (s.labels.includes("pushback")) out(`pushback: ${getPhase(s.phaseId).title} (#${s.number})`);
  }
```

with:

```js
  out(`feature #${n} ${state.slug} (${state.mode} mode)`);
  if (state.base) out(`branch strategy: project, on ${state.base}`);
  if (state.base && state.closed) return reportClosedProject(state, gh, out);
  if (state.base) reportBehind(state, gh, out);
  for (const s of state.subIssues ?? []) {
    if (s.labels.includes("pushback")) out(`pushback: ${getPhase(s.phaseId).title} (#${s.number})`);
  }
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  const linked = currentSub ? gh.linkedPullRequests(currentSub.number) : [];
  for (const pr of linked) out(`pull request: #${pr.number} (${pr.state})`);
  const waiting = linked.find((pr) => pr.state === "open");
  if (waiting) out(`next: wait for review of #${waiting.number}, then merge it`);
  else out(result.open ? `next: run the ${nextSkill(current)} skill` : "next: the gate is closed, because:");
  for (const reason of result.reasons) out(`  - ${reason}`);
```

with:

```js
  const linked = currentSub ? gh.linkedPullRequests(currentSub.number) : [];
  for (const pr of linked) out(`pull request: #${pr.number} (${pr.state})`);
  const waiting = linked.find((pr) => pr.state === "open");
  // B10: a merge into the project branch that the workflow did not record, for example from a fork.
  // A sub-issue reopened by pushback still links its earlier merged pull request, so it is skipped.
  const recoverable = state.base && currentSub && !currentSub.labels.includes("pushback");
  const unrecorded = recoverable ? linked.find((pr) => pr.state === "merged") : undefined;
  if (unrecorded) {
    out(`unrecorded merge: #${unrecorded.number} has merged, but ${getPhase(current).title} (#${currentSub.number}) is still open`);
    out(`next: record it with node scripts/feature.mjs record-merge --pr ${unrecorded.number}`);
    return 0;
  }
  if (waiting) out(`next: wait for review of #${waiting.number}, then merge it`);
  else out(result.open ? `next: run the ${nextSkill(current)} skill` : "next: the gate is closed, because:");
  for (const reason of result.reasons) out(`  - ${reason}`);
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
  return 0;
}

function reportLanding(state, gh, out) {
  const defaultBranch = gh.defaultBranch();
  const landing = gh.openPullFrom(state.base, defaultBranch);
```

with:

```js
  return 0;
}

// B38: how far the project branch is behind the default branch. Being behind fails nothing (B37).
function reportBehind(state, gh, out) {
  const defaultBranch = gh.defaultBranch();
  const { behind } = gh.compare(defaultBranch, state.base);
  out(behind === 0 ? `${state.base} is up to date with ${defaultBranch}` : `${state.base} is ${behind} commit${behind === 1 ? "" : "s"} behind ${defaultBranch}`);
}

function reportLanding(state, gh, out) {
  const defaultBranch = gh.defaultBranch();
  const landing = gh.openPullFrom(state.base, defaultBranch);
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 579 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): show how far behind a project branch is, and unrecorded merges"
git push
```

When the last task is committed and CI is green, post the handoff to the user phase, as feature-dev's build step describes, and stop.
