import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "../scripts/init-files.mjs");
const CONFIG = ".pencils-down/lifecycle.json";

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "init-strategy-"));
  mkdirSync(join(dir, ".git"));
  return dir;
}

function initFiles(...args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { code: result.status, output: `${result.stdout}${result.stderr}` };
}

const read = (dir) => JSON.parse(readFileSync(join(dir, CONFIG), "utf8"));

// Task 17: the repository's default branch strategy

test("--branch-strategy project records the default", () => {
  const dir = repo();
  const { code, output } = initFiles("--target", dir, "--skills-only", "--branch-strategy", "project");
  assert.equal(code, 0, output);
  assert.deepEqual(read(dir), { branchStrategy: "project" });
  assert.match(output, /created {2}\.pencils-down\/lifecycle\.json \(branch strategy: project\)/);
});

test("no option writes no default", () => {
  const dir = repo();
  initFiles("--target", dir, "--skills-only");
  assert.equal(existsSync(join(dir, CONFIG)), false);
});

test("an existing default is kept without an option", () => {
  const dir = repo();
  mkdirSync(join(dir, ".pencils-down"));
  writeFileSync(join(dir, CONFIG), '{\n  "branchStrategy": "project"\n}\n');
  const { output } = initFiles("--target", dir, "--skills-only");
  assert.deepEqual(read(dir), { branchStrategy: "project" });
  assert.doesNotMatch(output, /lifecycle\.json/);
});

test("a new choice updates the default", () => {
  const dir = repo();
  initFiles("--target", dir, "--skills-only", "--branch-strategy", "project");
  const { output } = initFiles("--target", dir, "--skills-only", "--branch-strategy", "trunk");
  assert.deepEqual(read(dir), { branchStrategy: "trunk" });
  assert.match(output, /updated {2}\.pencils-down\/lifecycle\.json/);
});

test("the same choice is kept", () => {
  const dir = repo();
  initFiles("--target", dir, "--skills-only", "--branch-strategy", "project");
  assert.match(initFiles("--target", dir, "--skills-only", "--branch-strategy", "project").output, /kept {5}\.pencils-down\/lifecycle\.json/);
});

test("dry run writes no default", () => {
  const dir = repo();
  initFiles("--target", dir, "--skills-only", "--branch-strategy", "project", "--dry-run");
  assert.equal(existsSync(join(dir, CONFIG)), false);
});

test("an unknown strategy is refused", () => {
  const { code, output } = initFiles("--target", repo(), "--skills-only", "--branch-strategy", "release");
  assert.equal(code, 1);
  assert.match(output, /--branch-strategy must be "trunk" or "project"/);
});
