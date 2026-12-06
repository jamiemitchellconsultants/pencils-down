import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runCheck } from "../scripts/catalog-check.mjs";
import { entry, fakeIo, repoWith, runCatalog, snapshot } from "./helpers/catalog-fixtures.mjs";
import { tempDir } from "./helpers/fake-gh.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const BIN = join(ROOT, "installer/scripts/catalog-check.mjs");

function fileWith(content) {
  const file = join(tempDir(), "snapshot.json");
  writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content));
  return file;
}

function check(file) {
  const lines = [];
  const code = runCheck([file], (line) => lines.push(line));
  return { code, lines };
}

test("check exits 0 with warnings for a valid snapshot", () => {
  const { code, lines } = check(fileWith(snapshot([entry(), entry({ id: "P1", strength: "prohibited" })])));
  assert.equal(code, 0);
  assert.deepEqual(lines, ["warning P1 alternatives: a prohibited entry should name an alternative (SHOULD)", "check: 0 errors, 1 warnings"]);
});

test("check exits 2 and lists every error", () => {
  const { code, lines } = check(fileWith(snapshot([entry({ strength: "adopt" }), entry({ id: "E2", link: "http://x.test" }), entry({ id: "E2" })])));
  assert.equal(code, 2);
  assert.deepEqual(lines.filter((l) => l.startsWith("error")).map((l) => l.split(":")[0]), ["error E1 strength", "error E2 link", "error E2 id"]);
  assert.equal(lines.at(-1), "check: 3 errors, 0 warnings");
});

test("check exits 1 for a missing file", () => {
  const { code, lines } = check(join(tempDir(), "missing.json"));
  assert.equal(code, 1);
  assert.match(lines[0], /cannot read .*missing\.json: no such file/);
});

test("check exits 1 for text that is not JSON", () => {
  const { code, lines } = check(fileWith("{ not json"));
  assert.equal(code, 1);
  assert.match(lines[0], /cannot read/);
});

test("package.json declares the check bin", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.bin["pencils-down-catalog-check"], "installer/scripts/catalog-check.mjs");
  assert.ok(pkg.files.includes("installer/scripts") && pkg.files.includes("installer/assets"));
  assert.ok(readFileSync(BIN, "utf8").startsWith("#!/usr/bin/env node\n"));
});

test("feature.mjs catalog check matches the bin", async () => {
  const file = fileWith(snapshot([entry({ strength: "adopt" })]));
  const viaCli = await runCatalog(["check", "--file", file], { cwd: repoWith(), io: fakeIo() });
  const viaBin = check(file);
  assert.equal(viaCli.code, viaBin.code);
  assert.equal(viaCli.output, viaBin.lines.join("\n"));
});

test("check makes no network call", () => {
  const file = fileWith(snapshot());
  const guard = "globalThis.fetch = () => { throw new Error('network used'); };";
  const output = execFileSync(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(guard)}`, BIN, file], { encoding: "utf8" });
  assert.equal(output.trim(), "check: 0 errors, 0 warnings");
});
