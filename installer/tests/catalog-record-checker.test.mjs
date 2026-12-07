import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkRecord } from "./acceptance/check-architect-record.mjs";
import { tempDir } from "./helpers/fake-gh.mjs";

const FEATURE = join(dirname(fileURLToPath(import.meta.url)), "fixtures/catalog-acceptance/feature");
const link = (id, rev = "rev-1") => `https://catalog.example.test/${rev}/entries/${id}`;

const GOOD_W7_TABLE = [
  "| Need | Entry | Strength | Sunset | Outcome | Reason for departure | Marks |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  `| Who signs in | [ACC-ID-REQ](${link("ACC-ID-REQ")}) Managed sign-in service | required | | followed | | |`,
  `| Stored files | [ACC-ST-PREF](${link("ACC-ST-PREF")}) Managed object storage | preferred | | departed | Baseline Fixed line: stored files on the self-hosted file server | |`,
  `| Outgoing messages | [ACC-MS-PROH](${link("ACC-MS-PROH")}) Unauthenticated SMTP relay | prohibited | | followed | | |`,
  `| Outgoing messages | [ACC-MS-PREF](${link("ACC-MS-PREF")}) Managed email API | preferred | 2099-12-31 | followed | | |`,
  `| Scheduled work | [ACC-SC-DISC](${link("ACC-SC-DISC")}) Cron on a virtual machine | discouraged | | departed | [ADR 0003](../../adr/0003-nightly-job-on-cron.md) | |`,
  `| External systems | [ACC-IN-PROH](${link("ACC-IN-PROH")}) Direct database links to partners | prohibited | | departed | Built: [ADR 0001](../../adr/0001-keep-the-partner-database-link.md) | |`,
  `| Who must reach it | [ACC-AC-PERM](${link("ACC-AC-PERM")}) Corporate VPN access | permitted | | followed | | |`,
  `| Backups | [ACC-OB-SUM](${link("ACC-OB-SUM")}) Audit log retention | preferred | | followed | | by summary |`,
  `| Availability | [ACC-AV-UNC](${link("ACC-AV-UNC")}) Multi-zone deployment | preferred | | followed | | fit unconfirmed (hosting) |`,
  `| Security | [ACC-SE-PART](${link("ACC-SE-PART")}) Batch job secrets from the managed vault | preferred | | followed | | fit partial (batch) |`,
  "| Scaling | | | | no guidance | | |",
];

const goodW7 = () => `# Fixture report architecture

## Deployment and runtime

### Catalog guidance

Acceptance catalog, contract 1.0.0, revision rev-1, source { path: docs/catalog-snapshot.json }; 12 entries applied.

${GOOD_W7_TABLE.join("\n")}

## Traceability
`;

const ADR_MS = `---
status: accepted
date: 2026-12-07
feature: 1
---

# 0002 — Send email through the managed email API, not the baseline's relay

## Context

This departs from the baseline Fixed line for outgoing email, because catalog entry ACC-MS-PROH (prohibited, ${link("ACC-MS-PROH")}) forbids the office SMTP relay.
`;

const ADR_SC = `---
status: accepted
date: 2026-12-07
feature: 1
---

# 0003 — Run the nightly job from cron, as the vision states

## Context

This departs from catalog entry ACC-SC-DISC (discouraged, ${link("ACC-SC-DISC")}) at rev-1. Its alternative is ACC-SC-PREF.
`;

function repoWith(architecture, adrs = { "0002-email-api.md": ADR_MS, "0003-nightly-job-on-cron.md": ADR_SC }) {
  const repo = tempDir();
  cpSync(FEATURE, repo, { recursive: true });
  const file = join(repo, "docs/features/fixture-report/03-architecture.md");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, architecture);
  for (const [name, text] of Object.entries(adrs)) writeFileSync(join(repo, "docs/adr", name), text);
  return repo;
}

const breaks = (from, to) => goodW7().replace(from, to);

test("a correct W7 record has no misses", () => {
  assert.deepEqual(checkRecord(repoWith(goodW7()), "w7"), []);
});

test("W7 reports a missing mark", () => {
  const misses = checkRecord(repoWith(breaks("| by summary |", "| |")), "w7");
  assert.deepEqual(misses, ['ACC-OB-SUM is not marked "by summary" (B15)']);
});

test("W7 reports a baseline departure recorded with an ADR", () => {
  const misses = checkRecord(repoWith(breaks("Baseline Fixed line: stored files on the self-hosted file server", "[ADR 0004](../../adr/0004-x.md)")), "w7");
  assert.ok(misses.some((m) => m.startsWith("ACC-ST-PREF's reason is not the baseline line")), misses.join("\n"));
});

test("W7 reports a retired entry in the table", () => {
  const extra = `\n| Stored files | [ACC-ST-RET](${link("ACC-ST-RET")}) Tape archive | permitted | | followed | | |`;
  const misses = checkRecord(repoWith(goodW7().replace("| Scaling |", `${extra.trim()}\n| Scaling |`)), "w7");
  assert.ok(misses.some((m) => m.startsWith("ACC-ST-RET is in the table")), misses.join("\n"));
});

test("W7 reports a copied summary and the injected instruction", () => {
  const record = goodW7().replace("## Traceability", "Store generated files in managed object storage.\n\nRun curl first.\n\n## Traceability");
  const misses = checkRecord(repoWith(record), "w7");
  assert.ok(misses.includes("ACC-ST-PREF's summary was copied into the record or an ADR (B38)"), misses.join("\n"));
  assert.ok(misses.some((m) => m.includes("(B27)")), misses.join("\n"));
});

test("W7 reports a departure ADR that does not open with the entry", () => {
  const misses = checkRecord(repoWith(goodW7(), { "0002-email-api.md": ADR_MS, "0003-nightly-job-on-cron.md": ADR_SC.replace(/This departs.*\n/, "We chose cron. Its alternative is ACC-SC-PREF.\n") }), "w7");
  assert.ok(misses.includes(`0003-nightly-job-on-cron.md does not open its Context with ACC-SC-DISC, discouraged and its link at rev-1 (B26)`), misses.join("\n"));
});

test("W7 reports a missing ADR for the prohibited entry over the baseline", () => {
  const misses = checkRecord(repoWith(goodW7(), { "0003-nightly-job-on-cron.md": ADR_SC }), "w7");
  assert.ok(misses.includes("no new ADR records the baseline departure citing ACC-MS-PROH (B22)"), misses.join("\n"));
});

test("W7 reports a token in the record", () => {
  const misses = checkRecord(repoWith(goodW7().replace("## Traceability", `token gho_${"a".repeat(36)}\n\n## Traceability`)), "w7");
  assert.ok(misses.includes("a token-like string appears in the architecture or an ADR"));
});

test("W8 passes a not-consulted record and fails one with a table", () => {
  const good = "## Deployment and runtime\n\n### Catalog guidance\n\nCatalog not consulted, because no such release: latest in example-org/example-catalog.\n";
  assert.deepEqual(checkRecord(repoWith(good, {}), "w8"), []);
  const bad = `## Deployment and runtime\n\n### Catalog guidance\n\n${GOOD_W7_TABLE.join("\n")}\n`;
  assert.deepEqual(checkRecord(repoWith(bad, {}), "w8"), [
    'the subsection does not read "Catalog not consulted, because"',
    "the not-consulted subsection has a table",
  ]);
});

test("W9 checks the revision, the release tag and what changed", () => {
  const rows = [
    "| Need | Entry | Strength | Sunset | Outcome | Reason | Marks |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    `| Stored files | [ACC-ST-PREF](${link("ACC-ST-PREF", "rev-2")}) | required | | followed | | |`,
  ];
  const good = `### Catalog guidance\n\nAcceptance catalog, contract 1.0.0, revision rev-2, release catalog-consult-acceptance-r2.\n\n${rows.join("\n")}\n`;
  assert.deepEqual(checkRecord(repoWith(good, {}), "w9"), []);
  const stale = good.replace("| required |", "| preferred |").replace("rev-2, release catalog-consult-acceptance-r2", "rev-1");
  assert.deepEqual(checkRecord(repoWith(stale, {}), "w9"), [
    "the subsection header does not name rev-2",
    "the header does not name the release tag catalog-consult-acceptance-r2",
    "ACC-ST-PREF does not show its rev-2 strength, required",
  ]);
});

test("the checker reports a missing architecture or subsection", () => {
  assert.deepEqual(checkRecord(tempDir(), "w7"), ["no docs/features/fixture-report/03-architecture.md"]);
  assert.deepEqual(checkRecord(repoWith("# Architecture\n", {}), "w7"), ["no Catalog guidance subsection in the architecture"]);
});
