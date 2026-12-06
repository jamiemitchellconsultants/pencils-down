import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SCHEMA_KEYWORDS,
  SNAPSHOT_SCHEMA,
  checkSnapshot,
  contractMajor,
  formatCheck,
  validateSchema,
} from "../assets/lifecycle/scripts/feature-catalog.mjs";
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
