// Catalog consult acceptance, walkthroughs W1 to W6 (docs/features/catalog-consult/05-acceptance.md).
// Each test installs the kit into a scratch repo and runs its scripts/feature.mjs as a separate
// process, as an adopting repo would.
//
//   Local build (default, CI): the kit comes from this working tree; no network.
//   Deployed: CATALOG_ACCEPTANCE=deployed installs the published kit at the installer pin, runs the
//   provider check from the contract tags, and uses the real network (W4 and W6's published URLs).

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tempDir } from "./helpers/fake-gh.mjs";

const DEPLOYED = process.env.CATALOG_ACCEPTANCE === "deployed";
const PIN = "4f711add33108434004a6a8fe0068a5b89d6716d";
const REPO = "jamiemitchellconsultants/pencils-down";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const FIXTURES = join(ROOT, "installer/tests/fixtures/catalog-acceptance");
const SCENARIO = readFileSync(join(FIXTURES, "scenario-rev-1.json"), "utf8");
const NO_NETWORK = `data:text/javascript,${encodeURIComponent("globalThis.fetch = () => Promise.reject(new Error('network blocked by the acceptance test'));")}`;
const deployedOnly = { skip: DEPLOYED ? false : "deployed environment only (CATALOG_ACCEPTANCE=deployed)" };

let kit;
function installedKit() {
  if (kit) return kit;
  kit = tempDir();
  execFileSync("git", ["init", "-q"], { cwd: kit });
  const command = DEPLOYED
    ? ["npx", ["--yes", `--package=github:${REPO}#${PIN}`, "pencils-down-init", "--target", kit, "--skills-only"]]
    : [process.execPath, [join(ROOT, "installer/scripts/init-files.mjs"), "--target", kit, "--skills-only"]];
  execFileSync(command[0], command[1], { stdio: "pipe" });
  return kit;
}

// A fresh scratch repo with the installed kit, an optional config and files.
function scratch({ config, files = {} } = {}) {
  const dir = tempDir();
  cpSync(installedKit(), dir, { recursive: true });
  const write = (path, content) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), typeof content === "string" ? content : JSON.stringify(content));
  };
  if (config !== undefined) write(".pencils-down/catalog.json", config);
  for (const [path, content] of Object.entries(files)) write(path, content);
  return dir;
}

function consult(dir, { offline = true, env = {} } = {}) {
  const started = performance.now();
  const result = spawnSync(process.execPath, [...(offline ? ["--import", NO_NETWORK] : []), "scripts/feature.mjs", "catalog", "consult"], {
    cwd: dir,
    env: { ...process.env, ...env },
    encoding: "utf8",
  });
  return { code: result.status, stdout: result.stdout, json: JSON.parse(result.stdout), ms: performance.now() - started };
}

const local = (context, extra = {}) =>
  scratch({ config: { source: { path: "docs/catalog-snapshot.json" }, ...(context ? { context } : {}), ...extra }, files: { "docs/catalog-snapshot.json": SCENARIO } });
const ids = (list) => list.map((entry) => entry.id);
const scenario = () => JSON.parse(SCENARIO);

// W1 — a repo with no catalog (B1, B2; Q1)

test("W1 no catalog: the consult says so without touching the network", () => {
  const dir = scratch();
  assert.ok(existsSync(join(dir, "scripts/feature-catalog.mjs")), "the kit includes the consult");
  const { code, json } = consult(dir);
  assert.equal(code, 0);
  assert.deepEqual(json, { status: "not-consulted", reason: "there is no .pencils-down/catalog.json" });
});

test("W1 no catalog: no skill but feature-architect mentions the catalog", () => {
  const dir = scratch();
  for (const root of [".claude/skills", ".agents/skills", ".kiro/skills"]) {
    for (const skill of readdirSync(join(dir, root))) {
      if (skill === "feature-architect") continue;
      assert.doesNotMatch(readFileSync(join(dir, root, skill, "SKILL.md"), "utf8"), /catalog/i, `${root}/${skill}`);
    }
  }
});

// W2 — a local snapshot, and config errors (B3, B6, B7)

test("W2 a local snapshot is consulted", () => {
  const { code, json } = consult(local());
  assert.equal(code, 0);
  assert.equal(json.status, "consulted");
  assert.equal(json.catalog.name, "Acceptance catalog");
  assert.equal(json.catalog.revision, "rev-1");
  assert.ok(json.entries.length > 0);
});

test("W2 each invalid config is refused, naming the field", () => {
  for (const [config, field] of [
    ["{ not json", /not valid JSON/],
    [{ context: {} }, /has no source/],
    [{ source: { url: "http://catalog.example.test/s.json" } }, /source\.url must be an https URL/],
    [{ source: { path: "../x.json" } }, /source\.path must be relative to the repo root/],
    [{ source: { url: "https://user:secret@catalog.example.test/s.json" } }, /source\.url must not contain credentials/],
  ]) {
    const { code, json } = consult(scratch({ config }));
    assert.equal(code, 0);
    assert.equal(json.status, "not-consulted");
    assert.match(json.reason, /^\.pencils-down\/catalog\.json is invalid: /);
    assert.match(json.reason, field);
    assert.ok(!json.reason.includes("secret"));
  }
});

test("W2 an unknown config key is reported and ignored", () => {
  const { json } = consult(local(undefined, { strengthMap: {} }));
  assert.equal(json.status, "consulted");
  assert.deepEqual(json.ignoredConfigKeys, ["strengthMap"]);
});

// W3 — matching to the repo's context (B8 to B13, B48; Q2, Q3, Q5)

test("W3 context values select the applicable entries", () => {
  const { json } = consult(local({ "workload-type": "online" }));
  const found = ids(json.entries);
  assert.ok(found.includes("ACC-ID-REQ"), "untagged entries apply");
  assert.ok(!found.includes("ACC-SE-PART") && !found.includes("ACC-SE-ONL"), "entries for other workloads do not");
});

test("W3 an unset dimension marks the fit unconfirmed and is listed", () => {
  const { json } = consult(local({ "workload-type": "online" }));
  const unconfirmed = json.entries.find((entry) => entry.id === "ACC-AV-UNC");
  assert.deepEqual(unconfirmed.marks, [{ mark: "fit-unconfirmed", dimensions: ["hosting"] }]);
  assert.deepEqual(json.unsetDimensions, [{ dimension: "hosting", values: ["cloud", "on-premises"] }]);
});

test("W3 unknown dimensions and values are listed one by one", () => {
  const { json } = consult(local({ "workload-type": ["online", "realtime"], region: "eu" }));
  assert.deepEqual(json.unknownContext, [
    { dimension: "region", value: null },
    { dimension: "workload-type", value: "realtime" },
  ]);
});

test("W3 a context list matches any value and marks a partial fit", () => {
  const { json } = consult(local({ "workload-type": ["online", "batch"] }));
  const partial = json.entries.find((entry) => entry.id === "ACC-SE-PART");
  assert.deepEqual(partial.marks, [{ mark: "fit-partial", dimension: "workload-type", matched: ["batch"] }]);
});

test("W3 statuses and sunset dates are applied", () => {
  const { json } = consult(local({ "workload-type": "online" }));
  const found = ids(json.entries);
  assert.deepEqual(ids(json.proposed), ["ACC-ID-PROP"]);
  assert.ok(!found.includes("ACC-ST-RET"), "retired entries are left out");
  assert.ok(!found.includes("ACC-AC-PAST"), "entries past their sunset are left out");
  assert.equal(json.entries.find((entry) => entry.id === "ACC-MS-PREF").sunset, "2099-12-31");
});

test("W3 two consults give the same entries in the same order", () => {
  const dir = local({ "workload-type": "online" });
  assert.deepEqual(consult(dir).json.entries, consult(dir).json.entries);
});

test("W3 1000 entries fit within 250 KB and 2 seconds", () => {
  const base = scenario();
  const template = base.entries.find((entry) => entry.id === "ACC-ID-REQ");
  const many = { ...base, entries: Array.from({ length: 1000 }, (_, i) => ({ ...template, id: `GEN-${String(i).padStart(4, "0")}`, link: `${template.link}-${i}` })) };
  const dir = scratch({ config: { source: { path: "docs/catalog-snapshot.json" } }, files: { "docs/catalog-snapshot.json": many } });
  const { json, stdout, ms } = consult(dir);
  assert.equal(json.entries.length, 1000);
  assert.ok(Buffer.byteLength(stdout) <= 250 * 1024, `${Buffer.byteLength(stdout)} bytes`);
  assert.ok(ms < 2000, `${Math.round(ms)} ms`);
});

// W4 — remote sources (B4, B5, B28, B47; Q2, Q4); deployed only

const PUBLIC_URL = `https://raw.githubusercontent.com/${REPO}/catalog-contract-v1.0.0/installer/assets/catalog-contract/1.0.0/example-snapshot.json`;
const releaseSource = (extra = {}) => ({ githubRelease: { repo: "jamiemitchellconsultants/semantic-index-acceptance", asset: "catalog-snapshot.json", ...extra } });
const GH_TOKEN = { command: ["gh", "auth", "token"] };

test("W4 an https source is read", deployedOnly, () => {
  const { json } = consult(scratch({ config: { source: { url: PUBLIC_URL } } }), { offline: false });
  assert.equal(json.status, "consulted");
  assert.equal(json.catalog.name, "Example catalog");
});

test("W4 a private GitHub release is read with the gh token", deployedOnly, () => {
  const { json } = consult(scratch({ config: { source: releaseSource(), token: GH_TOKEN } }), { offline: false });
  assert.equal(json.status, "consulted");
  assert.match(json.catalog.releaseTag, /^catalog-consult-acceptance-r\d$/);
  assert.equal(json.catalog.revision, `rev-${json.catalog.releaseTag.at(-1)}`);
});

test("W4 the real token appears nowhere", deployedOnly, () => {
  const token = execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
  const dir = scratch({ config: { source: releaseSource(), token: GH_TOKEN } });
  const { stdout, json } = consult(dir, { offline: false });
  assert.ok(!stdout.includes(token), "not in the output");
  assert.ok(!readFileSync(json.snapshotFile, "utf8").includes(token), "not in the saved snapshot");
  const files = (root) => readdirSync(root).flatMap((name) => (name === ".git" ? [] : statSync(join(root, name)).isDirectory() ? files(join(root, name)) : [join(root, name)]));
  for (const file of files(dir)) assert.ok(!readFileSync(file, "utf8").includes(token), file);
});

test("W4 a missing asset is named with the assets that exist", deployedOnly, () => {
  const { json } = consult(scratch({ config: { source: releaseSource({ asset: "no-such-asset.json" }), token: GH_TOKEN } }), { offline: false });
  assert.match(json.reason, /^no such asset: no-such-asset\.json in release catalog-consult-acceptance-r\d \(assets: catalog-snapshot\.json\)$/);
});

test("W4 a missing token variable is named, with no network call", () => {
  const { json } = consult(scratch({ config: { source: releaseSource(), token: { env: "CATALOG_ACCEPTANCE_UNSET" } } }), { env: { CATALOG_ACCEPTANCE_UNSET: "" } });
  assert.equal(json.reason, "the token variable CATALOG_ACCEPTANCE_UNSET is not set");
});

test("W4 a private release without a token is not found", deployedOnly, () => {
  const { json } = consult(scratch({ config: { source: releaseSource() } }), { offline: false });
  assert.equal(json.reason, "no such release: latest in jamiemitchellconsultants/semantic-index-acceptance");
});

// Accepted deviation from Q2 (05-acceptance.md, Findings, 2026-12-06): Node's fetch gives up on a silent host
// at its own 10-second connect limit and the consult reports it as unreachable, not as a time-out.
test("W4 a host that never answers is given up on within 35 seconds with a named reason", deployedOnly, async () => {
  // A local port that accepts connections and never answers: the kernel completes the connection
  // even while spawnSync blocks this process, so the consult waits until its own time limit.
  const silent = createServer(() => {});
  await new Promise((resolve) => silent.listen(0, "127.0.0.1", resolve));
  try {
    const url = `https://127.0.0.1:${silent.address().port}/snapshot.json`;
    const { json, ms } = consult(scratch({ config: { source: { url } } }), { offline: false });
    assert.equal(json.status, "not-consulted");
    assert.match(json.reason, /^(the read timed out after 30 seconds|the catalog host is unreachable \(UND_ERR_CONNECT_TIMEOUT\))$/);
    assert.ok(ms < 35_000, `${Math.round(ms)} ms`);
  } finally {
    silent.close();
  }
});

// W5 — snapshots that are refused (B29 to B33)

const withSnapshot = (snapshot, context) =>
  scratch({ config: { source: { path: "s.json" }, ...(context ? { context } : {}) }, files: { "s.json": snapshot } });

test("W5 an unsupported major is refused, naming both versions", () => {
  const { json } = consult(withSnapshot({ ...scenario(), contractVersion: "2.0.0" }));
  assert.equal(json.reason, "the snapshot uses contract version 2.0.0, and this consult supports major version 1");
});

test("W5 a snapshot that breaks the contract is refused whole", () => {
  const base = scenario();
  const broken = { ...base, entries: base.entries.slice(0, 7).map((entry) => ({ ...entry, link: entry.link.replace("https:", "http:") })) };
  const { json } = consult(withSnapshot(broken));
  assert.equal(json.reason, "the snapshot does not meet the contract: 7 errors");
  assert.equal(json.errors.length, 5);
  assert.equal(json.contact, "maintainers@catalog.example.test");
  assert.equal(json.snapshotFile, undefined);
});

test("W5 a later minor with unknown fields is consulted", () => {
  const base = scenario();
  const later = { ...base, contractVersion: "1.4.0", entries: base.entries.map((entry) => ({ ...entry, score: 3 })) };
  assert.equal(consult(withSnapshot(later)).json.status, "consulted");
});

test("W5 too many entries and too large a file are refused", () => {
  const base = scenario();
  const many = { ...base, entries: Array.from({ length: 1001 }, (_, i) => ({ ...base.entries[0], id: `GEN-${i}` })) };
  assert.equal(consult(withSnapshot(many)).json.reason, "the snapshot is too large: 1001 entries, over the limit of 1000");
  const big = consult(scratch({ config: { source: { path: "s.json" } }, files: { "s.json": "x".repeat(5 * 1024 * 1024 + 1) } })).json;
  assert.match(big.reason, /too large: 5242881 bytes/);
});

test("W5 nothing applicable is reported with the revision", () => {
  const base = scenario();
  const onlyBatch = { ...base, entries: base.entries.filter((entry) => entry.id === "ACC-SE-PART") };
  const { json } = consult(withSnapshot(onlyBatch, { "workload-type": "online" }));
  assert.equal(json.status, "nothing-applicable");
  assert.equal(json.catalog.revision, "rev-1");
});

// W6 — the provider contract (B40 to B45; Q7)

const EXAMPLE = join(ROOT, "installer/assets/catalog-contract/1.0.0/example-snapshot.json");

function check(file, tag = "catalog-contract-v1") {
  const [command, args] = DEPLOYED
    ? ["npx", ["--yes", `--package=github:${REPO}#${tag}`, "pencils-down-catalog-check", file]]
    : [process.execPath, [join(ROOT, "installer/scripts/catalog-check.mjs"), file]];
  const result = spawnSync(command, args, { encoding: "utf8" });
  return { code: result.status, lines: result.stdout.trim().split("\n") };
}

function fileWith(content) {
  const file = join(tempDir(), "snapshot.json");
  writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content));
  return file;
}

test("W6 the published contract files resolve at the fixed tag", deployedOnly, async () => {
  const base = `https://raw.githubusercontent.com/${REPO}/catalog-contract-v1.0.0/installer/assets/catalog-contract/1.0.0`;
  for (const name of ["contract.md", "catalog-snapshot.schema.json", "example-snapshot.json"]) {
    assert.equal((await fetch(`${base}/${name}`)).status, 200, name);
  }
  const schema = await (await fetch(`${base}/catalog-snapshot.schema.json`)).json();
  assert.equal(schema.$id, `${base}/catalog-snapshot.schema.json`);
});

test("W6 the check passes the example", () => {
  assert.deepEqual(check(EXAMPLE), { code: 0, lines: ["check: 0 errors, 0 warnings"] });
});

test("W6 the check lists each error by entry and field", () => {
  const example = JSON.parse(readFileSync(EXAMPLE, "utf8"));
  const [first, second, third, ...rest] = example.entries;
  const broken = {
    ...example,
    entries: [{ ...first, strength: "Preferred" }, { ...second, concerns: ["observability"] }, { ...third, id: first.id }, ...rest.map((entry, i) => (i === 0 ? { ...entry, alternatives: ["NO-SUCH-ID"] } : entry))],
  };
  const { code, lines } = check(fileWith(broken));
  assert.equal(code, 2);
  assert.deepEqual(lines.filter((line) => line.startsWith("error")).map((line) => line.split(":")[0]), [
    `error ${first.id} strength`,
    `error ${second.id} concerns[0]`,
    `error ${first.id} id`,
    `error ${rest[0].id} alternatives`,
  ]);
});

test("W6 the check warns on missing recommended fields", () => {
  const example = JSON.parse(readFileSync(EXAMPLE, "utf8"));
  const bare = { ...example.entries[0], strength: "prohibited" };
  delete bare.concerns;
  const { code, lines } = check(fileWith({ ...example, entries: [bare] }));
  assert.equal(code, 0);
  assert.deepEqual(lines.filter((line) => line.startsWith("warning")).map((line) => line.split(":")[0]), [
    `warning ${bare.id} concerns`,
    `warning ${bare.id} alternatives`,
  ]);
});

test("W6 the check exits 1 for an unreadable file", () => {
  assert.equal(check(join(tempDir(), "missing.json")).code, 1);
  assert.equal(check(fileWith("{ not json")).code, 1);
});

test("W6 the fixed and moving contract tags agree", deployedOnly, () => {
  assert.deepEqual(check(EXAMPLE, "catalog-contract-v1.0.0"), check(EXAMPLE, "catalog-contract-v1"));
});

test("W6 an independent JSON Schema validator agrees with the schema rules", deployedOnly, () => {
  const schema = join(ROOT, "installer/assets/catalog-contract/1.0.0/catalog-snapshot.schema.json");
  const ajv = (file) =>
    spawnSync("npx", ["--yes", "ajv-cli@5.0.0", "validate", "--spec=draft2020", "--all-errors", "--errors=json", "-s", schema, "-d", file], { encoding: "utf8" });
  assert.equal(ajv(EXAMPLE).status, 0, "the example is valid");
  const example = JSON.parse(readFileSync(EXAMPLE, "utf8"));
  const [a, b, c, d] = example.entries;
  const broken = { ...example, entries: [{ ...a, strength: "Preferred" }, { ...b, concerns: ["observability"] }, { ...c, id: a.id }, { ...d, alternatives: ["NO-SUCH-ID"] }, ...example.entries.slice(4)] };
  const result = ajv(fileWith(broken));
  assert.equal(result.status, 1);
  const output = result.stdout + result.stderr;
  const errors = JSON.parse(output.slice(output.indexOf("[")));
  assert.deepEqual(errors.map((error) => error.instancePath), ["/entries/0/strength", "/entries/1/concerns/0"], "only the schema rules; the duplicate id and missing alternative are check-only");
});

// W7 to W9 — recorded architect runs, checked by the record checker

const RUNS = join(FIXTURES, "runs");
for (const [run, walkthrough] of [["w7-local", "w7"], ["w8-local", "w8"], ["w9-local", "w9"]]) {
  test(`${walkthrough.toUpperCase()} the recorded run ${run} passes the record checker`, async () => {
    const { checkRecord } = await import("./acceptance/check-architect-record.mjs");
    assert.deepEqual(checkRecord(join(RUNS, run), walkthrough), []);
  });
}
