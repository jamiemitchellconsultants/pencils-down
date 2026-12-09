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
