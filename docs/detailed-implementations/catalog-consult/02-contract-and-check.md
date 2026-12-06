# 02 — Contract and check (Tasks 5–9)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment publishes `CatalogContract` 1.0.0 and the check a provider runs, and makes the consult refuse any snapshot that fails that check. It delivers B29, B30, B31, B33, B40, B41, B42, B43, B44 and B45, and its tasks respect Q2, Q3, Q6 and Q7. It depends on increment 01. When it is done, a provider can validate a snapshot with the published schema or with `pencils-down-catalog-check`, and a broken, too large or wrong-major snapshot is recorded as not consulted rather than half-used. B31, B33 and B45 are P2 but belong here: they are rules of the same check, and splitting it would publish a half-specified contract.

### Task 5: the snapshot schema and its interpreter

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-catalog.mjs` (add `CONTRACT_VERSION`, `SNAPSHOT_SCHEMA`, `SCHEMA_KEYWORDS`, `validateSchema`)
- Test: `installer/tests/catalog-schema.test.mjs`

**Interfaces:**

```js
// Consumes: STRENGTHS, STATUSES, CONCERNS, isObject (Task 1).
// Produces (feature-catalog.mjs):
export const CONTRACT_VERSION = "1.0.0";
export const SNAPSHOT_SCHEMA = { /* JSON Schema draft 2020-12; the published file in Task 8 equals it */ };
export const SCHEMA_KEYWORDS = ["$schema", "$id", "title", "description", "type", "properties", "required",
  "items", "enum", "const", "pattern", "minLength", "uniqueItems"]; // no "format" (ADR 0002)
export function validateSchema(value, schema, path = "") {} // -> [{ path: "entries[3].link", message }]
// Patterns: link "^https://[^/\\s]+(/\\S*)?$", date "^\\d{4}-\\d{2}-\\d{2}$",
//           tag "^[a-z][a-z0-9-]*:\\S+$", contractVersion "^1\\.\\d+\\.\\d+$".
// A date such as 2026-02-30 matches the pattern and is accepted.
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/catalog-schema.test.mjs`. Task 6 adds to it.

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { SCHEMA_KEYWORDS, SNAPSHOT_SCHEMA, validateSchema } from "../assets/lifecycle/scripts/feature-catalog.mjs";
import { entry, snapshot } from "./helpers/catalog-fixtures.mjs";

const errorsFor = (value) => validateSchema(value, SNAPSHOT_SCHEMA);
const withEntry = (overrides) => snapshot([entry(overrides)]);

function keywordsIn(schema, found = new Set()) {
  for (const [key, value] of Object.entries(schema)) {
    found.add(key);
    if (key === "properties") for (const sub of Object.values(value)) keywordsIn(sub, found);
    if (key === "items") keywordsIn(value, found);
  }
  return found;
}

// Task 5: the schema and its interpreter

test("schema names draft 2020-12", () => {
  assert.equal(SNAPSHOT_SCHEMA.$schema, "https://json-schema.org/draft/2020-12/schema");
});

test("schema uses only the subset", () => {
  for (const keyword of keywordsIn(SNAPSHOT_SCHEMA)) assert.ok(SCHEMA_KEYWORDS.includes(keyword), keyword);
});

test("schema uses no format keyword", () => {
  assert.ok(!keywordsIn(SNAPSHOT_SCHEMA).has("format"));
  assert.ok(!SCHEMA_KEYWORDS.includes("format"));
});

test("a valid snapshot has no schema errors", () => {
  assert.deepEqual(errorsFor(snapshot()), []);
});

test("a missing MUST field is an error", () => {
  for (const field of ["id", "title", "summary", "kind", "strength", "link", "applicability"]) {
    const bare = entry();
    delete bare[field];
    assert.deepEqual(errorsFor(snapshot([bare])), [{ path: `entries[0].${field}`, message: "is required" }], field);
  }
  const top = snapshot();
  delete top.revision;
  assert.deepEqual(errorsFor(top), [{ path: "revision", message: "is required" }]);
});

test("a strength off the scale is an error", () => {
  assert.deepEqual(errorsFor(withEntry({ strength: "Preferred" })), [
    { path: "entries[0].strength", message: "must be one of required, preferred, permitted, discouraged, prohibited" },
  ]);
});

test("a concern off the list is an error", () => {
  const [error] = errorsFor(withEntry({ concerns: ["observability"] }));
  assert.equal(error.path, "entries[0].concerns[0]");
  assert.match(error.message, /^must be one of identity, storage/);
});

test("an http link is an error", () => {
  assert.equal(errorsFor(withEntry({ link: "http://catalog.example.test/E1" }))[0].path, "entries[0].link");
});

test("a relative link is an error", () => {
  for (const link of ["entries/E1", "https://", "https:///E1", "https://host/with space"]) {
    assert.equal(errorsFor(withEntry({ link })).length, 1, link);
  }
});

test("a malformed sunset is an error", () => {
  for (const sunset of ["next quarter", "2027-6-30", "30/06/2027"]) {
    assert.equal(errorsFor(withEntry({ sunset }))[0].path, "entries[0].sunset", sunset);
  }
});

test("an impossible calendar date is accepted", () => {
  assert.deepEqual(errorsFor(withEntry({ sunset: "2026-02-30" })), []);
});

test("an unsupported major is a schema error", () => {
  assert.equal(errorsFor(snapshot([entry()], { contractVersion: "2.0.0" }))[0].path, "contractVersion");
});

test("a later minor passes", () => {
  assert.deepEqual(errorsFor(snapshot([entry()], { contractVersion: "1.7.3" })), []);
});

test("unknown fields are ignored", () => {
  assert.deepEqual(errorsFor(snapshot([entry({ score: 3 })], { publisher: "x" })), []);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-schema.test.mjs`
Expected: FAIL with a SyntaxError: the module does not provide an export named `SCHEMA_KEYWORDS`.

- [ ] **Step 3: Add the schema and its interpreter**

In `feature-catalog.mjs`, add this line directly after `export const SUPPORTED_MAJOR = 1;`:

```js
export const CONTRACT_VERSION = "1.0.0";
```

Then append:

```js
const LINK = "^https://[^/\\s]+(/\\S*)?$";

const DATE = "^\\d{4}-\\d{2}-\\d{2}$";

const TAG = "^[a-z][a-z0-9-]*:\\S+$";

const text = { type: "string", minLength: 1 };

/** The JSON Schema for a contract 1.x snapshot (ADR 0002). Published as catalog-snapshot.schema.json. */
export const SNAPSHOT_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://raw.githubusercontent.com/jamiemitchellconsultants/pencils-down/catalog-contract-v1.0.0/installer/assets/catalog-contract/1.0.0/catalog-snapshot.schema.json",
  title: "Pencils Down catalog snapshot, contract 1.0.0",
  type: "object",
  required: ["contractVersion", "name", "revision", "vocabulary", "entries"],
  properties: {
    contractVersion: { type: "string", pattern: "^1\\.\\d+\\.\\d+$" },
    name: text,
    revision: text,
    contact: text,
    vocabulary: { type: "object" },
    entries: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "title", "summary", "kind", "strength", "link", "applicability"],
        properties: {
          id: text,
          title: text,
          summary: text,
          kind: text,
          strength: { type: "string", enum: STRENGTHS },
          link: { type: "string", pattern: LINK },
          applicability: { type: "array", items: { type: "string", pattern: TAG } },
          concerns: { type: "array", uniqueItems: true, items: { type: "string", enum: CONCERNS } },
          alternatives: { type: "array", items: text },
          domain: {
            type: "object",
            properties: { name: text, authority: text, contact: text },
          },
          agentConsiderations: { type: "array", items: text },
          status: { type: "string", enum: STATUSES },
          sunset: { type: "string", pattern: DATE },
          sources: { type: "array" },
        },
      },
    },
  },
};

/** The JSON Schema keywords the interpreter understands; the schema may use no others. */
export const SCHEMA_KEYWORDS = [
  "$schema",
  "$id",
  "title",
  "description",
  "type",
  "properties",
  "required",
  "items",
  "enum",
  "const",
  "pattern",
  "minLength",
  "uniqueItems",
];

function hasType(value, type) {
  if (type === "object") return isObject(value);
  if (type === "array") return Array.isArray(value);
  if (type === "integer") return Number.isInteger(value);
  if (type === "null") return value === null;
  return typeof value === type;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const child = (path, key) => (path === "" ? key : `${path}.${key}`);

/**
 * Validates a value against a schema written in the SCHEMA_KEYWORDS subset.
 * @returns {{path: string, message: string}[]} Every error, with a path such as `entries[3].link`.
 */
export function validateSchema(value, schema, path = "") {
  const errors = [];
  const report = (message, at = path) => errors.push({ path: at, message });
  if (schema.type !== undefined && !hasType(value, schema.type)) {
    report(`must be of type ${schema.type}`);
    return errors;
  }
  if (Object.hasOwn(schema, "const") && !same(value, schema.const)) report(`must be ${JSON.stringify(schema.const)}`);
  if (schema.enum !== undefined && !schema.enum.some((option) => same(option, value))) {
    report(`must be one of ${schema.enum.join(", ")}`);
  }
  if (typeof value === "string") {
    if (schema.minLength !== undefined && [...value].length < schema.minLength) {
      report(`must have at least ${schema.minLength} characters`);
    }
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, "u").test(value)) {
      report(`must match ${schema.pattern}`);
    }
  }
  if (Array.isArray(value)) {
    if (schema.uniqueItems && new Set(value.map((item) => JSON.stringify(item))).size !== value.length) {
      report("must not repeat items");
    }
    if (schema.items !== undefined) {
      value.forEach((item, i) => errors.push(...validateSchema(item, schema.items, `${path}[${i}]`)));
    }
  }
  if (isObject(value)) {
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) report("is required", child(path, key));
    for (const [key, sub] of Object.entries(schema.properties ?? {})) {
      if (Object.hasOwn(value, key)) errors.push(...validateSchema(value[key], sub, child(path, key)));
    }
  }
  return errors;
}
```

The `$id` names the tag `catalog-contract-v1.0.0` that ADR 0003 creates after the build merges; it does not need to resolve yet.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(catalog): define the snapshot schema and interpret it"
git push
```

### Task 6: the contract check

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-catalog.mjs` (add `contractMajor`, `checkSnapshot`, `formatCheck`)
- Test: `installer/tests/catalog-schema.test.mjs`

**Interfaces:**

```js
// Consumes: SNAPSHOT_SCHEMA, validateSchema (Task 5); SUPPORTED_MAJOR (Task 1).
// Produces (feature-catalog.mjs):
export function contractMajor(snapshot) {}   // "1.4.0" -> 1; anything not N.N.N -> null
// Finding: { entry: string | null, field: string, message: string }  (entry null for snapshot-level findings)
export function checkSnapshot(snapshot) {}   // -> { errors: Finding[], warnings: Finding[] }
//   errors: an unsupported major (reported alone), schema errors, duplicate ids, alternatives naming missing ids
//   warnings: missing concerns, domain or agentConsiderations; a discouraged or prohibited entry with no alternative
export function formatCheck(result) {}       // -> ["error E7 link: ...", "warning E8 ...", "check: 1 errors, 1 warnings"]
```

- [ ] **Step 1: Write the failing test**

In `installer/tests/catalog-schema.test.mjs`, replace the `feature-catalog.mjs` import line with:

```js
import {
  SCHEMA_KEYWORDS,
  SNAPSHOT_SCHEMA,
  checkSnapshot,
  contractMajor,
  formatCheck,
  validateSchema,
} from "../assets/lifecycle/scripts/feature-catalog.mjs";
```

Then append:

```js
// Task 6: the contract check

test("duplicate ids are errors", () => {
  const { errors } = checkSnapshot(snapshot([entry(), entry()]));
  assert.deepEqual(errors, [{ entry: "E1", field: "id", message: "is used by more than one entry" }]);
});

test("an alternative naming a missing id is an error", () => {
  const { errors } = checkSnapshot(snapshot([entry({ id: "D1", strength: "discouraged", alternatives: ["GONE"] })]));
  assert.deepEqual(errors, [{ entry: "D1", field: "alternatives", message: "names GONE, which the snapshot does not hold" }]);
});

test("missing SHOULD fields are warnings", () => {
  const bare = entry();
  delete bare.concerns;
  delete bare.domain;
  delete bare.agentConsiderations;
  const { errors, warnings } = checkSnapshot(snapshot([bare]));
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings.map((w) => w.field), ["concerns", "domain", "agentConsiderations"]);
});

test("a discouraged entry without an alternative is a warning", () => {
  const { errors, warnings } = checkSnapshot(snapshot([entry({ strength: "prohibited" })]));
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, [{ entry: "E1", field: "alternatives", message: "a prohibited entry should name an alternative (SHOULD)" }]);
});

test("findings name the entry id and field", () => {
  const result = checkSnapshot(snapshot([entry({ id: "E7", link: "ftp://x" }), entry({ id: "E8", strength: "prohibited" })]));
  assert.deepEqual(formatCheck(result), [
    "error E7 link: must match ^https://[^/\\s]+(/\\S*)?$",
    "warning E8 alternatives: a prohibited entry should name an alternative (SHOULD)",
    "check: 1 errors, 1 warnings",
  ]);
});

test("the check reports the major before anything else", () => {
  assert.equal(contractMajor(snapshot([entry()], { contractVersion: "3.1.0" })), 3);
  assert.equal(contractMajor({ contractVersion: "v1" }), null);
  const { errors } = checkSnapshot(snapshot([entry({ link: "nope" })], { contractVersion: "3.1.0" }));
  assert.deepEqual(errors, [{ entry: null, field: "contractVersion", message: "contract major 3 is not supported; this check supports major 1" }]);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-schema.test.mjs`
Expected: FAIL with a SyntaxError: no export named `checkSnapshot`.

- [ ] **Step 3: Add the check**

Append to `feature-catalog.mjs`:

```js
/**
 * Reads the major number of a snapshot's contract version.
 * @returns {number|null} Null when there is no version of the form N.N.N.
 */
export function contractMajor(snapshot) {
  const match = /^(\d+)\.\d+\.\d+$/.exec(isObject(snapshot) && typeof snapshot.contractVersion === "string" ? snapshot.contractVersion : "");
  return match ? Number(match[1]) : null;
}

function toFinding({ path, message }, snapshot) {
  const match = /^entries\[(\d+)\](?:\.(.+))?$/.exec(path);
  if (!match) return { entry: null, field: path, message };
  const entry = snapshot.entries[Number(match[1])];
  const id = isObject(entry) && nonEmpty(entry.id) ? entry.id : `entries[${match[1]}]`;
  return { entry: id, field: match[2] ?? "(entry)", message };
}

/**
 * The contract check (B41, B42): the schema, then duplicate ids and missing alternatives as
 * errors, then missing SHOULD fields as warnings. An unsupported major is reported alone.
 * @returns {{errors: Finding[], warnings: Finding[]}} Finding is {entry: string|null, field: string, message: string}.
 */
export function checkSnapshot(snapshot) {
  const errors = [];
  const warnings = [];
  const major = contractMajor(snapshot);
  if (major !== null && major !== SUPPORTED_MAJOR) {
    errors.push({
      entry: null,
      field: "contractVersion",
      message: `contract major ${major} is not supported; this check supports major ${SUPPORTED_MAJOR}`,
    });
    return { errors, warnings };
  }
  for (const error of validateSchema(snapshot, SNAPSHOT_SCHEMA)) errors.push(toFinding(error, snapshot));
  const entries = isObject(snapshot) && Array.isArray(snapshot.entries) ? snapshot.entries.filter(isObject) : [];
  const seen = new Set();
  for (const entry of entries) {
    if (!nonEmpty(entry.id)) continue;
    if (seen.has(entry.id)) errors.push({ entry: entry.id, field: "id", message: "is used by more than one entry" });
    seen.add(entry.id);
  }
  for (const entry of entries) {
    const id = nonEmpty(entry.id) ? entry.id : "(no id)";
    const alternatives = Array.isArray(entry.alternatives) ? entry.alternatives : [];
    for (const alternative of alternatives) {
      if (typeof alternative === "string" && !seen.has(alternative)) {
        errors.push({ entry: id, field: "alternatives", message: `names ${alternative}, which the snapshot does not hold` });
      }
    }
    for (const field of ["concerns", "domain", "agentConsiderations"]) {
      if (!Object.hasOwn(entry, field)) warnings.push({ entry: id, field, message: "is missing (SHOULD)" });
    }
    if (["discouraged", "prohibited"].includes(entry.strength) && alternatives.length === 0) {
      warnings.push({ entry: id, field: "alternatives", message: `a ${entry.strength} entry should name an alternative (SHOULD)` });
    }
  }
  return { errors, warnings };
}

/**
 * Formats a check result as lines, errors first, ending with a count line.
 * @returns {string[]}
 */
export function formatCheck({ errors, warnings }) {
  const line = (kind, { entry, field, message }) => `${kind} ${entry ?? "snapshot"} ${field}: ${message}`;
  return [
    ...errors.map((finding) => line("error", finding)),
    ...warnings.map((finding) => line("warning", finding)),
    `check: ${errors.length} errors, ${warnings.length} warnings`,
  ];
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(catalog): add the contract check rules"
git push
```

### Task 7: the provider check command

**Files:**
- Create: `installer/scripts/catalog-check.mjs`
- Modify: `installer/assets/lifecycle/scripts/feature.mjs` (add `runCatalogCheck` and `catalog check`)
- Modify: `package.json` (add the `pencils-down-catalog-check` bin)
- Test: `installer/tests/catalog-check.test.mjs`

**Interfaces:**

```js
// Consumes: checkSnapshot, formatCheck (Task 6).
// Produces (feature.mjs):
export function runCatalogCheck(file, out) {}  // -> 0 pass (warnings allowed) | 2 errors | 1 unreadable or not JSON
// `node scripts/feature.mjs catalog check --file <path>` runs it.
// Produces (installer/scripts/catalog-check.mjs), the bin `pencils-down-catalog-check <snapshot.json>`:
export function runCheck(argv, out = console.log) {} // -> exit code; usage error (1) unless exactly one argument
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/catalog-check.test.mjs`:

```js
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-check.test.mjs`
Expected: FAIL with ERR_MODULE_NOT_FOUND for `installer/scripts/catalog-check.mjs`.

- [ ] **Step 3: Add the check to feature.mjs**

1. Replace the `feature-catalog.mjs` import line with:

```js
import { CONFIG_PATH, checkSnapshot, consultText, formatCheck, notConsulted, parseConfig } from "./feature-catalog.mjs";
```

2. Add `runCatalogCheck` directly above `function catalog(`:

```js
/**
 * Runs the contract check on a snapshot file and prints its findings.
 * @returns {number} 0 when it passes, 2 when it has errors, 1 when the file cannot be read.
 */
export function runCatalogCheck(file, out) {
  let snapshot;
  try {
    snapshot = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    out(`check: cannot read ${file}: ${error.code === "ENOENT" ? "no such file" : error.message}`);
    return 1;
  }
  const result = checkSnapshot(snapshot);
  for (const line of formatCheck(result)) out(line);
  return result.errors.length > 0 ? 2 : 0;
}
```

3. Replace `function catalog(...)` with:

```js
function catalog(opts, { out, cwd, io }) {
  if (opts.action === "consult") return catalogConsult({ out, cwd, io });
  if (opts.action === "check") {
    need(opts, "file");
    return runCatalogCheck(resolve(cwd, opts.file), out);
  }
  throw new UsageError("catalog needs one of consult, get or check");
}
```

- [ ] **Step 4: Create the bin**

Create `installer/scripts/catalog-check.mjs` and make it executable (`chmod +x installer/scripts/catalog-check.mjs`):

```js
#!/usr/bin/env node
// The catalog contract check a provider runs in its own CI:
//   npx --yes --package=github:jamiemitchellconsultants/pencils-down#catalog-contract-v1 pencils-down-catalog-check <snapshot.json>
// Exit 0: passes (warnings allowed). Exit 2: errors, listed by entry id and field. Exit 1: unreadable file.

import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runCatalogCheck } from "../assets/lifecycle/scripts/feature.mjs";

/**
 * @param {string[]} argv - The arguments after the program name: one snapshot path.
 * @param {(line: string) => void} [out]
 * @returns {number} The exit code.
 */
export function runCheck(argv, out = console.log) {
  if (argv.length !== 1) {
    out("usage: pencils-down-catalog-check <snapshot.json>");
    return 1;
  }
  return runCatalogCheck(resolve(argv[0]), out);
}

// npx runs bins through a symlink, so compare real paths.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runCheck(process.argv.slice(2));
}
```

In `package.json`, add this line to `bin`, after `pencils-down-github-settings` (add a comma to that line):

```json
"pencils-down-catalog-check": "installer/scripts/catalog-check.mjs"
```

`files` already includes `installer/scripts` and `installer/assets`; leave `version` alone, because the release step moves it.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 6: Commit and push**

```
git add -A
git commit -m "feat(catalog): add the provider contract check"
git push
```

### Task 8: the published contract files

**Files:**
- Create: `installer/assets/catalog-contract/1.0.0/contract.md`
- Create: `installer/assets/catalog-contract/1.0.0/catalog-snapshot.schema.json` (generated)
- Create: `installer/assets/catalog-contract/1.0.0/example-snapshot.json`
- Create: `installer/assets/catalog-contract/published.json` (generated)
- Modify: `AGENTS.md` (Plugin folder and installer)
- Test: `installer/tests/catalog-contract.test.mjs`

**Interfaces:**

```js
// Consumes: CONTRACT_VERSION, SNAPSHOT_SCHEMA (Task 5); checkSnapshot (Task 6); STRENGTHS, STATUSES (Task 1).
// Produces: the contract 1.0.0 folder, frozen by published.json:
//   { "1.0.0": { "catalog-snapshot.schema.json": "<sha256>", "contract.md": "<sha256>", "example-snapshot.json": "<sha256>" } }
// A later contract version adds a new folder and a new key; it never edits a published folder.
```

- [ ] **Step 1: Write the failing test**

Create `installer/tests/catalog-contract.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTRACT_VERSION, SNAPSHOT_SCHEMA, STATUSES, STRENGTHS, checkSnapshot } from "../assets/lifecycle/scripts/feature-catalog.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const CONTRACT = join(ROOT, "installer/assets/catalog-contract");
const read = (...parts) => readFileSync(join(CONTRACT, ...parts), "utf8");
const versions = () => readdirSync(CONTRACT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const byVersion = (a, b) => a.split(".").map(Number).reduce((order, part, i) => order || part - b.split(".").map(Number)[i], 0);

test("the newest schema file equals the code", () => {
  const newest = versions().sort(byVersion).at(-1);
  assert.equal(newest, CONTRACT_VERSION);
  assert.deepEqual(JSON.parse(read(newest, "catalog-snapshot.schema.json")), SNAPSHOT_SCHEMA);
});

test("published files never change", () => {
  const published = JSON.parse(read("published.json"));
  assert.deepEqual(Object.keys(published).sort(byVersion), versions().sort(byVersion));
  for (const [version, files] of Object.entries(published)) {
    assert.deepEqual(Object.keys(files).sort(), readdirSync(join(CONTRACT, version)).sort(), version);
    for (const [name, hash] of Object.entries(files)) {
      const actual = createHash("sha256").update(readFileSync(join(CONTRACT, version, name))).digest("hex");
      assert.equal(actual, hash, `${version}/${name} changed after it was published`);
    }
  }
});

test("the example passes with no warnings", () => {
  assert.deepEqual(checkSnapshot(JSON.parse(read(CONTRACT_VERSION, "example-snapshot.json"))), { errors: [], warnings: [] });
});

test("the example covers every strength and status", () => {
  const { entries } = JSON.parse(read(CONTRACT_VERSION, "example-snapshot.json"));
  assert.deepEqual([...new Set(entries.map((e) => e.strength))].sort(), [...STRENGTHS].sort());
  assert.deepEqual([...new Set(entries.map((e) => e.status ?? "active"))].sort(), [...STATUSES].sort());
});

test("the contract document lists every MUST field", () => {
  const text = read(CONTRACT_VERSION, "contract.md");
  for (const field of ["contractVersion", "name", "revision", "vocabulary", "entries", "id", "title", "summary", "kind", "strength", "link", "applicability"]) {
    assert.match(text, new RegExp(`^\\| ${field} \\| MUST \\|`, "m"), field);
  }
});

test("the contract document gives the check command at the major tag", () => {
  const text = read(CONTRACT_VERSION, "contract.md");
  assert.ok(text.includes("npx --yes --package=github:jamiemitchellconsultants/pencils-down#catalog-contract-v1 pencils-down-catalog-check"));
  assert.ok(text.includes("catalog-contract-v1.0.0"));
});

test("AGENTS.md describes the contract tags", () => {
  const agents = readFileSync(join(ROOT, "AGENTS.md"), "utf8");
  for (const needle of ["installer/assets/catalog-contract/<version>/", "catalog-contract-v<major>.<minor>.<patch>", "move `catalog-contract-v<major>`"]) {
    assert.ok(agents.includes(needle), needle);
  }
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-contract.test.mjs`
Expected: FAIL with ENOENT for `installer/assets/catalog-contract`.

- [ ] **Step 3: Write the contract document**

Create `installer/assets/catalog-contract/1.0.0/contract.md` with exactly this content:

````markdown
# Pencils Down catalog contract 1.0.0

A catalog that meets this contract can be consulted by the Pencils Down feature-architect skill. Pencils Down owns the contract; a provider publishes a snapshot that meets it and runs the check below in its own CI. Nothing here names or assumes any particular provider.

- Schema: [catalog-snapshot.schema.json](catalog-snapshot.schema.json) (JSON Schema draft 2020-12, no `format` keywords, so any draft 2020-12 validator gives the same verdict as the check on everything the schema expresses).
- Example: [example-snapshot.json](example-snapshot.json), which passes the check with no warnings.

## The snapshot

One JSON file holding the whole catalog at one revision, served at an https URL, attached to a GitHub release, or kept at a path in the consulting repo.

| Field | Level | Meaning |
| --- | --- | --- |
| contractVersion | MUST | The contract version the snapshot meets, such as 1.0.0. A reader refuses a major version it does not support. |
| name | MUST | The catalog's name. |
| revision | MUST | The catalog revision this snapshot holds. Every entry link resolves at this revision. |
| contact | MAY | How to reach the catalog's maintainers, for example to report a broken snapshot. |
| vocabulary | MUST | The applicability vocabulary: each dimension with the list of its allowed values. |
| entries | MUST | The catalog entries, at most 1,000. The whole file is at most 5 MB. |

## Strength

Every entry carries one strength, its stance on using it in new work, from strongest to weakest:

| Strength | Meaning for the architect |
| --- | --- |
| required | Must be used where it applies. Outranks the repo's own architecture baseline. |
| preferred | The default choice for its need. The repo's baseline outranks it. |
| permitted | May be chosen without justification. |
| discouraged | Avoid it, and name the alternative. Choosing it needs an ADR. |
| prohibited | Must not be used. Choosing it needs an ADR that suggests the domain authority as a reviewer. |

## Entry fields

| Field | Level | Meaning |
| --- | --- | --- |
| id | MUST | Stable, and never reused. |
| title | MUST | The entry's name. |
| summary | MUST | One line. |
| kind | MUST | An open string, such as pattern, technology, standard or principle. |
| strength | MUST | One of the five strengths above, in lower case. |
| link | MUST | An absolute https URL that resolves to the entry as it was at the snapshot's revision. |
| applicability | MUST | Tags of the form dimension:value, from the vocabulary. An empty list means the entry applies everywhere. |
| concerns | SHOULD | Which of the architect's needs the entry answers: identity, storage, messaging, scheduling, integration, mobile, access, scaling, availability, backup, security, or other. Any other value fails the check. |
| alternatives | SHOULD | Ids of other entries in the snapshot. Expected for discouraged and prohibited entries where one exists. |
| domain | SHOULD | The owning domain: name, authority and contact. |
| agentConsiderations | SHOULD | Items a coding agent should apply when using the entry. |
| status | MAY | proposed, active or retired; active when absent. Only active entries guide the architect; proposed entries are shown as information. |
| sunset | MAY | A date as YYYY-MM-DD. On and after it, the entry counts as retired. |
| sources | MAY | Provenance, in any shape. |

Readers ignore fields they do not know, so a provider may carry its own fields beside these.

## How a repo matches an entry

A repo sets each dimension of its context to one value or a list of values. An entry applies when, for every dimension it is tagged with, at least one of the repo's values is one of the entry's values. A dimension the repo leaves unset does not exclude an entry; the architect is told the fit is unconfirmed.

## Operations

A consult needs three operations, which this version performs over the snapshot: describe (name, contract version, revision, vocabulary and contact), applicable (every entry that applies to a repo's context, as summaries) and get (one full entry).

## Versioning

The contract follows semantic versioning. A reader ignores fields it does not know, and a breaking change raises the major version. A snapshot that passes the check for 1.x still passes for every later 1.y.

## The check

Run it in CI on every snapshot you publish:

```sh
npx --yes --package=github:jamiemitchellconsultants/pencils-down#catalog-contract-v1 pencils-down-catalog-check catalog-snapshot.json
```

- Exit 0: the snapshot passes. Warnings list missing SHOULD fields by entry id and field.
- Exit 2: the snapshot fails. Every error is listed by entry id and field.
- Exit 1: the file could not be read or is not JSON.

The check reads only the file and needs no token. It adds two rules the schema cannot express: entry ids are unique, and every alternative names an entry the snapshot holds. A consult refuses a snapshot that fails the check as a whole, so a broken snapshot leaves every consulting repo with no guidance until it is fixed.

To pin an exact version instead, use the tag catalog-contract-v1.0.0.
````

- [ ] **Step 4: Write the example snapshot**

Create `installer/assets/catalog-contract/1.0.0/example-snapshot.json` with exactly this content (a trailing newline after the closing brace):

```json
{
  "contractVersion": "1.0.0",
  "name": "Example catalog",
  "revision": "rev-2026-12-06",
  "contact": "maintainers@catalog.example.test",
  "vocabulary": {
    "workload-type": [
      "online",
      "batch"
    ],
    "hosting": [
      "cloud",
      "on-premises"
    ]
  },
  "entries": [
    {
      "id": "ID-001",
      "title": "Managed sign-in",
      "summary": "One line about managed sign-in.",
      "kind": "technology",
      "strength": "required",
      "link": "https://catalog.example.test/rev-2026-12-06/entries/ID-001",
      "applicability": [
        "workload-type:online"
      ],
      "concerns": [
        "identity"
      ],
      "domain": {
        "name": "Identity",
        "authority": "Identity design authority",
        "contact": "identity@catalog.example.test"
      },
      "agentConsiderations": [
        "Follow the Managed sign-in guide."
      ]
    },
    {
      "id": "ST-001",
      "title": "Managed object storage",
      "summary": "One line about managed object storage.",
      "kind": "technology",
      "strength": "preferred",
      "link": "https://catalog.example.test/rev-2026-12-06/entries/ST-001",
      "applicability": [],
      "concerns": [
        "storage"
      ],
      "domain": {
        "name": "Data",
        "authority": "Data design authority",
        "contact": "data@catalog.example.test"
      },
      "agentConsiderations": [
        "Follow the Managed object storage guide."
      ],
      "status": "active",
      "sunset": "2030-12-31"
    },
    {
      "id": "ST-002",
      "title": "Self-hosted object storage",
      "summary": "One line about self-hosted object storage.",
      "kind": "technology",
      "strength": "permitted",
      "link": "https://catalog.example.test/rev-2026-12-06/entries/ST-002",
      "applicability": [
        "hosting:on-premises"
      ],
      "concerns": [
        "storage"
      ],
      "domain": {
        "name": "Data",
        "authority": "Data design authority",
        "contact": "data@catalog.example.test"
      },
      "agentConsiderations": [
        "Follow the Self-hosted object storage guide."
      ]
    },
    {
      "id": "ST-003",
      "title": "Network file shares",
      "summary": "One line about network file shares.",
      "kind": "technology",
      "strength": "discouraged",
      "link": "https://catalog.example.test/rev-2026-12-06/entries/ST-003",
      "applicability": [],
      "concerns": [
        "storage"
      ],
      "domain": {
        "name": "Data",
        "authority": "Data design authority",
        "contact": "data@catalog.example.test"
      },
      "agentConsiderations": [
        "Follow the Network file shares guide."
      ],
      "alternatives": [
        "ST-001"
      ]
    },
    {
      "id": "ID-002",
      "title": "Shared service accounts",
      "summary": "One line about shared service accounts.",
      "kind": "technology",
      "strength": "prohibited",
      "link": "https://catalog.example.test/rev-2026-12-06/entries/ID-002",
      "applicability": [],
      "concerns": [
        "identity",
        "security"
      ],
      "domain": {
        "name": "Identity",
        "authority": "Identity design authority",
        "contact": "identity@catalog.example.test"
      },
      "agentConsiderations": [
        "Follow the Shared service accounts guide."
      ],
      "alternatives": [
        "ID-001"
      ]
    },
    {
      "id": "ST-004",
      "title": "Event-sourced storage",
      "summary": "One line about event-sourced storage.",
      "kind": "technology",
      "strength": "permitted",
      "link": "https://catalog.example.test/rev-2026-12-06/entries/ST-004",
      "applicability": [],
      "concerns": [
        "storage"
      ],
      "domain": {
        "name": "Data",
        "authority": "Data design authority",
        "contact": "data@catalog.example.test"
      },
      "agentConsiderations": [
        "Follow the Event-sourced storage guide."
      ],
      "status": "proposed"
    },
    {
      "id": "ID-003",
      "title": "Basic authentication",
      "summary": "One line about basic authentication.",
      "kind": "technology",
      "strength": "prohibited",
      "link": "https://catalog.example.test/rev-2026-12-06/entries/ID-003",
      "applicability": [],
      "concerns": [
        "identity"
      ],
      "domain": {
        "name": "Identity",
        "authority": "Identity design authority",
        "contact": "identity@catalog.example.test"
      },
      "agentConsiderations": [
        "Follow the Basic authentication guide."
      ],
      "status": "retired",
      "alternatives": [
        "ID-001"
      ]
    }
  ]
}
```

- [ ] **Step 5: Generate the schema file**

Run from the repo root:

```sh
node --input-type=module -e '
import { writeFileSync } from "node:fs";
import { SNAPSHOT_SCHEMA } from "./installer/assets/lifecycle/scripts/feature-catalog.mjs";
writeFileSync("installer/assets/catalog-contract/1.0.0/catalog-snapshot.schema.json", JSON.stringify(SNAPSHOT_SCHEMA, null, 2) + "\n");'
```

- [ ] **Step 6: Record the published hashes**

Run from the repo root, after the three files above are final:

```sh
node --input-type=module -e '
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const dir = "installer/assets/catalog-contract/1.0.0";
const files = {};
for (const name of readdirSync(dir).sort()) files[name] = createHash("sha256").update(readFileSync(`${dir}/${name}`)).digest("hex");
writeFileSync("installer/assets/catalog-contract/published.json", JSON.stringify({ "1.0.0": files }, null, 2) + "\n");'
```

If any of the three files changes before this task is committed, run this command again.

- [ ] **Step 7: Add the tagging rule to AGENTS.md**

In `AGENTS.md`, under `## Plugin folder and installer`, add this bullet after the last bullet of that section (before `## Detailed implementation plans`):

```markdown
- The catalog contract lives in `installer/assets/catalog-contract/<version>/`, and a published
  version folder is never edited: `installer/assets/catalog-contract/published.json` records each
  file's hash, and `installer/tests/catalog-contract.test.mjs` fails if one changes. After a pull
  request that adds a contract version merges, tag its commit on `main`
  `catalog-contract-v<major>.<minor>.<patch>`, which never moves, move `catalog-contract-v<major>`
  to the same commit, and push both tags. Providers run `pencils-down-catalog-check` at the major
  tag.
```

- [ ] **Step 8: Check the Markdown terms**

Run: `git add -A && node scripts/check-ontology-terms.mjs`
Expected: `ontology term check: OK`.

- [ ] **Step 9: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 10: Commit and push**

```
git add -A
git commit -m "feat(catalog): publish contract 1.0.0"
git push
```

### Task 9: the consult applies the check

**Files:**
- Modify: `installer/assets/lifecycle/scripts/feature-catalog.mjs` (`consultText`)
- Test: `installer/tests/catalog-cli.test.mjs`

**Interfaces:**

```js
// Consumes: contractMajor, checkSnapshot (Task 6); MAX_ENTRIES, SUPPORTED_MAJOR (Task 1).
// Changes: consultText(text, options) now refuses the snapshot whole, in this order:
//   not JSON -> "the snapshot is not valid JSON"
//   major !== 1 -> "the snapshot uses contract version X, and this consult supports major version 1", { revision }
//   more than 1000 entries -> "the snapshot is too large: N entries, over the limit of 1000", { revision }
//   check errors -> "the snapshot does not meet the contract: N errors", { revision, contact, errors: first five }
// A later minor (1.y) is consulted; unknown fields are ignored.
```

- [ ] **Step 1: Write the failing test**

Append to `installer/tests/catalog-cli.test.mjs`:

```js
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test installer/tests/catalog-cli.test.mjs`
Expected: FAIL on the major, check and 1000-entry tests; the later-minor and timing tests may already pass.

- [ ] **Step 3: Replace consultText**

In `feature-catalog.mjs`, replace the whole `consultText` function and its comment with:

```js
/**
 * Turns the text of a snapshot into the consult result, refusing it whole when it is not JSON,
 * has an unsupported contract major, has too many entries or fails the check (B29, B30, B33).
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
  if (!isObject(snapshot)) return notConsulted("the snapshot is not a JSON object");
  const revision = typeof snapshot.revision === "string" ? snapshot.revision : null;
  const major = contractMajor(snapshot);
  if (major !== SUPPORTED_MAJOR) {
    const version = typeof snapshot.contractVersion === "string" ? snapshot.contractVersion : "(none)";
    return notConsulted(
      `the snapshot uses contract version ${version}, and this consult supports major version ${SUPPORTED_MAJOR}`,
      { revision },
    );
  }
  const count = Array.isArray(snapshot.entries) ? snapshot.entries.length : 0;
  if (count > MAX_ENTRIES) {
    return notConsulted(`the snapshot is too large: ${count} entries, over the limit of ${MAX_ENTRIES}`, { revision });
  }
  const { errors } = checkSnapshot(snapshot);
  if (errors.length > 0) {
    return notConsulted(`the snapshot does not meet the contract: ${errors.length} errors`, {
      revision,
      contact: typeof snapshot.contact === "string" ? snapshot.contact : null,
      errors: errors.slice(0, 5),
    });
  }
  return consultSnapshot({ snapshot, ...options });
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test installer/tests/*.test.mjs`
Expected: PASS, every file, no failures.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "feat(catalog): check a snapshot before consulting it"
git push
```
