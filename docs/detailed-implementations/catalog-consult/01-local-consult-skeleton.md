# 01 — Local consult skeleton (Tasks 1–4)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment is the walking skeleton: the thinnest end-to-end consult of a catalog snapshot kept at a path in the repo. It delivers B1, B2, B3, B6, B10, B12 and B32, and its tasks respect Q1, Q5 and Q6. It depends on nothing but the existing `LifecycleKit`. When it is done, a repo with a `.pencils-down/catalog.json` that names a local snapshot gets a one-line catalog report and a not-consulted or no-applicable-entries record from feature-architect, and a repo without one sees no change. The contract check, remote sources and the guidance rules come in later increments, so in this increment the consult trusts the snapshot's shape.

### Task 1: config parsing and applicability matching

**Files:**
- Create: `installer/assets/lifecycle/scripts/feature-catalog.mjs`
- Create: `installer/tests/helpers/catalog-fixtures.mjs`
- Test: `installer/tests/catalog-core.test.mjs`

**Interfaces:**

```js
// Produces (feature-catalog.mjs), used by every later task:
export const CONFIG_PATH = ".pencils-down/catalog.json";
export const STRENGTHS = ["required", "preferred", "permitted", "discouraged", "prohibited"]; // strongest first
export const STATUSES = ["proposed", "active", "retired"];
export const CONCERNS = [/* identity ... security, other: 12 values, in this order */];
export const SUPPORTED_MAJOR = 1;
export const MAX_ENTRIES = 1000;
export const MAX_BYTES = 5 * 1024 * 1024;
export const DEFAULT_API = "https://api.github.com";

// CatalogConfig, the parsed .pencils-down/catalog.json:
// {
//   source: { kind: "path", path } | { kind: "url", url } |
//           { kind: "githubRelease", repo: "owner/name", asset, release: "latest" | tag, api },
//   token: null | { kind: "env", name } | { kind: "command", argv: string[] },
//   context: { [dimension: string]: string[] }   // a single string in the file becomes a list of one
// }
export function parseConfig(text) {}            // -> { ok: true, config, ignoredKeys: string[] } | { ok: false, reason }
export function parseTag(tag) {}                // "workload-type:online" -> { dimension, value }
export function matchEntry(entry, context) {}   // -> { applies, unconfirmed: string[], partial: [{ dimension, matched }] }
export function isActive(entry, today) {}       // today is "YYYY-MM-DD"
export function compareEntries(a, b) {}         // strength order, then id

// Produces (helpers/catalog-fixtures.mjs), used by every later test file:
// TODAY, entry(overrides), snapshot(entries, overrides), repoWith({ config, files }),
// fakeIo({ fetch, env, runCommand, now, timeoutMs }) -> io with .calls and .commands,
// routes(map), json(body, status), redirect(location, status), runCatalog(argv, { cwd, io }) -> { code, output, json }
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/helpers/catalog-fixtures.mjs`. Every later test file uses it, so it is complete now:

```js
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { main } from "../../assets/lifecycle/scripts/feature.mjs";
import { tempDir } from "./fake-gh.mjs";

export const TODAY = "2026-12-06";

// A catalog entry that passes the contract check with no warnings. Override any field.
export function entry(overrides = {}) {
  return {
    id: "E1",
    title: "Entry one",
    summary: "One line about entry one.",
    kind: "technology",
    strength: "preferred",
    link: "https://catalog.example.test/rev-1/entries/E1",
    applicability: [],
    concerns: ["identity"],
    domain: { name: "Identity", authority: "Identity board", contact: "identity@example.test" },
    agentConsiderations: ["Prefer the managed option."],
    ...overrides,
  };
}

// A contract 1.0.0 snapshot holding the given entries. Override any top-level field.
export function snapshot(entries = [entry()], overrides = {}) {
  return {
    contractVersion: "1.0.0",
    name: "Example catalog",
    revision: "rev-1",
    contact: "catalog@example.test",
    vocabulary: { "workload-type": ["online", "batch"], hosting: ["cloud", "on-premises"] },
    entries,
    ...overrides,
  };
}

// A temp repo. `config` becomes .pencils-down/catalog.json; `files` maps paths to contents.
export function repoWith({ config, files = {} } = {}) {
  const dir = tempDir();
  const write = (path, content) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), typeof content === "string" ? content : JSON.stringify(content));
  };
  if (config !== undefined) write(".pencils-down/catalog.json", config);
  for (const [path, content] of Object.entries(files)) write(path, content);
  return dir;
}

// A stand-in for makeCatalogIo(). Every fetch is recorded in `calls`; with no `fetch` handler,
// any network call fails the test.
export function fakeIo({ fetch, env = {}, runCommand, now = new Date(`${TODAY}T12:00:00Z`), timeoutMs = 30_000 } = {}) {
  const calls = [];
  const commands = [];
  return {
    calls,
    commands,
    fetch: async (url, init) => {
      calls.push({ url, headers: { ...init.headers }, redirect: init.redirect });
      if (!fetch) throw new Error(`unexpected network call to ${url}`);
      return fetch(url, init);
    },
    env,
    now: () => now,
    tempDir: tempDir(),
    runCommand: async (argv, options) => {
      commands.push({ argv, options });
      if (!runCommand) throw new Error("unexpected command");
      return runCommand(argv, options);
    },
    timeoutMs,
  };
}

// Answers each URL from a map of URL to a function returning a Response; anything else is a 404.
export function routes(map) {
  return async (url) => (map[url] ? map[url]() : new Response("not found", { status: 404 }));
}

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
export const redirect = (location, status = 302) => new Response(null, { status, headers: { location } });

// Runs `feature.mjs catalog <argv>` and parses its JSON output when there is some.
export async function runCatalog(argv, { cwd, io }) {
  const lines = [];
  const code = await main(["catalog", ...argv], { gh: null, out: (line) => lines.push(line), cwd, io });
  const output = lines.join("\n");
  let parsed = null;
  try {
    parsed = JSON.parse(output);
  } catch {}
  return { code, output, json: parsed };
}
```

Create `installer/tests/catalog-core.test.mjs`:

```js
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-core.test.mjs`
Expected: FAIL, because `feature-catalog.mjs` does not exist yet (ERR_MODULE_NOT_FOUND).

- [ ] **Step 3: Create the catalog core**

Create `installer/assets/lifecycle/scripts/feature-catalog.mjs` with exactly this content. `isActive` checks only the status for now; Task 20 adds the sunset date.

```js
// The catalog consult's rules, with no I/O: the repo's catalog config, the snapshot schema and
// contract check, applicability matching, and the result `feature.mjs catalog consult` prints.
// Reading a snapshot from disk or the network is in feature-catalog-fetch.mjs.

export const CONFIG_PATH = ".pencils-down/catalog.json";
export const STRENGTHS = ["required", "preferred", "permitted", "discouraged", "prohibited"];
export const STATUSES = ["proposed", "active", "retired"];
export const CONCERNS = [
  "identity",
  "storage",
  "messaging",
  "scheduling",
  "integration",
  "mobile",
  "access",
  "scaling",
  "availability",
  "backup",
  "security",
  "other",
];
export const SUPPORTED_MAJOR = 1;
export const MAX_ENTRIES = 1000;
export const MAX_BYTES = 5 * 1024 * 1024;
export const DEFAULT_API = "https://api.github.com";

const CONFIG_KEYS = ["source", "token", "context"];

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const nonEmpty = (value) => typeof value === "string" && value.trim() !== "";
const fail = (reason) => ({ ok: false, reason });

function isHttps(value) {
  if (!nonEmpty(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.host !== "";
  } catch {
    return false;
  }
}

/**
 * Parses and validates the text of `.pencils-down/catalog.json`.
 * @param {string} text - The file's text.
 * @returns {{ok: true, config: CatalogConfig, ignoredKeys: string[]} | {ok: false, reason: string}}
 */
export function parseConfig(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return fail(`it is not valid JSON (${error.message})`);
  }
  if (!isObject(raw)) return fail("it must be a JSON object");
  if (raw.source === undefined) return fail("it has no source");
  const source = parseSource(raw.source);
  if (typeof source === "string") return fail(source);
  const token = raw.token === undefined ? null : parseToken(raw.token);
  if (typeof token === "string") return fail(token);
  const context = raw.context === undefined ? {} : parseContext(raw.context);
  if (typeof context === "string") return fail(context);
  const ignoredKeys = Object.keys(raw).filter((key) => !CONFIG_KEYS.includes(key)).sort();
  return { ok: true, config: { source, token, context }, ignoredKeys };
}

function parseSource(source) {
  if (!isObject(source)) return "source must be an object with path, url or githubRelease";
  const kinds = ["path", "url", "githubRelease"].filter((kind) => Object.hasOwn(source, kind));
  if (kinds.length !== 1) return "source must have exactly one of path, url or githubRelease";
  const [kind] = kinds;
  if (kind === "path") {
    const path = source.path;
    if (!nonEmpty(path)) return "source.path must be a non-empty string";
    const escapes = path.split(/[\\/]/).includes("..");
    if (path.startsWith("/") || path.startsWith("\\") || /^[A-Za-z]:/.test(path) || escapes) {
      return `source.path must be relative to the repo root and stay inside it: ${path}`;
    }
    return { kind, path };
  }
  if (kind === "url") {
    if (!isHttps(source.url)) return `source.url must be an https URL: ${source.url}`;
    return { kind, url: source.url };
  }
  const release = source.githubRelease;
  if (!isObject(release)) return "source.githubRelease must be an object";
  if (!nonEmpty(release.repo) || !/^[^/\s]+\/[^/\s]+$/.test(release.repo)) {
    return "source.githubRelease.repo must be owner/name";
  }
  if (!nonEmpty(release.asset)) return "source.githubRelease.asset must be a non-empty string";
  if (release.release !== undefined && !nonEmpty(release.release)) {
    return 'source.githubRelease.release must be "latest" or a tag';
  }
  const api = release.api ?? DEFAULT_API;
  if (!isHttps(api)) return `source.githubRelease.api must be an https URL: ${api}`;
  return { kind, repo: release.repo, asset: release.asset, release: release.release ?? "latest", api: api.replace(/\/+$/, "") };
}

function parseToken(token) {
  if (!isObject(token)) return "token must be an object with env or command";
  const kinds = ["env", "command"].filter((kind) => Object.hasOwn(token, kind));
  if (kinds.length !== 1) return "token must have exactly one of env or command";
  if (kinds[0] === "env") {
    return nonEmpty(token.env) ? { kind: "env", name: token.env } : "token.env must name an environment variable";
  }
  const argv = token.command;
  if (!Array.isArray(argv) || argv.length === 0 || !argv.every(nonEmpty)) {
    return "token.command must be a non-empty array of strings";
  }
  return { kind: "command", argv };
}

function parseContext(context) {
  if (!isObject(context)) return "context must be an object of dimension to value or list of values";
  const out = {};
  for (const [dimension, value] of Object.entries(context)) {
    const values = Array.isArray(value) ? value : [value];
    if (values.length === 0 || !values.every(nonEmpty)) {
      return `context.${dimension} must be a string or a non-empty list of strings`;
    }
    out[dimension] = values;
  }
  return out;
}

/**
 * Splits an applicability tag `dimension:value` at its first colon.
 * @param {string} tag
 * @returns {{dimension: string, value: string}}
 */
export function parseTag(tag) {
  const at = tag.indexOf(":");
  return { dimension: tag.slice(0, at), value: tag.slice(at + 1) };
}

/**
 * Decides whether an entry applies to a repo context (B10, B11, B48).
 * @param {object} entry - A catalog entry with `applicability` tags.
 * @param {Object<string, string[]>} context - The repo context, each dimension a list of values.
 * @returns {{applies: boolean, unconfirmed: string[], partial: {dimension: string, matched: string[]}[]}}
 */
export function matchEntry(entry, context) {
  const wanted = new Map();
  for (const tag of entry.applicability ?? []) {
    const { dimension, value } = parseTag(tag);
    if (!wanted.has(dimension)) wanted.set(dimension, new Set());
    wanted.get(dimension).add(value);
  }
  const unconfirmed = [];
  const partial = [];
  for (const dimension of [...wanted.keys()].sort()) {
    const repoValues = context[dimension];
    if (!repoValues) {
      unconfirmed.push(dimension);
      continue;
    }
    const matched = repoValues.filter((value) => wanted.get(dimension).has(value));
    if (matched.length === 0) return { applies: false, unconfirmed: [], partial: [] };
    if (matched.length < repoValues.length) partial.push({ dimension, matched });
  }
  return { applies: true, unconfirmed, partial };
}

/**
 * Tells whether an entry guides the architect (B12). Task 20 adds the sunset date.
 * @param {object} entry
 * @param {string} today - Today's date as YYYY-MM-DD (UTC).
 * @returns {boolean}
 */
export function isActive(entry, today) {
  return (entry.status ?? "active") === "active";
}

/** Orders entries strongest first, then by id (Q5). */
export function compareEntries(a, b) {
  const byStrength = STRENGTHS.indexOf(a.strength) - STRENGTHS.indexOf(b.strength);
  if (byStrength !== 0) return byStrength;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(catalog): parse the catalog config and match applicability"
git push
```

### Task 2: reading a local snapshot

**Files:**
- Create: `installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs`
- Test: `installer/tests/catalog-fetch.test.mjs`

**Interfaces:**

```js
// Consumes: MAX_BYTES from feature-catalog.mjs (Task 1).
// Produces (feature-catalog-fetch.mjs):
export class ReadError extends Error {}         // a failure whose message is safe to show as the reason
export function runCommand(argv, { timeoutMs }) {}   // -> Promise<stdout>; execFile, no shell
// CatalogIo: { fetch, env, now: () => Date, tempDir, runCommand, timeoutMs }
export function makeCatalogIo() {}              // -> CatalogIo with the real fetch, process.env, os.tmpdir(), 30_000 ms
export const tooLarge = (bytes) => "...";       // the "too large" reason
export async function readSnapshot(config, { cwd, io }) {}  // -> { ok: true, text, releaseTag? } | { ok: false, reason }
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/catalog-fetch.test.mjs`. Later tasks add to it.

```js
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-fetch.test.mjs`
Expected: FAIL with ERR_MODULE_NOT_FOUND for `feature-catalog-fetch.mjs`.

- [ ] **Step 3: Create the catalog reader**

Create `installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs`:

```js
// Every read the catalog consult makes: a snapshot at a path, at an https URL or in a GitHub
// release, the token for it, and the saved copy one run reads entries from. Like feature-gh.mjs,
// it takes its side effects as an `io` object so tests can replace them.

import { execFile } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_BYTES } from "./feature-catalog.mjs";

/** A failure whose message is safe to show the user as the reason the catalog was not consulted. */
export class ReadError extends Error {}

/**
 * Runs a command without a shell and resolves with its standard output.
 * @param {string[]} argv - The program and its arguments.
 * @param {{timeoutMs: number}} options
 * @returns {Promise<string>}
 */
export function runCommand(argv, { timeoutMs }) {
  return new Promise((resolve, reject) => {
    execFile(argv[0], argv.slice(1), { timeout: timeoutMs, shell: false, windowsHide: true, encoding: "utf8" }, (error, stdout) =>
      error ? reject(error) : resolve(stdout),
    );
  });
}

/**
 * The real side effects. Tests pass their own object with the same keys.
 * @returns {CatalogIo}
 */
export function makeCatalogIo() {
  return {
    fetch: (...args) => globalThis.fetch(...args),
    env: process.env,
    now: () => new Date(),
    tempDir: tmpdir(),
    runCommand,
    timeoutMs: 30_000,
  };
}

export const tooLarge = (bytes) => `the snapshot is too large: ${bytes} bytes, over the limit of ${MAX_BYTES} bytes`;

function readPath(cwd, path) {
  const file = join(cwd, path);
  if (!existsSync(file)) return { ok: false, reason: `the snapshot file is missing: ${path}` };
  const { size } = statSync(file);
  if (size > MAX_BYTES) return { ok: false, reason: tooLarge(size) };
  return { ok: true, text: readFileSync(file, "utf8") };
}

/**
 * Reads the configured snapshot once. Tasks 10 to 12 add url and GitHub release sources.
 * @param {CatalogConfig} config
 * @param {{cwd: string, io: CatalogIo}} options
 * @returns {Promise<{ok: true, text: string, releaseTag?: string} | {ok: false, reason: string}>}
 */
export async function readSnapshot(config, { cwd, io }) {
  const { source } = config;
  if (source.kind === "path") return readPath(cwd, source.path);
  return { ok: false, reason: `${source.kind} sources are not supported yet` };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(catalog): read a local snapshot"
git push
```

### Task 3: the catalog consult command

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-catalog.mjs` (add `notConsulted`, `describeSource`, `summarise`, `consultSnapshot`, `consultText`)
- Modify: `installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs` (add `saveSnapshot`)
- Modify: `installer/assets/lifecycle/scripts/feature.mjs` (imports, the `catalog` command, `main`, the entry point)
- Test: `installer/tests/catalog-cli.test.mjs`

**Interfaces:**

```js
// Consumes: parseConfig, matchEntry, isActive, compareEntries (Task 1); readSnapshot, makeCatalogIo (Task 2).
// Produces (feature-catalog.mjs):
export function notConsulted(reason, extra = {}) {}  // -> { status: "not-consulted", reason, ...extra }
export function describeSource(source) {}           // -> { path } | { url } | { githubRelease: { repo, asset, release, api } }
export function consultSnapshot({ snapshot, config, ignoredKeys, today, releaseTag }) {} // -> ConsultResult without snapshotFile
export function consultText(text, options) {}       // -> ConsultResult; Task 9 adds the contract check
// ConsultResult:
// { status: "consulted" | "nothing-applicable" | "not-consulted", reason?,
//   catalog: { name, contractVersion, revision, contact, source, releaseTag },
//   entries: Summary[], proposed: Summary[], unsetDimensions: [], unknownContext: [], ignoredConfigKeys: [],
//   snapshotFile }
// Summary: { id, title, summary, strength, concerns, link, status?, sunset?, marks? }
//   status only when not "active", sunset only when set, marks only when there are some (Tasks 14 and 21).
// Produces (feature-catalog-fetch.mjs):
export function saveSnapshot(text, revision, io) {} // -> path under io.tempDir/pencils-down-catalog/
// Produces (feature.mjs): the "catalog" subcommand. `node scripts/feature.mjs catalog consult` prints one
// compact JSON ConsultResult and exits 0 for every outcome. main(argv, { gh, out, cwd, io }) returns a
// Promise for the catalog command and a number for every other command.
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/catalog-cli.test.mjs`. Later tasks add to it.

```js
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-cli.test.mjs`
Expected: FAIL: `catalog is a registered subcommand` fails, and the consult tests fail because `catalog` prints the usage line.

- [ ] **Step 3: Add the consult result to the catalog core**

Append to `feature-catalog.mjs`:

```js
/** The consult result for every case where the catalog was not consulted. */
export function notConsulted(reason, extra = {}) {
  return { status: "not-consulted", reason, ...extra };
}

/** The source as configured, for the output and the record. Never holds a token. */
export function describeSource(source) {
  if (source.kind === "path") return { path: source.path };
  if (source.kind === "url") return { url: source.url };
  const { repo, asset, release, api } = source;
  return { githubRelease: { repo, asset, release, api } };
}

function summarise(entry) {
  const summary = {
    id: entry.id,
    title: entry.title,
    summary: entry.summary,
    strength: entry.strength,
    concerns: entry.concerns ?? [],
    link: entry.link,
  };
  // Fields that hold their default are left out, to keep 1,000 summaries within Q3's 250 KB.
  if ((entry.status ?? "active") !== "active") summary.status = entry.status;
  if (entry.sunset !== undefined) summary.sunset = entry.sunset;
  return summary;
}

/**
 * Builds the consult result from a snapshot that has passed the check.
 * @param {object} options
 * @param {object} options.snapshot - The parsed snapshot.
 * @param {CatalogConfig} options.config - The parsed config.
 * @param {string[]} [options.ignoredKeys] - Unknown config keys (B7).
 * @param {string} options.today - Today as YYYY-MM-DD.
 * @param {string|null} [options.releaseTag] - The release tag for a GitHub release source.
 * @returns {ConsultResult} Without `snapshotFile`, which the caller adds.
 */
export function consultSnapshot({ snapshot, config, ignoredKeys = [], today, releaseTag = null }) {
  const catalog = {
    name: snapshot.name,
    contractVersion: snapshot.contractVersion,
    revision: snapshot.revision,
    contact: snapshot.contact ?? null,
    source: describeSource(config.source),
    releaseTag,
  };
  const entries = [];
  const proposed = [];
  for (const entry of snapshot.entries) {
    const match = matchEntry(entry, config.context);
    if (!match.applies) continue;
    if ((entry.status ?? "active") === "proposed") proposed.push(summarise(entry));
    else if (isActive(entry, today)) entries.push(summarise(entry));
  }
  entries.sort(compareEntries);
  proposed.sort(compareEntries);
  return {
    status: entries.length > 0 ? "consulted" : "nothing-applicable",
    catalog,
    entries,
    proposed,
    unsetDimensions: [],
    unknownContext: [],
    ignoredConfigKeys: [],
  };
}

/**
 * Turns the text of a snapshot into the consult result. Task 9 adds the contract check.
 * @param {string} text - The snapshot's text.
 * @param {object} options - As for consultSnapshot, without `snapshot`.
 * @returns {ConsultResult}
 */
export function consultText(text, options) {
  let snapshot;
  try {
    snapshot = JSON.parse(text);
  } catch {
    return notConsulted("the snapshot is not valid JSON");
  }
  if (!isObject(snapshot) || !Array.isArray(snapshot.entries)) return notConsulted("the snapshot is not a JSON object with entries");
  return consultSnapshot({ snapshot, ...options });
}
```

- [ ] **Step 4: Add saveSnapshot to the reader**

In `feature-catalog-fetch.mjs`, replace the `node:fs` import line and add the crypto import:

```js
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
```

Append:

```js
/**
 * Saves the snapshot one run read, so `catalog get` uses the same revision (B46).
 * @returns {string} The saved file's path.
 */
export function saveSnapshot(text, revision, io) {
  const dir = join(io.tempDir, "pencils-down-catalog");
  mkdirSync(dir, { recursive: true });
  const safe = String(revision).replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 64);
  const hash = createHash("sha256").update(text).digest("hex").slice(0, 12);
  const file = join(dir, `${safe}-${hash}.json`);
  writeFileSync(file, text);
  return file;
}
```

- [ ] **Step 5: Add the catalog command to feature.mjs**

1. After the line `import { makeGh } from "./feature-gh.mjs";` add:

```js
import { CONFIG_PATH, consultText, notConsulted, parseConfig } from "./feature-catalog.mjs";
import { makeCatalogIo, readSnapshot, saveSnapshot } from "./feature-catalog-fetch.mjs";
```

2. Immediately above `const COMMANDS = {`, add:

```js
const printJson = (out, value) => {
  out(JSON.stringify(value));
  return 0;
};

const isoDate = (date) => date.toISOString().slice(0, 10);

// Consults the repo's catalog once and prints the result as JSON. Every outcome exits 0: the
// consult is guidance, not a gate, so the skill reads `status`, not the exit code.
async function catalogConsult({ out, cwd, io }) {
  const configFile = join(cwd, CONFIG_PATH);
  if (!existsSync(configFile)) return printJson(out, notConsulted(`there is no ${CONFIG_PATH}`));
  const parsed = parseConfig(readFileSync(configFile, "utf8"));
  if (!parsed.ok) return printJson(out, notConsulted(`${CONFIG_PATH} is invalid: ${parsed.reason}`));
  const read = await readSnapshot(parsed.config, { cwd, io });
  if (!read.ok) return printJson(out, notConsulted(read.reason));
  const result = consultText(read.text, {
    config: parsed.config,
    ignoredKeys: parsed.ignoredKeys,
    today: isoDate(io.now()),
    releaseTag: read.releaseTag ?? null,
  });
  if (result.status !== "not-consulted") result.snapshotFile = saveSnapshot(read.text, result.catalog.revision, io);
  return printJson(out, result);
}

function catalog(opts, { out, cwd, io }) {
  if (opts.action === "consult") return catalogConsult({ out, cwd, io });
  throw new UsageError("catalog needs one of consult, get or check");
}
```

3. In `COMMANDS`, add `catalog,` after `promote,`.

4. Change the `main` signature to take an `io`:

```js
export function main(argv, { gh, out = console.log, cwd = process.cwd(), io = makeCatalogIo() } = {}) {
```

5. In `main`, replace this block:

```js
  try {
    return command(parseOptions(rest), { gh, out, cwd });
  } catch (error) {
    out(`feature ${name}: ${error.message}`);
    return 1;
  }
```

with:

```js
  const fail = (error) => {
    out(`feature ${name}: ${error.message}`);
    return 1;
  };
  try {
    const opts = name === "catalog" ? { ...parseOptions(rest.slice(1)), action: rest[0] } : parseOptions(rest);
    const result = command(opts, { gh, out, cwd, io });
    return result instanceof Promise ? result.catch(fail) : result;
  } catch (error) {
    return fail(error);
  }
```

6. Replace the entry point's last line, `process.exitCode = main(process.argv.slice(2), { gh: makeGh() });`, with:

```js
  Promise.resolve(main(process.argv.slice(2), { gh: makeGh() })).then((code) => {
    process.exitCode = code;
  });
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.
The existing `feature-cli*.test.mjs` files must still pass unchanged: every other command still returns a number.

- [ ] **Step 7: Commit and push**

```
git add -A
git commit -m "feat(catalog): add the catalog consult command"
git push
```

### Task 4: the consult section in feature-architect

**Files:**
- Modify: `installer/assets/lifecycle/skills/feature-architect/SKILL.md` (Work step 1, new `## Catalog consult` section)
- Test: `installer/tests/catalog-skill.test.mjs`

**Interfaces:**

```js
// Consumes: the `catalog consult` output (Task 3): status, reason, catalog.name, catalog.revision, entries, proposed.
// Consumes: tests/helpers/skill-text.mjs readSkill(name) -> string, section(text, heading) -> string.
// Produces (prose later tasks extend): the "## Catalog consult" section with "### Consulting" items 1 to 5.
// Later tasks add the subsections, in this order: Matching entries to needs, What each strength decides,
// Precedence, ADRs and catalog text, The Catalog guidance subsection, Running the phase again.
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/catalog-skill.test.mjs`. Later tasks add to it.

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONCERNS } from "../assets/lifecycle/scripts/feature-catalog.mjs";
import { readSkill, section } from "./helpers/skill-text.mjs";

const SKILLS = join(dirname(fileURLToPath(import.meta.url)), "../assets/lifecycle/skills");
const consult = () => section(readSkill("feature-architect"), "## Catalog consult");
const part = (heading) => section(readSkill("feature-architect"), heading);
const has = (text, ...needles) => {
  for (const needle of needles) assert.ok(text.includes(needle), needle);
};

// Task 4: the consult section

test("skill runs nothing without the config file", () => {
  has(
    consult(),
    "applies only when the repo has a `.pencils-down/catalog.json` file",
    "Check whether that file exists before anything else",
    "run no catalog command, ask no catalog question, mention no catalog to the user",
  );
  has(part("## Work"), "If the repo has a `.pencils-down/catalog.json` file, also consult the catalog now");
});

test("skill reports the catalog in one line", () => {
  has(part("### Consulting"), "`node scripts/feature.mjs catalog consult`", "in one line the catalog's name, its revision and how many entries apply");
});

test("skill records an invalid config and carries on", () => {
  has(part("### Consulting"), "If `status` is `not-consulted`, tell the user the `reason`", 'record "Catalog not consulted, because" followed by the reason');
});

test("skill records no applicable entries", () => {
  has(part("### Consulting"), "If `status` is `nothing-applicable`", 'record "No applicable entries" with the catalog\'s revision');
});

test("skill shows proposed entries as information only", () => {
  has(part("### Consulting"), "Entries listed under `proposed` are information only");
});

test("no other skill mentions the catalog", () => {
  for (const name of readdirSync(SKILLS)) {
    if (name === "feature-architect") continue;
    const text = readFileSync(join(SKILLS, name, "SKILL.md"), "utf8");
    assert.doesNotMatch(text, /catalog/i, name);
  }
});

test("work steps keep their numbers", () => {
  const work = part("## Work");
  for (const step of ["1. Read `01-vision.md`", "2. Settle the deployment", "3. Work out the rest of the shape", "4. Generate `03-architecture.md`", "5. For each significant decision", "6. Show the architecture"]) {
    assert.ok(work.includes(step), step);
  }
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-skill.test.mjs`
Expected: FAIL with `missing ## Catalog consult` and the missing Work-step sentence; `no other skill mentions the catalog` and `work steps keep their numbers` pass already.

- [ ] **Step 3: Edit the architect skill**

In `installer/assets/lifecycle/skills/feature-architect/SKILL.md`:

1. Work step 1 ends with "they count as what is built, as earlier features' architecture does." Append to that same line:

> If the repo has a `.pencils-down/catalog.json` file, also consult the catalog now, as Catalog consult below describes; if it has none, skip that section entirely.

2. Insert this section immediately above `## Checkpoint`, followed by one blank line:

```markdown
## Catalog consult

This section applies only when the repo has a `.pencils-down/catalog.json` file. Check whether that file exists before anything else. When it does not, skip this whole section: run no catalog command, ask no catalog question, mention no catalog to the user, and add no catalog guidance to the architecture.

A catalog is an organisation's list of patterns, technologies and standards, each with a strength: required, preferred, permitted, discouraged or prohibited. It is guidance, not a gate: it changes what you propose, what you ask and what needs an ADR, and it never stops the phase.

### Consulting

1. Run `node scripts/feature.mjs catalog consult` once, and read its JSON output.
2. If `status` is `consulted`, tell the user in one line the catalog's name, its revision and how many entries apply.
3. If `status` is `nothing-applicable`, carry on as you would with no catalog, and record "No applicable entries" with the catalog's revision.
4. If `status` is `not-consulted`, tell the user the `reason`, then record "Catalog not consulted, because" followed by the reason, and work as you would with no catalog.
5. Entries listed under `proposed` are information only. Show them to the user where they bear on a need, but they never decide what is proposed, asked or recorded as a departure.
```

Use no backticked PascalCase terms in kit skills: target repos run their own ontology check over them.

- [ ] **Step 4: Check the Markdown terms**

Run: `git add -A && node scripts/check-ontology-terms.mjs`
Expected: `ontology term check: OK`.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): add the consult step to feature-architect"
git push
```
