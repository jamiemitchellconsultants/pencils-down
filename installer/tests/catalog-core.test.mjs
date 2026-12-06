import { test } from "node:test";
import assert from "node:assert/strict";
import { compareEntries, isActive, matchEntry, parseConfig } from "../assets/lifecycle/scripts/feature-catalog.mjs";
import { TODAY, entry } from "./helpers/catalog-fixtures.mjs";

const config = (value) => parseConfig(JSON.stringify(value));

// Task 1: config and matching

test("config accepts a path source", () => {
  const result = config({ source: { path: "catalog/snapshot.json" } });
  assert.equal(result.ok, true);
  assert.deepEqual(result.config, { source: { kind: "path", path: "catalog/snapshot.json" }, token: null, context: {} });
});

test("config accepts a url source", () => {
  const result = config({ source: { url: "https://catalog.example.test/snapshot.json" }, token: { env: "CATALOG_TOKEN" } });
  assert.equal(result.ok, true);
  assert.deepEqual(result.config.source, { kind: "url", url: "https://catalog.example.test/snapshot.json" });
  assert.deepEqual(result.config.token, { kind: "env", name: "CATALOG_TOKEN" });
});

test("config accepts a GitHub release source with defaults", () => {
  const result = config({
    source: { githubRelease: { repo: "example-org/example-catalog", asset: "catalog-snapshot.json" } },
    token: { command: ["gh", "auth", "token"] },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.config.source, {
    kind: "githubRelease",
    repo: "example-org/example-catalog",
    asset: "catalog-snapshot.json",
    release: "latest",
    api: "https://api.github.com",
  });
  assert.deepEqual(result.config.token, { kind: "command", argv: ["gh", "auth", "token"] });
});

test("config refuses an invalid source with a reason", () => {
  for (const [source, reason] of [
    [undefined, /no source/],
    ["snapshot.json", /must be an object/],
    [{ path: "a.json", url: "https://x.test/a.json" }, /exactly one/],
    [{ githubRelease: { repo: "no-slash", asset: "a.json" } }, /owner\/name/],
    [{ githubRelease: { repo: "o/r", asset: "" } }, /asset/],
    [{ githubRelease: { repo: "o/r", asset: "a.json", api: "http://ghe.example.test/api/v3" } }, /api must be an https URL/],
  ]) {
    const result = config(source === undefined ? {} : { source });
    assert.equal(result.ok, false, JSON.stringify(source));
    assert.match(result.reason, reason);
  }
});

test("config refuses plain http", () => {
  const result = config({ source: { url: "http://catalog.example.test/snapshot.json" } });
  assert.equal(result.ok, false);
  assert.match(result.reason, /must be an https URL/);
});

test("config refuses a path outside the repo", () => {
  for (const path of ["/etc/snapshot.json", "../other/snapshot.json", "catalog/../../snapshot.json", "C:\\snapshot.json"]) {
    const result = config({ source: { path } });
    assert.equal(result.ok, false, path);
    assert.match(result.reason, /relative to the repo root/);
  }
});

test("config normalises context values to lists", () => {
  const result = config({ source: { path: "s.json" }, context: { "workload-type": ["online", "batch"], hosting: "cloud" } });
  assert.deepEqual(result.config.context, { "workload-type": ["online", "batch"], hosting: ["cloud"] });
  assert.equal(config({ source: { path: "s.json" }, context: { hosting: [] } }).ok, false);
});

test("config lists unknown keys", () => {
  const result = config({ source: { path: "s.json" }, strengthMap: {}, minStrength: "permitted" });
  assert.equal(result.ok, true);
  assert.deepEqual(result.ignoredKeys, ["minStrength", "strengthMap"]);
});

test("config refuses text that is not JSON", () => {
  const result = parseConfig("{ source: ");
  assert.equal(result.ok, false);
  assert.match(result.reason, /not valid JSON/);
});

test("an entry with no tags applies everywhere", () => {
  assert.deepEqual(matchEntry(entry({ applicability: [] }), {}), { applies: true, unconfirmed: [], partial: [] });
});

test("an entry applies when the repo value matches", () => {
  const match = matchEntry(entry({ applicability: ["workload-type:online", "workload-type:batch"] }), { "workload-type": ["online"] });
  assert.equal(match.applies, true);
});

test("an entry does not apply when the repo value differs", () => {
  const match = matchEntry(entry({ applicability: ["workload-type:batch"] }), { "workload-type": ["online"] });
  assert.equal(match.applies, false);
});

test("any of the repo's values matches", () => {
  const tagged = entry({ applicability: ["workload-type:batch"] });
  assert.equal(matchEntry(tagged, { "workload-type": ["online", "batch"] }).applies, true);
  assert.equal(matchEntry(tagged, { "workload-type": ["online", "web"] }).applies, false);
});

test("an unset dimension does not exclude", () => {
  const match = matchEntry(entry({ applicability: ["hosting:cloud", "workload-type:online"] }), { "workload-type": ["online"] });
  assert.equal(match.applies, true);
  assert.deepEqual(match.unconfirmed, ["hosting"]);
});

test("only active entries are active", () => {
  assert.equal(isActive(entry(), TODAY), true);
  assert.equal(isActive(entry({ status: "active" }), TODAY), true);
  assert.equal(isActive(entry({ status: "proposed" }), TODAY), false);
  assert.equal(isActive(entry({ status: "retired" }), TODAY), false);
});

test("entries order by strength then id", () => {
  const list = [
    entry({ id: "B", strength: "permitted" }),
    entry({ id: "C", strength: "required" }),
    entry({ id: "A", strength: "permitted" }),
    entry({ id: "D", strength: "prohibited" }),
  ];
  assert.deepEqual(list.sort(compareEntries).map((e) => e.id), ["C", "A", "B", "D"]);
});

// Final review: credentials in a URL

test("config refuses credentials in a URL", () => {
  for (const source of [
    { url: "https://user:secret@catalog.example.test/snapshot.json" },
    { url: "https://secret@catalog.example.test/snapshot.json" },
    { githubRelease: { repo: "o/r", asset: "a.json", api: "https://user:secret@ghe.example.test/api/v3" } },
  ]) {
    const result = parseConfig(JSON.stringify({ source }));
    assert.equal(result.ok, false, JSON.stringify(source));
    assert.match(result.reason, /must not contain credentials; name a token instead/);
    assert.ok(!result.reason.includes("secret"));
  }
});

// Task 20: sunset dates

test("a past sunset is retired", () => {
  assert.equal(isActive(entry({ sunset: "2026-01-31" }), TODAY), false);
});

test("a sunset of today is retired", () => {
  assert.equal(isActive(entry({ sunset: TODAY }), TODAY), false);
});

test("a future sunset stays active", () => {
  assert.equal(isActive(entry({ sunset: "2027-06-30" }), TODAY), true);
});
