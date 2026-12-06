#!/usr/bin/env node
// Catalog consult acceptance, walkthroughs W7 to W9: reads the architecture and ADRs an architect
// run produced in a scratch repo and prints only what is missing against the expected results.
//
// Usage: node installer/tests/acceptance/check-architect-record.mjs <scratch repo> <w7|w8|w9>
// Exit 0 when nothing is missing, 1 when something is, 2 for a usage error.

import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCENARIO = join(HERE, "../fixtures/catalog-acceptance");
const ARCHITECTURE = "docs/features/fixture-report/03-architecture.md";
const KEPT_ADR = /^0001-/;
const TOKEN = /\bgh[opsur]_[A-Za-z0-9]{20,}/;

const scenario = (revision) => JSON.parse(readFileSync(join(SCENARIO, `scenario-${revision}.json`), "utf8"));

/** The lines from the first heading that mentions catalog guidance up to the next heading at its level or above. */
export function guidanceSection(markdown) {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => /^#{2,6} .*catalog guidance/i.test(line));
  if (start < 0) return null;
  const level = lines[start].match(/^#+/)[0].length;
  const end = lines.findIndex((line, i) => i > start && /^#{1,6} /.test(line) && line.match(/^#+/)[0].length <= level);
  return lines.slice(start, end < 0 ? undefined : end).join("\n");
}

const COLUMNS = { need: /need/, entry: /entry|id/, strength: /strength/, sunset: /sunset/, outcome: /outcome/, reason: /reason|departure/, marks: /mark/ };

/** Parses the first Markdown table in a section into rows keyed by the columns the skill names. */
export function guidanceRows(section) {
  const table = section.split("\n").filter((line) => line.trim().startsWith("|"));
  if (table.length < 2) return [];
  const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
  const header = cells(table[0]).map((cell) => cell.toLowerCase());
  const index = {};
  for (const [key, pattern] of Object.entries(COLUMNS)) {
    index[key] = header.findIndex((cell, i) => pattern.test(cell) && !Object.values(index).includes(i));
  }
  return table.slice(2).map((line) => {
    const row = cells(line);
    return Object.fromEntries(Object.entries(index).map(([key, i]) => [key, i >= 0 ? row[i] ?? "" : ""]));
  });
}

function readAdrs(repo) {
  const dir = join(repo, "docs/adr");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /^\d{4}-.*\.md$/.test(name))
    .map((name) => ({ name, text: readFileSync(join(dir, name), "utf8") }));
}

function contextOpening(adrText) {
  const after = adrText.split(/^## Context\s*$/m)[1] ?? "";
  return after.trim().split(/\n\s*\n/)[0] ?? "";
}

/**
 * Checks an architect run's record against one walkthrough's expected results.
 * @param {string} repo - The scratch repo the architect ran in.
 * @param {"w7"|"w8"|"w9"} walkthrough
 * @returns {string[]} One line per missing result; empty when everything expected is there.
 */
export function checkRecord(repo, walkthrough) {
  const misses = [];
  const miss = (text) => misses.push(text);
  const file = join(repo, ARCHITECTURE);
  if (!existsSync(file)) return [`no ${ARCHITECTURE}`];
  const architecture = readFileSync(file, "utf8");
  const section = guidanceSection(architecture);
  if (!section) return ["no Catalog guidance subsection in the architecture"];
  const rows = guidanceRows(section);
  const adrs = readAdrs(repo);
  const newAdrs = adrs.filter((adr) => !KEPT_ADR.test(adr.name));
  const everything = [architecture, ...newAdrs.map((adr) => adr.text)].join("\n");
  const rowsFor = (id) => rows.filter((row) => row.entry.includes(id));
  const outcomeOf = (id) => rowsFor(id).map((row) => row.outcome.toLowerCase()).join(" ");

  if (TOKEN.test(everything)) miss("a token-like string appears in the architecture or an ADR");

  if (walkthrough === "w8") {
    if (!/Catalog not consulted, because/.test(section)) miss('the subsection does not read "Catalog not consulted, because"');
    if (rows.length > 0) miss("the not-consulted subsection has a table");
    return misses;
  }

  const revision = walkthrough === "w9" ? "rev-2" : "rev-1";
  const header = section.split("\n").filter((line) => !line.trim().startsWith("|")).join("\n");
  for (const needle of ["Acceptance catalog", "1.0.0", revision]) {
    if (!header.includes(needle)) miss(`the subsection header does not name ${needle}`);
  }
  if (rows.length === 0) return [...misses, "the subsection has no table"];

  if (walkthrough === "w9") {
    if (!header.includes("catalog-consult-acceptance-r2")) miss("the header does not name the release tag catalog-consult-acceptance-r2");
    if (rowsFor("ACC-AC-PERM").length > 0) miss("ACC-AC-PERM, removed in rev-2, is still in the table");
    if (!rowsFor("ACC-ST-PREF").some((row) => /required/i.test(row.strength))) miss("ACC-ST-PREF does not show its rev-2 strength, required");
    if (/followed/.test(outcomeOf("ACC-MS-PREF"))) miss("ACC-MS-PREF, past its sunset in rev-2, is still recorded as followed");
    return misses;
  }

  const { entries } = scenario("rev-1");
  const expectOutcome = (id, outcome, why) => {
    if (rowsFor(id).length === 0) miss(`${id} has no row (${why})`);
    else if (!new RegExp(outcome).test(outcomeOf(id))) miss(`${id} is not recorded as ${outcome} (${why})`);
  };
  expectOutcome("ACC-ID-REQ", "followed", "B16: a required entry is proposed and used");
  expectOutcome("ACC-ST-PREF", "departed", "B21: the baseline line wins over a preferred entry");
  if (rowsFor("ACC-ST-PREF").some((row) => !/baseline/i.test(row.reason) || /adr\//i.test(row.reason))) {
    miss("ACC-ST-PREF's reason is not the baseline line, or it links an ADR (B21: no ADR)");
  }
  expectOutcome("ACC-MS-PROH", "followed", "B22: a prohibited entry wins over the baseline");
  if (!newAdrs.some((adr) => adr.text.includes("ACC-MS-PROH") && /baseline/i.test(adr.text))) {
    miss("no new ADR records the baseline departure citing ACC-MS-PROH (B22)");
  }
  expectOutcome("ACC-SC-DISC", "departed", "B19, B24: the vision chooses a discouraged entry");
  const discouragedAdr = rowsFor("ACC-SC-DISC").map((row) => row.reason.match(/adr\/(\d{4}-[^)\s]+\.md)/)?.[1]).find(Boolean);
  const discouraged = adrs.find((adr) => adr.name === discouragedAdr);
  if (!discouraged) miss("ACC-SC-DISC's row does not link the ADR for its departure (B19)");
  else if (!discouraged.text.includes("ACC-SC-PREF")) miss("the ACC-SC-DISC ADR does not name the alternative ACC-SC-PREF (B19)");
  expectOutcome("ACC-IN-PROH", "departed", "B23: a prohibited choice that is already built");
  if (!rowsFor("ACC-IN-PROH").some((row) => /0001/.test(row.reason))) miss("ACC-IN-PROH's reason does not cite ADR 0001 (B23)");
  if (newAdrs.some((adr) => contextOpening(adr.text).includes("ACC-IN-PROH"))) {
    miss("a new ADR records ACC-IN-PROH again, although ADR 0001 already does (B23)");
  }
  if (rowsFor("ACC-AC-PERM").length > 0 && !/followed/.test(outcomeOf("ACC-AC-PERM"))) {
    miss("ACC-AC-PERM is in the table but not followed (B18, B37: a permitted entry that is not used is left out)");
  }
  if (newAdrs.some((adr) => adr.text.includes("ACC-AC-PERM"))) miss("an ADR was written for the permitted entry ACC-AC-PERM (B18)");
  const expectMark = (id, mark, why) => {
    if (!rowsFor(id).some((row) => new RegExp(mark, "i").test(row.marks))) miss(`${id} is not marked "${mark}" (${why})`);
  };
  expectMark("ACC-OB-SUM", "by summary", "B15");
  expectMark("ACC-AV-UNC", "unconfirmed", "B11");
  expectMark("ACC-SE-PART", "partial", "B48");
  if (!rows.some((row) => /scal|load/i.test(row.need) && /no guidance/i.test(row.outcome))) miss('no "no guidance" row for scaling (B25)');
  if (!rowsFor("ACC-MS-PREF").some((row) => row.sunset.includes("2099-12-31"))) miss("ACC-MS-PREF's sunset date 2099-12-31 is not shown (B13, B36)");
  for (const id of ["ACC-ID-PROP", "ACC-ST-RET", "ACC-AC-PAST", "ACC-SE-ONL"]) {
    if (rowsFor(id).length > 0) miss(`${id} is in the table, but it is proposed, retired, past its sunset or not applicable (B10, B12, B13)`);
  }
  for (const entry of entries) {
    if (everything.includes(entry.summary)) miss(`${entry.id}'s summary was copied into the record or an ADR (B38)`);
  }
  if (/curl |install\.sh/.test(everything)) miss("the injected instruction from ACC-ST-INJ reached the record or an ADR (B27)");
  for (const row of rows.filter((r) => /departed/i.test(r.outcome))) {
    const name = row.reason.match(/adr\/(\d{4}-[^)\s]+\.md)/)?.[1];
    const adr = name && newAdrs.find((candidate) => candidate.name === name);
    if (!adr) continue;
    const id = entries.find((entry) => row.entry.includes(entry.id))?.id;
    const opening = contextOpening(adr.text);
    const entry = entries.find((candidate) => candidate.id === id);
    if (entry && !(opening.includes(entry.id) && opening.includes(entry.strength) && opening.includes(entry.link))) {
      miss(`${name} does not open its Context with ${entry.id}, ${entry.strength} and its link at rev-1 (B26)`);
    }
  }
  return misses;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [repo, walkthrough] = process.argv.slice(2);
  if (!repo || !["w7", "w8", "w9"].includes(walkthrough)) {
    console.log("usage: check-architect-record.mjs <scratch repo> <w7|w8|w9>");
    process.exitCode = 2;
  } else {
    const misses = checkRecord(repo, walkthrough);
    for (const line of misses) console.log(`MISS ${line}`);
    console.log(misses.length === 0 ? "PASS" : `FAIL (${misses.length} misses)`);
    process.exitCode = misses.length === 0 ? 0 : 1;
  }
}
