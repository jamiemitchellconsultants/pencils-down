import { test } from "node:test";
import assert from "node:assert/strict";
import { AUTH_HINT, closesIssue, makeGh, runGh } from "../assets/lifecycle/scripts/feature-gh.mjs";
import { renderParentBody, renderSubIssueBody } from "../assets/lifecycle/scripts/feature-lib.mjs";

const REPO = "repos/{owner}/{repo}";
const REPO_URL = "https://api.github.com/repos/o/r";
const featureList = `${REPO}/issues?labels=feature&state=open&per_page=100`;
const sideIssueList = `${REPO}/issues?labels=side-issue&state=open&per_page=100`;

// responses: [[substring of the joined args, string or JSON-able value], ...]; first match wins.
function scripted(responses) {
  const calls = [];
  const runner = (args) => {
    calls.push(args);
    const joined = args.join(" ");
    const hit = responses.find(([match]) => joined.includes(match));
    if (!hit) throw new Error(`unexpected gh ${joined}`);
    return typeof hit[1] === "string" ? hit[1] : JSON.stringify(hit[1]);
  };
  return { calls, gh: makeGh(runner) };
}

const fullParent = { number: 1, title: "Feature: Demo", body: renderParentBody({ name: "Demo", slug: "demo", mode: "full" }), state: "OPEN", labels: [{ name: "feature" }] };

test("runGh adds the authentication hint", () => {
  const exec = () => {
    const error = new Error("exit 1");
    error.stderr = "HTTP 401: Bad credentials";
    throw error;
  };
  assert.throws(
    () => runGh(["api", `${REPO}/issues/1`], exec),
    (e) => e.message.includes("HTTP 401") && e.message.includes(AUTH_HINT),
  );
});

test("createIssue posts title, body, labels and assignee and returns the new number", () => {
  const { gh, calls } = scripted([[`POST ${REPO}/issues`, { number: 12 }]]);
  assert.equal(gh.createIssue({ title: "T=1", body: "@body", labels: ["a", "b"], assignee: "alice" }), 12);
  assert.deepEqual(calls, [[
    "api", "-X", "POST", `${REPO}/issues`, "-f", "title=T=1", "-f", "body=@body",
    "-f", "labels[]=a", "-f", "labels[]=b", "-f", "assignees[]=alice",
  ]]);
});

test("createIssue resolves @me to the authenticated login", () => {
  const { gh, calls } = scripted([
    ["user --jq .login", "alice\n"],
    [`POST ${REPO}/issues`, { number: 12 }],
  ]);
  assert.equal(gh.createIssue({ title: "T", body: "B", assignee: "@me" }), 12);
  assert.deepEqual(calls, [
    ["api", "user", "--jq", ".login"],
    ["api", "-X", "POST", `${REPO}/issues`, "-f", "title=T", "-f", "body=B", "-f", "assignees[]=alice"],
  ]);
});

test("addSubIssue posts the child's id to the parent", () => {
  const { gh, calls } = scripted([
    ["issues/11 --jq .id", "987654\n"],
    ["sub_issues", "{}"],
  ]);
  gh.addSubIssue(10, 11);
  assert.deepEqual(calls, [
    ["api", `${REPO}/issues/11`, "--jq", ".id"],
    ["api", "-X", "POST", `${REPO}/issues/10/sub_issues`, "-F", "sub_issue_id=987654"],
  ]);
});

test("loadFeature reads a full feature's sub-issues", () => {
  const { gh, calls } = scripted([
    ["issues/1/sub_issues", [[
      { number: 10, state: "closed", labels: [{ name: "phase:po" }], body: renderSubIssueBody({ phaseId: "po", parentNumber: 1 }) },
    ], [
      { number: 99, state: "open", labels: [], body: "unrelated" },
    ]]],
    ["issues/1", fullParent],
  ]);
  const state = gh.loadFeature(1);
  assert.deepEqual(calls, [
    ["api", `${REPO}/issues/1`],
    ["api", `${REPO}/issues/1/sub_issues`, "--paginate", "--slurp"],
  ]);
  assert.equal(state.mode, "full");
  assert.equal(state.slug, "demo");
  assert.deepEqual(
    state.subIssues.map((s) => [s.phaseId, s.number, s.state, s.labels]),
    [["po", 10, "closed", ["phase:po"]]],
  );
});

test("loadFeature refuses a feature with no readable sub-issues", () => {
  const { gh } = scripted([
    ["issues/1/sub_issues", [[]]],
    ["issues/1", fullParent],
  ]);
  assert.throws(() => gh.loadFeature(1), /no readable sub-issues/);
});

test("loadFeature returns a lite feature's body", () => {
  const body = renderParentBody({ name: "Demo", slug: "demo", mode: "lite" });
  const { gh, calls } = scripted([["issues/3", { number: 3, title: "Feature: Demo", body, state: "OPEN", labels: [{ name: "feature" }] }]]);
  assert.deepEqual(gh.loadFeature(3), { number: 3, slug: "demo", mode: "lite", body, labels: ["feature"] });
  assert.deepEqual(calls, [["api", `${REPO}/issues/3`]]);
});

test("loadFeature rejects an issue without the feature marker", () => {
  const { gh } = scripted([["issues/4", { number: 4, title: "Bug", body: "text", state: "OPEN", labels: [] }]]);
  assert.throws(() => gh.loadFeature(4), /not a feature issue/);
});

test("listFeatures reads all pages and skips pull requests", () => {
  const { gh, calls } = scripted([[featureList, [
    [{ number: 1, title: "Feature: Demo", body: "feature body", state: "open" }],
    [{ number: 8, title: "a PR", body: "", pull_request: {} }, { number: 9, title: "Feature: Next", body: null }],
  ]]]);
  assert.deepEqual(gh.listFeatures(), [
    { number: 1, title: "Feature: Demo", body: "feature body" },
    { number: 9, title: "Feature: Next", body: "" },
  ]);
  assert.deepEqual(calls, [["api", featureList, "--paginate", "--slurp"]]);
});

test("listSideIssues keeps only issues for this feature and skips pull requests", () => {
  const marker = "Side issue of #12, noticed during [PO] Vision.";
  const { gh, calls } = scripted([[sideIssueList, [
    [{ number: 7, title: "a", body: marker }],
    [
      { number: 8, title: "b", body: "Side issue of #123, noticed during [PO] Vision." },
      { number: 9, title: "a PR", body: marker, pull_request: {} },
    ],
  ]]]);
  assert.deepEqual(gh.listSideIssues(12), [{ number: 7, title: "a" }]);
  assert.deepEqual(calls, [["api", sideIssueList, "--paginate", "--slurp"]]);
});

test("linkedPullRequests returns distinct same-repo pull requests whose body closes the issue", () => {
  const issueUrl = "https://github.com/o/r/issues/14";
  const timeline = `${REPO}/issues/14/timeline?per_page=100`;
  const reference = (number, body, extra = {}) => ({
    event: "cross-referenced",
    source: { issue: { number, body, state: "OPEN", repository_url: REPO_URL, pull_request: { merged_at: null }, ...extra } },
  });
  const { gh, calls } = scripted([
    [timeline, [
      [reference(30, "Closes #14\n\nbody"), reference(30, "Closes #14"), { event: "cross-referenced" }],
      [
        reference(31, "Fixes #14", { state: "closed", pull_request: { merged_at: "2026-11-30T00:00:00Z" } }),
        reference(32, "Mentions #14 only"),
        reference(33, "Closes #14", { repository_url: "https://api.github.com/repos/o/other" }),
        reference(34, "Closes #14", { pull_request: undefined }),
        reference(35, `resolves ${issueUrl}`),
        reference(36, "Closes #14", { state: "CLOSED" }),
        { ...reference(37, "Closes #14"), event: "labeled" },
      ],
    ]],
    ["issues/14", { repository_url: REPO_URL, html_url: issueUrl }],
  ]);
  assert.deepEqual(gh.linkedPullRequests(14), [
    { number: 30, state: "open" },
    { number: 31, state: "merged" },
    { number: 35, state: "open" },
    { number: 36, state: "closed" },
  ]);
  assert.deepEqual(calls, [
    ["api", `${REPO}/issues/14`],
    ["api", timeline, "--paginate", "--slurp"],
  ]);
});

test("closesIssue matches GitHub closing keywords for the exact issue only", () => {
  const issueUrl = "https://github.com/o/r/issues/2";
  for (const body of ["Closes #2", "fixed: #2.", "Resolves #2", `resolves ${issueUrl}`]) {
    assert.equal(closesIssue(body, 2, issueUrl), true, body);
  }
  for (const body of ["Closes #21", "See #2", "Closes o/r#2", `Closes ${issueUrl}1`, null]) {
    assert.equal(closesIssue(body, 2, issueUrl), false, body);
  }
});

test("viewIssue normalizes state, labels and empty bodies", () => {
  const { gh, calls } = scripted([["issues/1", { ...fullParent, body: null }]]);
  assert.deepEqual(gh.viewIssue(1), { number: 1, title: "Feature: Demo", body: "", state: "open", labels: ["feature"] });
  assert.deepEqual(calls, [["api", `${REPO}/issues/1`]]);
});

test("viewPr flattens paged files and labels and detects removed files", () => {
  const filesPath = `${REPO}/pulls/5/files?per_page=100`;
  const { gh, calls } = scripted([
    [filesPath, [[{ filename: "a.md", status: "added" }], [{ filename: "b.md", status: "removed" }]]],
    ["pulls/5", {
      body: "Closes #1", labels: [{ name: "x" }], head: { ref: "feature/demo/build", sha: "abc" },
      base: { ref: "project/demo", repo: { default_branch: "main" } }, merged_at: "2026-12-01T10:00:00Z",
    }],
  ]);
  assert.deepEqual(gh.viewPr(5), {
    body: "Closes #1", files: ["a.md", "b.md"], deleted: ["b.md"], added: ["a.md"], labels: ["x"], head: "feature/demo/build", headSha: "abc",
    base: "project/demo", defaultBranch: "main", merged: true, mergedAt: "2026-12-01T10:00:00Z",
  });
  assert.deepEqual(calls, [
    ["api", `${REPO}/pulls/5`],
    ["api", filesPath, "--paginate", "--slurp"],
  ]);
});

test("removeLabels deletes only labels the issue carries and encodes the label path", () => {
  const { gh, calls } = scripted([
    ["DELETE", ""],
    ["issues/1", { ...fullParent, labels: [{ name: "phase:po" }] }],
  ]);
  gh.removeLabels(1, ["phase:po", "absent"]);
  assert.deepEqual(calls, [
    ["api", `${REPO}/issues/1`],
    ["api", "-X", "DELETE", `${REPO}/issues/1/labels/phase%3Apo`],
  ]);
});

test("issue updates use REST methods and fields", () => {
  const { gh, calls } = scripted([["POST", ""], ["PATCH", ""]]);
  gh.comment(1, "hi");
  gh.close(1);
  gh.reopen(1);
  gh.addLabels(1, ["pushback", "phase:po"]);
  gh.editBody(1, "new");
  assert.deepEqual(calls, [
    ["api", "-X", "POST", `${REPO}/issues/1/comments`, "-f", "body=hi"],
    ["api", "-X", "PATCH", `${REPO}/issues/1`, "-f", "state=closed"],
    ["api", "-X", "PATCH", `${REPO}/issues/1`, "-f", "state=open"],
    ["api", "-X", "POST", `${REPO}/issues/1/labels`, "-f", "labels[]=pushback", "-f", "labels[]=phase:po"],
    ["api", "-X", "PATCH", `${REPO}/issues/1`, "-f", "body=new"],
  ]);
});

test("every adapter operation calls gh api with a REST endpoint", () => {
  const { gh, calls } = scripted([
    ["user --jq .login", "alice\n"],
    [`POST ${REPO}/issues -f`, { number: 12 }],
    ["issues/2 --jq .id", "123\n"],
    ["--jq .default_branch", "main\n"],
    ["issues/8/comments?", [[{ body: "hi" }]]],
    ["pulls?state=closed", [[]]],
    ["pulls?state=open", [[]]],
    ["contents/docs/adr?ref", []],
    ["compare/", { ahead_by: 0, behind_by: 0 }],
    ["feature-gate.yml/runs", { workflow_runs: [{ id: 3, status: "completed" }] }],
    ["git/matching-refs/", []],
    ["git/ref/heads/main --jq", "abc\n"],
    ["rulesets?per_page=100", [[{ id: 5, name: "pencils-down project branches" }]]],
    ["rulesets/5", { enforcement: "active", conditions: { ref_name: { include: ["refs/heads/project/*"] } } }],
    ["issues/1/sub_issues --paginate", [[{ number: 2, body: renderSubIssueBody({ phaseId: "po", parentNumber: 1 }) }]]],
    ["issues/2/timeline?", [[]]],
    ["pulls/8/files?", [[]]],
    ["pulls/8", {}],
    [featureList, [[]]],
    [sideIssueList, [[]]],
    ["POST", ""],
    ["PATCH", ""],
    ["DELETE", ""],
    ["contents/", "file text"],
    ["issues/1", fullParent],
    ["issues/2", { repository_url: REPO_URL }],
  ]);
  const operations = {
    createIssue: () => gh.createIssue({ title: "T", body: "B", assignee: "@me" }),
    addSubIssue: () => gh.addSubIssue(1, 2),
    listFeatures: () => gh.listFeatures(),
    listSideIssues: () => gh.listSideIssues(1),
    linkedPullRequests: () => gh.linkedPullRequests(2),
    viewIssue: () => gh.viewIssue(1),
    viewPr: () => gh.viewPr(8),
    readPrFile: () => gh.readPrFile("docs/a b.md", "abc"),
    loadFeature: () => gh.loadFeature(1),
    comment: () => gh.comment(1, "hi"),
    reopen: () => gh.reopen(1),
    close: () => gh.close(1),
    addLabels: () => gh.addLabels(1, ["pushback"]),
    removeLabels: () => gh.removeLabels(1, ["feature", "absent"]),
    editBody: () => gh.editBody(1, "new"),
    defaultBranch: () => gh.defaultBranch(),
    branchExists: () => gh.branchExists("project/demo"),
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
    const start = calls.length;
    run();
    const operationCalls = calls.slice(start);
    assert.ok(operationCalls.length > 0, name);
    for (const args of operationCalls) {
      assert.equal(args[0], "api", `gh ${args.join(" ")}`);
      assert.ok(args.some((arg) => arg === "user" || arg === REPO || arg.startsWith(`${REPO}/`)), `gh ${args.join(" ")}`);
      assert.ok(!args.includes("graphql"), `gh ${args.join(" ")}`);
    }
  }
});
