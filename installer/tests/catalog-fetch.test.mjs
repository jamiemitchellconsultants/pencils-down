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
