# 05 — Keeping a project branch current (Task 20)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment recognises a `SyncPullRequest` in `feature-gate` and describes syncing in the feature skill. It delivers B35, B36 and B37. It depends on increments 01 and 02. When it is done, every P1 behaviour is delivered.

### Task 20: Sync pull requests

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-lib.mjs`
- Modify: `installer/assets/lifecycle/scripts/feature.mjs`
- Modify: `installer/assets/lifecycle/skills/feature/SKILL.md`
- Test: `installer/tests/project-cli.test.mjs`
- Test: `installer/tests/project-skills.test.mjs`

**Interfaces:**

```js
// Produces (feature.mjs gate-pr): a pull request from feature/<slug>/sync-* into project/<slug> is not a phase pull
//   request; only the frontmatter of what it brings is checked, each ADR against the feature it names (B36).
// checkAdr with an empty features list now asks for "the number of the feature that wrote it".
// feature skill: new section "Keeping a project branch current".
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/project-cli.test.mjs`:

```js

// Task 20: sync pull requests

const adrText = (feature) => `---\nstatus: accepted\ndate: 2026-12-01\nfeature: ${feature}\n---\n# ADR\n`;
const otherVision = "---\nfeature: 2\nslug: other\nphase: po\n---\n";
const syncPr = (files, extra = {}) => ({
  body: "Bring main into project/demo",
  files,
  labels: [],
  head: "feature/demo/sync-20261205",
  base: "project/demo",
  defaultBranch: "main",
  ...extra,
});

test("gate-pr checks a sync's frontmatter only, each file against its own feature", () => {
  const gh = fakeGh({
    pr: syncPr(["docs/features/other/01-vision.md", "docs/adr/0011-other.md", "src/a.js"]),
    features: [projectParent(1, "demo"), trunkParent],
    states: { 1: projectState(["po"]) },
    prFiles: { "docs/features/other/01-vision.md": otherVision, "docs/adr/0011-other.md": adrText(2) },
  });
  const { code, output } = run(["gate-pr", "--pr", "60"], gh);
  assert.equal(code, 0, output);
  assert.equal(output, "sync pull request into project/demo: not a phase pull request, so only frontmatter is checked\nfrontmatter: ok");
});

test("gate-pr fails a sync that brings invalid frontmatter", () => {
  const gh = fakeGh({
    pr: syncPr(["docs/adr/0011-other.md"]),
    features: [projectParent(1, "demo")],
    prFiles: { "docs/adr/0011-other.md": "---\nstatus: accepted\ndate: 2026-12-01\n---\n" },
  });
  const { code, output } = run(["gate-pr", "--pr", "60"], gh);
  assert.equal(code, 2);
  assert.match(output, /docs\/adr\/0011-other\.md: feature is missing, expected the number of the feature that wrote it\./);
});

test("a sync head into another feature's branch is not a sync", () => {
  const gh = fakeGh({ pr: syncPr(["README.md"], { base: "project/other" }), features: [projectParent(2, "other")] });
  assert.match(run(["gate-pr", "--pr", "60"], gh).output, /not a phase PR/);
});

test("a phase pull request into a branch behind the default branch passes", () => {
  const gh = gateGh("project/demo", projectState(["po", "analyst"]));
  gh.compare = () => ({ ahead: 1, behind: 25 });
  assert.equal(run(["gate-pr", "--pr", "9"], gh).code, 0);
});
```

Append to `installer/tests/project-skills.test.mjs`:

```js

// Task 20: syncing is described, never forced

test("the feature skill syncs only when asked, and leaves conflicts to people", () => {
  const sync = section(readSkill("feature"), "## Keeping a project branch current");
  for (const needle of [
    "Only when the feature owner asks; nothing syncs on its own or on a schedule",
    "feature/<slug>/sync-<yyyymmdd>",
    "git merge origin/<default>",
    "do not resolve them",
    "git diff --name-only --diff-filter=U",
    "into `project/<slug>`",
    "never reopens acceptance",
  ]) {
    assert.ok(sync.includes(needle), needle);
  }
});

test("no kit workflow runs on a schedule", () => {
  for (const name of ["feature-gate.yml", "feature-project.yml"]) {
    assert.doesNotMatch(readFileSync(join(ASSETS, "lifecycle/workflows", name), "utf8"), /schedule:/);
  }
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/project-cli.test.mjs installer/tests/project-skills.test.mjs`
Expected: FAIL: the sync is treated as a phase pull request, and the sync section is missing.

- [ ] **Step 3: Write the code**

In `installer/assets/lifecycle/scripts/feature-lib.mjs`, replace:

```js
  }
  if (!DATE.test(fields.date ?? "")) reasons.push(`${path}: date is ${fields.date ?? "missing"}, expected YYYY-MM-DD.`);
  if (!features.map(String).includes(fields.feature)) {
    reasons.push(`${path}: feature is ${fields.feature ?? "missing"}, expected ${features.map((n) => `#${n}`).join(" or ")}.`);
  }
  for (const id of asList(fields.supersedes)) {
    if (!ADR_ID.test(id)) reasons.push(`${path}: supersedes entry ${id} is not a four-digit ADR number.`);
```

with:

```js
  }
  if (!DATE.test(fields.date ?? "")) reasons.push(`${path}: date is ${fields.date ?? "missing"}, expected YYYY-MM-DD.`);
  if (!features.map(String).includes(fields.feature)) {
    const wanted = features.length > 0 ? features.map((n) => `#${n}`).join(" or ") : "the number of the feature that wrote it";
    reasons.push(`${path}: feature is ${fields.feature ?? "missing"}, expected ${wanted}.`);
  }
  for (const id of asList(fields.supersedes)) {
    if (!ADR_ID.test(id)) reasons.push(`${path}: supersedes entry ${id} is not a four-digit ADR number.`);
```

In `installer/assets/lifecycle/scripts/feature.mjs`, replace:

```js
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
```

with:

```js
  return reasons.length > 0 ? 2 : 0;
}

const SYNC_HEAD = /^feature\/([a-z0-9-]+)\/sync-/;

// A sync pull request brings the default branch into feature/<slug>/sync-* and then into project/<slug>.
function isSync(pr) {
  const m = (pr.head ?? "").match(SYNC_HEAD);
  return m !== null && pr.base === projectBranchFor(m[1]);
}

// A sync carries other features' artefacts and ADRs from the default branch, so it is not a phase
// pull request: only the frontmatter of what it brings is checked, each file against its own feature (B36).
function checkSync(pr, gh, out) {
  out(`sync pull request into ${pr.base}: not a phase pull request, so only frontmatter is checked`);
  const featureOfSlug = new Map(gh.listFeatures().flatMap((f) => {
    const marker = parseParent(f.body);
    return marker ? [[marker.slug, f.number]] : [];
  }));
  const reasons = [];
  const deleted = new Set(pr.deleted ?? []);
  for (const path of pr.files.filter((f) => !deleted.has(f))) {
    const m = path.match(FEATURE_FILE);
    if (m && featureOfSlug.has(m[1]) && isArtefactName(m[2])) {
      const feature = { number: featureOfSlug.get(m[1]), slug: m[1] };
      reasons.push(...checkFeatureArtefact({ path, text: gh.readPrFile(path, pr.headSha), feature }));
    } else if (isAdrPath(path)) {
      const text = gh.readPrFile(path, pr.headSha);
      const own = parseFrontmatter(text)?.fields?.feature;
      reasons.push(...checkAdr({ path, text, features: /^\d+$/.test(own ?? "") ? [own] : [] }));
    }
  }
  reportFrontmatter(reasons, out);
  return reasons.length > 0 ? 2 : 0;
}

function gatePr(opts, { gh, out }) {
  need(opts, "pr");
  const pr = gh.viewPr(issueNumber(opts, "pr"));
  const landing = landingFeature(pr, gh);
  if (landing) return checkLanding(pr, landing, gh, out);
  if (isSync(pr)) return checkSync(pr, gh, out);
  const { phasePr, slugs, closes, override } = classifyPr(pr);
  if (!phasePr) {
    out("not a phase PR: the feature gate does not apply");
```

In `installer/assets/lifecycle/skills/feature/SKILL.md`, replace:

```markdown
3. Run `node scripts/feature.mjs pushback --feature <n> --from <finding phase> --to <earlier phase> --body-file <file>`.
4. This is a checkpoint. Stop, suggest a break, and say that the next step is the earlier role's skill in amendment mode.

## Landing a project feature

A project feature reaches the default branch through one landing pull request, once its user phase is done. It may be opened at any time; its feature-gate check decides when it can merge.
```

with:

```markdown
3. Run `node scripts/feature.mjs pushback --feature <n> --from <finding phase> --to <earlier phase> --body-file <file>`.
4. This is a checkpoint. Stop, suggest a break, and say that the next step is the earlier role's skill in amendment mode.

## Keeping a project branch current

Only when the feature owner asks; nothing syncs on its own or on a schedule, and being behind fails no check. `node scripts/feature.mjs status --feature <n>` says how far behind the branch is.

1. Run `git fetch origin`, then `git switch -c feature/<slug>/sync-<yyyymmdd> origin/project/<slug>`, using today's date.
2. Run `git merge origin/<default>`. If it stops on conflicts, do not resolve them: name the conflicting files (`git diff --name-only --diff-filter=U`), and leave them for the people who own them. Stop there.
3. Push, and open a sync pull request into `project/<slug>` with the REST API, as persona-common describes, with the AI-Fingerprint footer computed against `origin/project/<slug>`. It closes no issue and carries no Narrative sections.
4. It is reviewed and merged like any other pull request into the project branch. It never reopens acceptance.

## Landing a project feature

A project feature reaches the default branch through one landing pull request, once its user phase is done. It may be opened at any time; its feature-gate check decides when it can merge.
```

- [ ] **Step 4: Run the whole suite to verify it passes**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, 572 tests, 0 failures. Run `node scripts/check-ontology-terms.mjs` too when the task changed any Markdown; expected: OK.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(lifecycle): sync the default branch into a project branch"
git push
```

When the last task is committed and CI is green, post a handoff naming the next increment, and stop.
