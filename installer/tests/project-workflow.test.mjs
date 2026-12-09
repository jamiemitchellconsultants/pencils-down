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
  assert.match(job("record"), /if: github\.event_name == 'pull_request' && github\.event\.pull_request\.merged == true && startsWith\(github\.event\.pull_request\.base\.ref, 'project\/'\)/);
});

// F3 in 05-acceptance.md: GitHub needs pull-requests: write to comment on a pull request (B6).
test("record can write only to issues and pull requests", () => {
  assert.deepEqual(permissions(job("record")), { contents: "read", issues: "write", "pull-requests": "write" });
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

// Task 14: the refresh job

// F1 in 05-acceptance.md: clear-pushback removes the label, and the landing check must see it.
test("the workflow also runs when an issue is reopened, labelled or unlabelled", () => {
  assert.match(CODE, /^ {2}issues:\n {4}types: \[reopened, labeled, unlabeled\]$/m);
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
