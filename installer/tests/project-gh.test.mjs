import { test } from "node:test";
import assert from "node:assert/strict";
import { makeGh } from "../assets/lifecycle/scripts/feature-gh.mjs";
import { renderParentBody, renderSubIssueBody } from "../assets/lifecycle/scripts/feature-lib.mjs";

const REPO = "repos/{owner}/{repo}";

// responses: [[substring of the joined args, string, JSON-able value or Error], ...]; first match wins.
function scripted(responses, pauses = []) {
  const calls = [];
  const runner = (args) => {
    calls.push(args);
    const joined = args.join(" ");
    const hit = responses.find(([match]) => joined.includes(match));
    if (!hit) throw new Error(`unexpected gh ${joined}`);
    if (hit[1] instanceof Error) throw hit[1];
    return typeof hit[1] === "string" ? hit[1] : JSON.stringify(hit[1]);
  };
  return { calls, gh: makeGh(runner, { pause: (ms) => pauses.push(ms) }) };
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
  const { gh, calls } = scripted([["feature-gate.yml/runs", { workflow_runs: [{ id: 77, status: "completed" }] }], ["POST", ""]]);
  assert.equal(gh.rerunGate("abc"), 77);
  assert.deepEqual(calls, [
    ["api", `${REPO}/actions/workflows/feature-gate.yml/runs?head_sha=abc&per_page=1`],
    ["api", "-X", "POST", `${REPO}/actions/runs/77/rerun`],
  ]);
});

// F4 in 05-acceptance.md: GitHub refuses to re-run a run that is still going.
test("rerunGate waits for a run in progress to finish, then re-runs it", () => {
  const states = ["in_progress", "queued", "completed"];
  const calls = [];
  const pauses = [];
  const runner = (args) => {
    calls.push(args);
    if (args.join(" ").includes("feature-gate.yml/runs")) return JSON.stringify({ workflow_runs: [{ id: 77, status: states.shift() }] });
    return "";
  };
  const gh = makeGh(runner, { pause: (ms) => pauses.push(ms) });
  assert.equal(gh.rerunGate("abc"), 77);
  assert.equal(pauses.length, 2);
  assert.deepEqual(calls.at(-1), ["api", "-X", "POST", `${REPO}/actions/runs/77/rerun`]);
  assert.equal(calls.filter((c) => c.includes("-X")).length, 1);
});

test("rerunGate tries again when GitHub says the run is already running", () => {
  let posts = 0;
  const pauses = [];
  const runner = (args) => {
    if (args.join(" ").includes("feature-gate.yml/runs")) return JSON.stringify({ workflow_runs: [{ id: 77, status: "completed" }] });
    if (++posts === 1) throw new Error("gh api -X failed: gh: This workflow is already running (HTTP 403)");
    return "";
  };
  const gh = makeGh(runner, { pause: (ms) => pauses.push(ms) });
  assert.equal(gh.rerunGate("abc"), 77);
  assert.equal(posts, 2);
  assert.equal(pauses.length, 1);
});

test("rerunGate passes on other errors from the re-run", () => {
  const { gh } = scripted([["feature-gate.yml/runs", { workflow_runs: [{ id: 77, status: "completed" }] }], ["POST", new Error("HTTP 404: Not Found")]]);
  assert.throws(() => gh.rerunGate("abc"), /404/);
});

test("rerunGate gives up when a run is still going after five minutes", () => {
  const pauses = [];
  const { gh } = scripted([["feature-gate.yml/runs", { workflow_runs: [{ id: 77, status: "in_progress" }] }]], pauses);
  assert.throws(() => gh.rerunGate("abc"), /feature-gate run 77 is still in_progress after 5 minutes/);
  assert.equal(pauses.reduce((a, b) => a + b, 0), 300_000);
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
