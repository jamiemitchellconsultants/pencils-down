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
