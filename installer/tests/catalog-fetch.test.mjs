import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_BYTES, parseConfig } from "../assets/lifecycle/scripts/feature-catalog.mjs";
import { readSnapshot, resolveToken } from "../assets/lifecycle/scripts/feature-catalog-fetch.mjs";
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

// Task 11: tokens

test("reads the token from an environment variable", async () => {
  assert.equal(await resolveToken({ kind: "env", name: "CATALOG_TOKEN" }, fakeIo({ env: { CATALOG_TOKEN: ` ${SECRET}\n` } })), SECRET);
});

test("reads the token from a command without a shell", async () => {
  const io = fakeIo({ runCommand: async () => `${SECRET}\n` });
  assert.equal(await resolveToken({ kind: "command", argv: ["gh", "auth", "token"] }, io), SECRET);
  assert.deepEqual(io.commands, [{ argv: ["gh", "auth", "token"], options: { timeoutMs: 10_000 } }]);
});

test("a missing variable is a reason", async () => {
  const config = configOf({ source: { url: URL_SOURCE }, token: { env: "CATALOG_TOKEN" } });
  const io = fakeIo({ fetch: routes({ [URL_SOURCE]: () => json(snapshot()) }) });
  const result = await readSnapshot(config, { cwd: repoWith(), io });
  assert.deepEqual(result, { ok: false, reason: "the token variable CATALOG_TOKEN is not set" });
  assert.equal(io.calls.length, 0);
});

test("a failing command is a reason without its output", async () => {
  const config = configOf({ source: { url: URL_SOURCE }, token: { command: ["gh", "auth", "token"] } });
  const io = fakeIo({
    runCommand: async () => {
      throw Object.assign(new Error(`stderr mentions ${SECRET}`), { code: 1 });
    },
  });
  const result = await readSnapshot(config, { cwd: repoWith(), io });
  assert.equal(result.reason, "the token command gh failed (1)");
  assert.ok(!result.reason.includes(SECRET));
});

test("a redirect to another host drops the token", async () => {
  const config = configOf({ source: { url: URL_SOURCE }, token: { env: "CATALOG_TOKEN" } });
  const io = fakeIo({
    env: { CATALOG_TOKEN: SECRET },
    fetch: routes({ [URL_SOURCE]: () => redirect(ASSET_CDN), [ASSET_CDN]: () => json(snapshot()) }),
  });
  const result = await readSnapshot(config, { cwd: repoWith(), io });
  assert.equal(result.ok, true);
  assert.equal(io.calls[0].headers.Authorization, `Bearer ${SECRET}`);
  assert.equal(io.calls[1].headers.Authorization, undefined);
});

test("the token never appears in output or reasons", async () => {
  const config = { source: { url: URL_SOURCE }, token: { env: "CATALOG_TOKEN" } };
  for (const fetch of [routes({ [URL_SOURCE]: () => json(snapshot()) }), async () => new Response("no", { status: 401 })]) {
    const io = fakeIo({ env: { CATALOG_TOKEN: SECRET }, fetch });
    const { output } = await runCatalog(["consult"], { cwd: repoWith({ config }), io });
    assert.ok(output.length > 0);
    assert.ok(!output.includes(SECRET));
  }
});

// Task 12: GitHub release sources

const release = (assets = [{ name: "catalog-snapshot.json", url: ASSET_API }], tag = "index-a1") => () => json({ tag_name: tag, assets });
const releaseSource = (extra = {}) => ({ githubRelease: { repo: "example-org/example-catalog", asset: "catalog-snapshot.json", ...extra } });

test("reads the latest release asset", async () => {
  const io = fakeIo({
    fetch: routes({ [RELEASE]: release(), [ASSET_API]: () => redirect(ASSET_CDN), [ASSET_CDN]: () => json(snapshot()) }),
  });
  const result = await readSnapshot(configOf({ source: releaseSource() }), { cwd: repoWith(), io });
  assert.equal(result.ok, true);
  assert.equal(result.releaseTag, "index-a1");
  assert.equal(io.calls[0].headers.Accept, "application/vnd.github+json");
  assert.equal(io.calls[1].headers.Accept, "application/octet-stream");
});

test("reads a named release", async () => {
  const tagged = `${API}/repos/example-org/example-catalog/releases/tags/index-a0`;
  const io = fakeIo({ fetch: routes({ [tagged]: release(undefined, "index-a0"), [ASSET_API]: () => json(snapshot()) }) });
  const result = await readSnapshot(configOf({ source: releaseSource({ release: "index-a0" }) }), { cwd: repoWith(), io });
  assert.equal(result.releaseTag, "index-a0");
});

test("uses a GitHub Enterprise API", async () => {
  const ghe = "https://ghe.example.test/api/v3";
  const asset = `${ghe}/repos/example-org/example-catalog/releases/assets/7`;
  const io = fakeIo({
    fetch: routes({
      [`${ghe}/repos/example-org/example-catalog/releases/latest`]: release([{ name: "catalog-snapshot.json", url: asset }]),
      [asset]: () => json(snapshot()),
    }),
  });
  const result = await readSnapshot(configOf({ source: releaseSource({ api: `${ghe}/` }) }), { cwd: repoWith(), io });
  assert.equal(result.ok, true);
});

test("names a missing release", async () => {
  const result = await readSnapshot(configOf({ source: releaseSource() }), { cwd: repoWith(), io: fakeIo({ fetch: routes({}) }) });
  assert.equal(result.reason, "no such release: latest in example-org/example-catalog");
});

test("names a missing asset and lists the others", async () => {
  const io = fakeIo({ fetch: routes({ [RELEASE]: release([{ name: "semantic-index.json", url: ASSET_API }]) }) });
  const result = await readSnapshot(configOf({ source: releaseSource() }), { cwd: repoWith(), io });
  assert.equal(result.reason, "no such asset: catalog-snapshot.json in release index-a1 (assets: semantic-index.json)");
});

test("sends the token to the API host only", async () => {
  const config = configOf({ source: releaseSource(), token: { env: "CATALOG_TOKEN" } });
  const io = fakeIo({
    env: { CATALOG_TOKEN: SECRET },
    fetch: routes({ [RELEASE]: release(), [ASSET_API]: () => redirect(ASSET_CDN), [ASSET_CDN]: () => json(snapshot()) }),
  });
  await readSnapshot(config, { cwd: repoWith(), io });
  assert.deepEqual(
    io.calls.map((c) => [new URL(c.url).host, c.headers.Authorization !== undefined]),
    [["api.github.com", true], ["api.github.com", true], ["downloads.example.test", false]],
  );
});

test("the release tag reaches the consult output", async () => {
  const io = fakeIo({ fetch: routes({ [RELEASE]: release(), [ASSET_API]: () => json(snapshot()) }) });
  const { json: out } = await runCatalog(["consult"], { cwd: repoWith({ config: { source: releaseSource() } }), io });
  assert.equal(out.status, "consulted");
  assert.equal(out.catalog.releaseTag, "index-a1");
  assert.deepEqual(out.catalog.source, {
    githubRelease: { repo: "example-org/example-catalog", asset: "catalog-snapshot.json", release: "latest", api: API },
  });
});
