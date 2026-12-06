import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTRACT_VERSION, SNAPSHOT_SCHEMA, STATUSES, STRENGTHS, checkSnapshot } from "../assets/lifecycle/scripts/feature-catalog.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const CONTRACT = join(ROOT, "installer/assets/catalog-contract");
const read = (...parts) => readFileSync(join(CONTRACT, ...parts), "utf8");
const versions = () => readdirSync(CONTRACT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const byVersion = (a, b) => a.split(".").map(Number).reduce((order, part, i) => order || part - b.split(".").map(Number)[i], 0);

test("the newest schema file equals the code", () => {
  const newest = versions().sort(byVersion).at(-1);
  assert.equal(newest, CONTRACT_VERSION);
  assert.deepEqual(JSON.parse(read(newest, "catalog-snapshot.schema.json")), SNAPSHOT_SCHEMA);
});

test("published files never change", () => {
  const published = JSON.parse(read("published.json"));
  assert.deepEqual(Object.keys(published).sort(byVersion), versions().sort(byVersion));
  for (const [version, files] of Object.entries(published)) {
    assert.deepEqual(Object.keys(files).sort(), readdirSync(join(CONTRACT, version)).sort(), version);
    for (const [name, hash] of Object.entries(files)) {
      const actual = createHash("sha256").update(readFileSync(join(CONTRACT, version, name))).digest("hex");
      assert.equal(actual, hash, `${version}/${name} changed after it was published`);
    }
  }
});

test("the example passes with no warnings", () => {
  assert.deepEqual(checkSnapshot(JSON.parse(read(CONTRACT_VERSION, "example-snapshot.json"))), { errors: [], warnings: [] });
});

test("the example covers every strength and status", () => {
  const { entries } = JSON.parse(read(CONTRACT_VERSION, "example-snapshot.json"));
  assert.deepEqual([...new Set(entries.map((e) => e.strength))].sort(), [...STRENGTHS].sort());
  assert.deepEqual([...new Set(entries.map((e) => e.status ?? "active"))].sort(), [...STATUSES].sort());
});

test("the contract document lists every MUST field", () => {
  const text = read(CONTRACT_VERSION, "contract.md");
  for (const field of ["contractVersion", "name", "revision", "vocabulary", "entries", "id", "title", "summary", "kind", "strength", "link", "applicability"]) {
    assert.match(text, new RegExp(`^\\| ${field} \\| MUST \\|`, "m"), field);
  }
});

test("the contract document gives the check command at the major tag", () => {
  const text = read(CONTRACT_VERSION, "contract.md");
  assert.ok(text.includes("npx --yes --package=github:jamiemitchellconsultants/pencils-down#catalog-contract-v1 pencils-down-catalog-check"));
  assert.ok(text.includes("catalog-contract-v1.0.0"));
});

test("AGENTS.md describes the contract tags", () => {
  const agents = readFileSync(join(ROOT, "AGENTS.md"), "utf8");
  for (const needle of ["installer/assets/catalog-contract/<version>/", "catalog-contract-v<major>.<minor>.<patch>", "move `catalog-contract-v<major>`"]) {
    assert.ok(agents.includes(needle), needle);
  }
});
