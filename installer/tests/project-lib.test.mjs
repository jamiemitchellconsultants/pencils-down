import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseParent,
  projectBranchFor,
  renderParentBody,
  setParentBase,
  setParentMode,
} from "../assets/lifecycle/scripts/feature-lib.mjs";

// Task 2: the parent marker's base

test("a trunk marker reads as it did before", () => {
  const body = renderParentBody({ name: "Demo", slug: "demo", mode: "full" });
  assert.ok(body.startsWith("<!-- feature: slug=demo mode=full -->\n"));
  assert.deepEqual(parseParent(body), { slug: "demo", mode: "full" });
});

test("a project marker carries the base", () => {
  const body = renderParentBody({ name: "Demo", slug: "demo", mode: "full", base: "project/demo" });
  assert.ok(body.startsWith("<!-- feature: slug=demo mode=full base=project/demo -->\n"));
  assert.deepEqual(parseParent(body), { slug: "demo", mode: "full", base: "project/demo" });
});

test("a base outside project/ is not a feature marker", () => {
  assert.equal(parseParent("<!-- feature: slug=demo mode=full base=main -->"), null);
});

test("the project branch is project/<slug>", () => {
  assert.equal(projectBranchFor("booking-reminders"), "project/booking-reminders");
});

test("setParentBase adds the base and keeps the rest of the body", () => {
  const body = renderParentBody({ name: "Demo", slug: "demo", mode: "full", owner: "jamie" });
  const moved = setParentBase(body, "project/demo");
  assert.deepEqual(parseParent(moved), { slug: "demo", mode: "full", base: "project/demo" });
  assert.equal(moved.replace(" base=project/demo", ""), body);
});

test("setParentMode keeps the base", () => {
  const body = renderParentBody({ name: "Demo", slug: "demo", mode: "lite", base: "project/demo" });
  assert.deepEqual(parseParent(setParentMode(body, "full")), { slug: "demo", mode: "full", base: "project/demo" });
});
