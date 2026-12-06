import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SUBCOMMANDS, main } from "../assets/lifecycle/scripts/feature.mjs";
import { entry, fakeIo, repoWith, runCatalog, snapshot } from "./helpers/catalog-fixtures.mjs";

const PATH_CONFIG = { source: { path: "catalog/snapshot.json" } };
const consult = (files, config = PATH_CONFIG, io = fakeIo()) =>
  runCatalog(["consult"], { cwd: repoWith({ config, files: { "catalog/snapshot.json": files } }), io });

// Task 3: the consult command

test("catalog is a registered subcommand", () => {
  assert.ok(SUBCOMMANDS.includes("catalog"));
});

test("consult with no config makes no network call and reads no snapshot", async () => {
  const io = fakeIo();
  const { code, json } = await runCatalog(["consult"], { cwd: repoWith(), io });
  assert.equal(code, 0);
  assert.deepEqual(json, { status: "not-consulted", reason: "there is no .pencils-down/catalog.json" });
  assert.equal(io.calls.length, 0);
  assert.equal(io.commands.length, 0);
});

test("consult reports an invalid config as not consulted", async () => {
  const { code, json } = await runCatalog(["consult"], { cwd: repoWith({ config: { source: { url: "http://x.test/s.json" } } }), io: fakeIo() });
  assert.equal(code, 0);
  assert.equal(json.status, "not-consulted");
  assert.match(json.reason, /^\.pencils-down\/catalog\.json is invalid: source\.url must be an https URL/);
});

test("consult lists applicable active entries in order", async () => {
  const entries = [
    entry({ id: "B2", strength: "preferred" }),
    entry({ id: "A9", strength: "prohibited" }),
    entry({ id: "B1", strength: "preferred" }),
    entry({ id: "C1", strength: "required", applicability: ["workload-type:online"] }),
    entry({ id: "X1", strength: "required", applicability: ["workload-type:batch"] }),
    entry({ id: "R1", status: "retired" }),
  ];
  const { code, json } = await consult(snapshot(entries), { ...PATH_CONFIG, context: { "workload-type": "online" } });
  assert.equal(code, 0);
  assert.equal(json.status, "consulted");
  assert.deepEqual(json.entries.map((e) => e.id), ["C1", "B1", "B2", "A9"]);
  assert.deepEqual(json.catalog, {
    name: "Example catalog",
    contractVersion: "1.0.0",
    revision: "rev-1",
    contact: "catalog@example.test",
    source: { path: "catalog/snapshot.json" },
    releaseTag: null,
  });
  assert.deepEqual(Object.keys(json.entries[0]), ["id", "title", "summary", "strength", "concerns", "link"]);
});

test("consult reports nothing applicable with the revision", async () => {
  const { json } = await consult(snapshot([entry({ applicability: ["workload-type:batch"] })]), { ...PATH_CONFIG, context: { "workload-type": "online" } });
  assert.equal(json.status, "nothing-applicable");
  assert.equal(json.catalog.revision, "rev-1");
  assert.deepEqual(json.entries, []);
});

test("consult keeps proposed entries apart", async () => {
  const { json } = await consult(snapshot([entry({ id: "P1", status: "proposed" }), entry({ id: "A1" })]));
  assert.deepEqual(json.entries.map((e) => e.id), ["A1"]);
  assert.deepEqual(json.proposed.map((e) => [e.id, e.status]), [["P1", "proposed"]]);
});

test("consult saves the snapshot it read", async () => {
  const io = fakeIo();
  const data = snapshot();
  const { json } = await consult(data, PATH_CONFIG, io);
  assert.ok(json.snapshotFile.startsWith(join(io.tempDir, "pencils-down-catalog")));
  assert.deepEqual(JSON.parse(readFileSync(json.snapshotFile, "utf8")), data);
});

test("existing subcommands still return synchronously", () => {
  const code = main(["nope"], { gh: null, out: () => {} });
  assert.equal(code, 1);
});
