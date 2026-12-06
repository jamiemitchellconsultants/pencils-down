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

// Task 9: the consult applies the check

test("consult refuses an unsupported major and names both versions", async () => {
  const { json } = await consult(snapshot([entry()], { contractVersion: "2.0.0" }));
  assert.equal(json.status, "not-consulted");
  assert.equal(json.reason, "the snapshot uses contract version 2.0.0, and this consult supports major version 1");
  assert.equal(json.revision, "rev-1");
});

test("consult refuses a snapshot that fails the check", async () => {
  const bad = Array.from({ length: 7 }, (_, i) => entry({ id: `E${i}`, link: `http://x.test/${i}` }));
  const { json } = await consult(snapshot(bad));
  assert.equal(json.status, "not-consulted");
  assert.equal(json.reason, "the snapshot does not meet the contract: 7 errors");
  assert.equal(json.errors.length, 5);
  assert.deepEqual(json.errors[0], { entry: "E0", field: "link", message: "must match ^https://[^/\\s]+(/\\S*)?$" });
  assert.equal(json.contact, "catalog@example.test");
  assert.equal(json.revision, "rev-1");
  assert.equal(json.snapshotFile, undefined);
});

test("consult accepts a later minor", async () => {
  const { json } = await consult(snapshot([entry({ futureField: true })], { contractVersion: "1.4.0", futureTop: {} }));
  assert.equal(json.status, "consulted");
});

test("consult refuses more than 1000 entries", async () => {
  const many = Array.from({ length: 1001 }, (_, i) => entry({ id: `E${i}` }));
  const { json } = await consult(snapshot(many));
  assert.equal(json.reason, "the snapshot is too large: 1001 entries, over the limit of 1000");
});

const thousand = () =>
  snapshot(
    Array.from({ length: 1000 }, (_, i) =>
      entry({
        id: `E${String(i).padStart(4, "0")}`,
        title: `Entry ${i} with a realistic title`,
        summary: "A one-line summary of the length a catalog maintainer would write.",
        link: `https://catalog.example.test/rev-1/entries/E${i}`,
        applicability: ["workload-type:online"],
        agentConsiderations: ["One consideration.", "Another consideration that is a little longer than the first."],
      }),
    ),
  );

test("consult lists 1000 entries within the size budget", async () => {
  const { output, json } = await consult(thousand(), { ...PATH_CONFIG, context: { "workload-type": "online" } });
  assert.equal(json.entries.length, 1000);
  assert.ok(Buffer.byteLength(output) <= 250 * 1024, `${Buffer.byteLength(output)} bytes`);
});

test("consult of 1000 entries takes under 2 seconds", async () => {
  const cwd = repoWith({ config: PATH_CONFIG, files: { "catalog/snapshot.json": thousand() } });
  const started = performance.now();
  const { json } = await runCatalog(["consult"], { cwd, io: fakeIo() });
  assert.equal(json.status, "consulted");
  assert.ok(performance.now() - started < 2000);
});

// Task 14: catalog get and one revision per run

test("get returns a full entry from the saved copy", async () => {
  const io = fakeIo();
  const { json } = await consult(snapshot([entry({ id: "D1", strength: "discouraged", alternatives: ["E1"] }), entry()]), PATH_CONFIG, io);
  const got = await runCatalog(["get", "--id", "D1", "--snapshot", json.snapshotFile], { cwd: repoWith(), io });
  assert.equal(got.code, 0);
  assert.equal(got.json.status, "found");
  assert.equal(got.json.revision, "rev-1");
  assert.deepEqual(got.json.entry.alternatives, ["E1"]);
  assert.equal(got.json.entry.domain.authority, "Identity board");
});

test("get reports an id the revision does not hold", async () => {
  const { json } = await consult(snapshot());
  const got = await runCatalog(["get", "--id", "GONE", "--snapshot", json.snapshotFile], { cwd: repoWith(), io: fakeIo() });
  assert.deepEqual(got.json, { status: "not-found", id: "GONE", revision: "rev-1" });
});

test("get never reads the source again", async () => {
  const cwd = repoWith({ config: PATH_CONFIG, files: { "catalog/snapshot.json": snapshot() } });
  const io = fakeIo();
  const { json } = await runCatalog(["consult"], { cwd, io });
  writeFileSync(join(cwd, "catalog/snapshot.json"), JSON.stringify(snapshot([entry()], { revision: "rev-2" })));
  const got = await runCatalog(["get", "--id", "E1", "--snapshot", json.snapshotFile], { cwd, io });
  assert.equal(got.json.revision, "rev-1");
  assert.ok(existsSync(json.snapshotFile));
});

test("consult marks fit unconfirmed with the unset dimensions", async () => {
  const { json } = await consult(snapshot([entry({ applicability: ["hosting:cloud", "workload-type:online"] })]), {
    ...PATH_CONFIG,
    context: { "workload-type": "online" },
  });
  assert.deepEqual(json.entries[0].marks, [{ mark: "fit-unconfirmed", dimensions: ["hosting"] }]);
});

// Task 19: ignored keys, unset and unknown context

test("consult lists ignored config keys", async () => {
  const { json } = await consult(snapshot(), { ...PATH_CONFIG, strengthMap: {} });
  assert.deepEqual(json.ignoredConfigKeys, ["strengthMap"]);
});

test("consult lists unset dimensions with their values", async () => {
  const { json } = await consult(snapshot([entry({ applicability: ["hosting:cloud"] })]));
  assert.deepEqual(json.unsetDimensions, [{ dimension: "hosting", values: ["cloud", "on-premises"] }]);
});

test("consult lists unknown dimensions and values one by one", async () => {
  const { json } = await consult(snapshot(), { ...PATH_CONFIG, context: { "workload-type": ["online", "streaming"], region: "eu" } });
  assert.deepEqual(json.unknownContext, [
    { dimension: "region", value: null },
    { dimension: "workload-type", value: "streaming" },
  ]);
});

// Task 21: the fit partial mark

test("fit partial names the matched values", async () => {
  const { json } = await consult(snapshot([entry({ applicability: ["workload-type:batch"] })]), {
    ...PATH_CONFIG,
    context: { "workload-type": ["online", "batch"] },
  });
  assert.deepEqual(json.entries[0].marks, [{ mark: "fit-partial", dimension: "workload-type", matched: ["batch"] }]);
});
