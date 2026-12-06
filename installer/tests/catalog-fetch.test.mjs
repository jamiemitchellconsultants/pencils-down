import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_BYTES, parseConfig } from "../assets/lifecycle/scripts/feature-catalog.mjs";
import { readSnapshot } from "../assets/lifecycle/scripts/feature-catalog-fetch.mjs";
import { fakeIo, json, redirect, repoWith, routes, runCatalog, snapshot } from "./helpers/catalog-fixtures.mjs";

const configOf = (value) => parseConfig(JSON.stringify(value)).config;
const URL_SOURCE = "https://catalog.example.test/snapshot.json";
const API = "https://api.github.com";
const RELEASE = "https://api.github.com/repos/example-org/example-catalog/releases/latest";
const ASSET_API = "https://api.github.com/repos/example-org/example-catalog/releases/assets/7";
const ASSET_CDN = "https://downloads.example.test/signed/catalog-snapshot.json";
const SECRET = "sentinel-token-5f2c";

// Task 2: local snapshots

test("reads a snapshot from a path", async () => {
  const cwd = repoWith({ files: { "catalog/snapshot.json": snapshot() } });
  const result = await readSnapshot(configOf({ source: { path: "catalog/snapshot.json" } }), { cwd, io: fakeIo() });
  assert.equal(result.ok, true);
  assert.equal(JSON.parse(result.text).revision, "rev-1");
});

test("a missing file is a reason", async () => {
  const result = await readSnapshot(configOf({ source: { path: "catalog/missing.json" } }), { cwd: repoWith(), io: fakeIo() });
  assert.deepEqual(result, { ok: false, reason: "the snapshot file is missing: catalog/missing.json" });
});

test("a file over the size limit is refused", async () => {
  const cwd = repoWith({ files: { "big.json": "x".repeat(MAX_BYTES + 1) } });
  const result = await readSnapshot(configOf({ source: { path: "big.json" } }), { cwd, io: fakeIo() });
  assert.equal(result.ok, false);
  assert.match(result.reason, /too large: 5242881 bytes, over the limit of 5242880 bytes/);
});

// Task 10: https

const readUrl = (io) => readSnapshot(configOf({ source: { url: URL_SOURCE } }), { cwd: repoWith(), io });

test("reads a snapshot from an https url", async () => {
  const io = fakeIo({ fetch: routes({ [URL_SOURCE]: () => json(snapshot()) }) });
  const result = await readUrl(io);
  assert.equal(result.ok, true);
  assert.equal(JSON.parse(result.text).name, "Example catalog");
  assert.equal(io.calls[0].redirect, "manual");
});

test("follows a redirect", async () => {
  const moved = "https://mirror.example.test/snapshot.json";
  const io = fakeIo({ fetch: routes({ [URL_SOURCE]: () => redirect(moved), [moved]: () => json(snapshot()) }) });
  const result = await readUrl(io);
  assert.equal(result.ok, true);
  assert.deepEqual(io.calls.map((c) => c.url), [URL_SOURCE, moved]);
});

test("refuses a redirect to http", async () => {
  const io = fakeIo({ fetch: routes({ [URL_SOURCE]: () => redirect("http://mirror.example.test/snapshot.json") }) });
  const result = await readUrl(io);
  assert.equal(result.ok, false);
  assert.match(result.reason, /not https: http:\/\/mirror\.example\.test/);
});

test("stops after five redirects", async () => {
  const io = fakeIo({ fetch: async (url) => redirect(`${url}x`) });
  const result = await readUrl(io);
  assert.equal(result.ok, false);
  assert.match(result.reason, /too many redirects \(more than 5\)/);
  assert.equal(io.calls.length, 6);
});

test("names an unauthorised response", async () => {
  for (const status of [401, 403]) {
    const result = await readUrl(fakeIo({ fetch: async () => new Response("no", { status }) }));
    assert.equal(result.reason, `the snapshot was refused as unauthorised (HTTP ${status})`);
  }
});

test("names a missing file", async () => {
  const result = await readUrl(fakeIo({ fetch: routes({}) }));
  assert.equal(result.reason, "the snapshot was not found (HTTP 404)");
});

test("names an unreachable host", async () => {
  const io = fakeIo({
    fetch: async () => {
      throw new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } });
    },
  });
  const result = await readUrl(io);
  assert.equal(result.reason, "the catalog host is unreachable (ENOTFOUND)");
});

test("names a time-out", async () => {
  const io = fakeIo({
    fetch: async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    },
  });
  const result = await readUrl(io);
  assert.equal(result.reason, "the read timed out after 30 seconds");
});

test("refuses a body over the size limit", async () => {
  const declared = await readUrl(fakeIo({ fetch: async () => new Response("{}", { headers: { "content-length": String(MAX_BYTES + 10) } }) }));
  assert.match(declared.reason, /too large: 5242890 bytes/);
  const streamed = await readUrl(fakeIo({ fetch: async () => new Response("x".repeat(MAX_BYTES + 1)) }));
  assert.match(streamed.reason, /too large/);
});
