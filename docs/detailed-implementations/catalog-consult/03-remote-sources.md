# 03 — Remote sources (Tasks 10–13)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment lets a `CatalogConfig` name a snapshot at an https URL or attached to a `GitHub` release, with an optional token, and names every way such a read can fail. It delivers B4, B5, B28 and B47, and its tasks respect Q2, Q4 and Q6. It depends on increments 01 and 02. When it is done, a repo can consult a private catalog published as release assets, the token reaches the configured host only, and an unreachable catalog is reported with a retry offer instead of failing the phase.

### Task 10: https reads with redirects, limits and named failures

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs`
- Test: `installer/tests/catalog-fetch.test.mjs`

**Interfaces:**

```js
// Consumes: ReadError, tooLarge, readPath (Task 2); MAX_BYTES (Task 1).
// Produces (feature-catalog-fetch.mjs):
export const MAX_REDIRECTS = 5;
export const USER_AGENT = "pencils-down-catalog";
export async function fetchFollowing(url, { headers, token, tokenHost, io, signal }) {} // -> Response
//   calls io.fetch with redirect: "manual"; follows up to 5 redirects itself; refuses a non-https target;
//   adds "Authorization: Bearer <token>" only while the request host equals tokenHost
export async function readBodyCapped(response, maxBytes) {} // -> text; ReadError when over maxBytes
// Reasons: "the snapshot was refused as unauthorised (HTTP 401)", "the snapshot was not found (HTTP 404)",
//   "the snapshot failed with HTTP <n>", "the catalog host is unreachable (<code>)",
//   "the read timed out after 30 seconds", "there were too many redirects (more than 5)"
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/catalog-fetch.test.mjs`:

```js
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-fetch.test.mjs`
Expected: FAIL: every https test gets "url sources are not supported yet".

- [ ] **Step 3: Add the https reader**

Append to `feature-catalog-fetch.mjs`, below `readPath`:

```js
export const MAX_REDIRECTS = 5;

export const USER_AGENT = "pencils-down-catalog";

function failureFor(status, what) {
  if (status === 401 || status === 403) return `${what} was refused as unauthorised (HTTP ${status})`;
  if (status === 404) return `${what} was not found (HTTP 404)`;
  return `${what} failed with HTTP ${status}`;
}

/**
 * Fetches a URL, following redirects itself so the token goes only to `tokenHost` (ADR 0004).
 * @param {string} url - An https URL.
 * @param {{headers?: object, token?: string|null, tokenHost?: string|null, io: CatalogIo, signal?: AbortSignal}} options
 * @returns {Promise<Response>} The first response that is not a redirect.
 */
export async function fetchFollowing(url, { headers = {}, token = null, tokenHost = null, io, signal }) {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const sendToken = token !== null && new URL(current).host === tokenHost;
    const response = await io.fetch(current, {
      headers: { "User-Agent": USER_AGENT, ...headers, ...(sendToken ? { Authorization: `Bearer ${token}` } : {}) },
      redirect: "manual",
      signal,
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      const next = new URL(location, current);
      if (next.protocol !== "https:") throw new ReadError(`a redirect pointed to a URL that is not https: ${next.origin}`);
      current = next.href;
      continue;
    }
    return response;
  }
  throw new ReadError(`there were too many redirects (more than ${MAX_REDIRECTS})`);
}

/**
 * Reads a response body as text, refusing more than `maxBytes` (Q3).
 * @returns {Promise<string>}
 */
export async function readBodyCapped(response, maxBytes) {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new ReadError(tooLarge(declared));
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new ReadError(tooLarge(total));
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function readUrl(url, { token, io, signal }) {
  const response = await fetchFollowing(url, { headers: { Accept: "application/json" }, token, tokenHost: new URL(url).host, io, signal });
  if (!response.ok) throw new ReadError(failureFor(response.status, "the snapshot"));
  return { text: await readBodyCapped(response, MAX_BYTES) };
}

function reasonFor(error, io) {
  if (error instanceof ReadError) return error.message;
  if (error?.name === "TimeoutError" || error?.name === "AbortError") {
    return `the read timed out after ${io.timeoutMs / 1000} seconds`;
  }
  return `the catalog host is unreachable (${error?.cause?.code ?? error?.message ?? "unknown error"})`;
}
```

Move the two `export const` lines up to sit under the imports. Then replace `readSnapshot` with:

```js
/**
 * Reads the configured snapshot once. Task 11 adds the token and Task 12 the GitHub release source.
 * @param {CatalogConfig} config
 * @param {{cwd: string, io: CatalogIo}} options
 * @returns {Promise<{ok: true, text: string, releaseTag?: string} | {ok: false, reason: string}>}
 */
export async function readSnapshot(config, { cwd, io }) {
  const { source } = config;
  if (source.kind === "path") return readPath(cwd, source.path);
  if (source.kind !== "url") return { ok: false, reason: `${source.kind} sources are not supported yet` };
  const signal = AbortSignal.timeout(io.timeoutMs);
  try {
    return { ok: true, ...(await readUrl(source.url, { token: null, io, signal })) };
  } catch (error) {
    return { ok: false, reason: reasonFor(error, io) };
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(catalog): read a snapshot over https"
git push
```

### Task 11: tokens

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs`
- Test: `installer/tests/catalog-fetch.test.mjs`

**Interfaces:**

```js
// Consumes: fetchFollowing, readUrl (Task 10); io.env and io.runCommand (Task 2).
// Produces (feature-catalog-fetch.mjs):
export const TOKEN_COMMAND_MS = 10_000;
export async function resolveToken(spec, io) {} // -> token | null
//   { kind: "env", name }: io.env[name], trimmed; unset or empty -> ReadError "the token variable NAME is not set"
//   { kind: "command", argv }: io.runCommand(argv, { timeoutMs: 10_000 }), trimmed;
//     failure -> ReadError "the token command <argv[0]> failed (<code>)", never its output
// The token appears in no output, reason or file (Q4).
```

- [ ] **Step 1: Write the failing test**

In `installer/tests/catalog-fetch.test.mjs`, change the reader import to:

```js
import { readSnapshot, resolveToken } from "../assets/lifecycle/scripts/feature-catalog-fetch.mjs";
```

Then append:

```js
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-fetch.test.mjs`
Expected: FAIL with a SyntaxError: no export named `resolveToken`.

- [ ] **Step 3: Add token resolution**

Add `TOKEN_COMMAND_MS` under the other constants, and append `resolveToken` below `tooLarge`:

```js
export const TOKEN_COMMAND_MS = 10_000;

/**
 * Resolves the configured token (B5). Errors never include the command's output.
 * @param {{kind: "env", name: string} | {kind: "command", argv: string[]} | null} spec
 * @param {CatalogIo} io
 * @returns {Promise<string|null>}
 */
export async function resolveToken(spec, io) {
  if (!spec) return null;
  if (spec.kind === "env") {
    const value = io.env[spec.name];
    if (typeof value !== "string" || value.trim() === "") throw new ReadError(`the token variable ${spec.name} is not set`);
    return value.trim();
  }
  let stdout;
  try {
    stdout = await io.runCommand(spec.argv, { timeoutMs: TOKEN_COMMAND_MS });
  } catch (error) {
    const code = error?.code === undefined ? "" : ` (${error.code})`;
    throw new ReadError(`the token command ${spec.argv[0]} failed${code}`);
  }
  const value = String(stdout ?? "").trim();
  if (value === "") throw new ReadError(`the token command ${spec.argv[0]} printed no token`);
  return value;
}
```

Then replace `readSnapshot` with:

```js
/**
 * Reads the configured snapshot once. Task 12 adds the GitHub release source.
 * @param {CatalogConfig} config
 * @param {{cwd: string, io: CatalogIo}} options
 * @returns {Promise<{ok: true, text: string, releaseTag?: string} | {ok: false, reason: string}>}
 */
export async function readSnapshot(config, { cwd, io }) {
  const { source } = config;
  if (source.kind === "path") return readPath(cwd, source.path);
  if (source.kind !== "url") return { ok: false, reason: `${source.kind} sources are not supported yet` };
  const signal = AbortSignal.timeout(io.timeoutMs);
  try {
    const token = await resolveToken(config.token, io);
    return { ok: true, ...(await readUrl(source.url, { token, io, signal })) };
  } catch (error) {
    return { ok: false, reason: reasonFor(error, io) };
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(catalog): send a token to the configured host only"
git push
```

### Task 12: GitHub release sources

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-catalog-fetch.mjs`
- Test: `installer/tests/catalog-fetch.test.mjs`

**Interfaces:**

```js
// Consumes: fetchFollowing, readBodyCapped, failureFor (Task 10); resolveToken (Task 11).
// Produces: readSnapshot reads { kind: "githubRelease", repo, asset, release, api } sources and returns
//   { ok: true, text, releaseTag }. Requests, all with "X-GitHub-Api-Version: 2022-11-28" and the token for the API host:
//   1. GET <api>/repos/<repo>/releases/latest (or /releases/tags/<tag>), Accept application/vnd.github+json
//      404 -> "no such release: <release> in <repo>"
//   2. the asset found by exact name; missing -> "no such asset: <asset> in release <tag> (assets: a, b)"
//   3. GET the asset's API url, Accept application/octet-stream; the redirect to the download host carries no token
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/catalog-fetch.test.mjs`:

```js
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-fetch.test.mjs`
Expected: FAIL: release tests get "githubRelease sources are not supported yet".

- [ ] **Step 3: Add the release reader**

Append `readRelease` below `readUrl`:

```js
async function readRelease(source, { token, io, signal }) {
  const tokenHost = new URL(source.api).host;
  const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  const which = source.release === "latest" ? "releases/latest" : `releases/tags/${encodeURIComponent(source.release)}`;
  const lookup = await fetchFollowing(`${source.api}/repos/${source.repo}/${which}`, { headers, token, tokenHost, io, signal });
  if (lookup.status === 404) throw new ReadError(`no such release: ${source.release} in ${source.repo}`);
  if (!lookup.ok) throw new ReadError(failureFor(lookup.status, `the release lookup for ${source.repo}`));
  const release = JSON.parse(await readBodyCapped(lookup, MAX_BYTES));
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const asset = assets.find((candidate) => candidate.name === source.asset);
  if (!asset) {
    const names = assets.map((candidate) => candidate.name).join(", ") || "none";
    throw new ReadError(`no such asset: ${source.asset} in release ${release.tag_name} (assets: ${names})`);
  }
  const download = await fetchFollowing(asset.url, { headers: { ...headers, Accept: "application/octet-stream" }, token, tokenHost, io, signal });
  if (!download.ok) throw new ReadError(failureFor(download.status, `the asset ${source.asset}`));
  return { text: await readBodyCapped(download, MAX_BYTES), releaseTag: release.tag_name };
}
```

Then replace `readSnapshot` with its final form:

```js
/**
 * Reads the configured snapshot once (B3, B4, B28, B47).
 * @param {CatalogConfig} config
 * @param {{cwd: string, io: CatalogIo}} options
 * @returns {Promise<{ok: true, text: string, releaseTag?: string} | {ok: false, reason: string}>}
 */
export async function readSnapshot(config, { cwd, io }) {
  const { source } = config;
  if (source.kind === "path") return readPath(cwd, source.path);
  const signal = AbortSignal.timeout(io.timeoutMs);
  try {
    const token = await resolveToken(config.token, io);
    const read = source.kind === "url" ? await readUrl(source.url, { token, io, signal }) : await readRelease(source, { token, io, signal });
    return { ok: true, ...read };
  } catch (error) {
    return { ok: false, reason: reasonFor(error, io) };
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(catalog): read a snapshot from a GitHub release"
git push
```

### Task 13: failures and retry in the skill

**Files:**
- Modify: `installer/assets/lifecycle/skills/feature-architect/SKILL.md` (`### Consulting` items 2 and 4)
- Test: `installer/tests/catalog-skill.test.mjs`

**Interfaces:**

```js
// Consumes: the not-consulted reasons from Tasks 9 to 12, catalog.releaseTag (Task 12),
//   and the not-consulted fields errors and contact (Task 9).
// Produces (prose): retry or carry on for a snapshot that could not be read; errors and contact for one that
//   fails the check; the release tag in the one-line report.
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/catalog-skill.test.mjs`:

```js
// Task 13: failures and retry

test("skill offers retry or carry on", () => {
  has(part("### Consulting"), "offer to retry or to carry on without the catalog", "show the `errors` listed and the catalog's `contact`");
});

test("skill names the release tag", () => {
  has(part("### Consulting"), "For a GitHub release source, also give the release tag (`catalog.releaseTag`)");
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-skill.test.mjs`
Expected: FAIL on both new tests.

- [ ] **Step 3: Edit the Consulting list**

In the `### Consulting` list, replace item 2 with:

```markdown
2. If `status` is `consulted`, tell the user in one line the catalog's name, its revision and how many entries apply. For a GitHub release source, also give the release tag (`catalog.releaseTag`).
```

and replace item 4 with:

```markdown
4. If `status` is `not-consulted`, tell the user the `reason`. When the snapshot could not be read (the host was unreachable, the request was refused as unauthorised, the file, release or asset was missing, or the read timed out), offer to retry or to carry on without the catalog; on retry, run the consult again. When the snapshot does not meet the contract, also show the `errors` listed and the catalog's `contact`, so the user can report it. On carrying on, record "Catalog not consulted, because" followed by the reason, and work as you would with no catalog.
```

- [ ] **Step 4: Check the Markdown terms**

Run: `git add -A && node scripts/check-ontology-terms.mjs`
Expected: `ontology term check: OK`.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): handle consult failures in feature-architect"
git push
```
