import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PHASES,
  acceptanceTime,
  adrCollisions,
  isExemptHead,
  landingReasons,
  parseParent,
  projectBranchFor,
  renderParentBody,
  setParentBase,
  setParentMode,
} from "../assets/lifecycle/scripts/feature-lib.mjs";
import { fullState } from "./helpers/fixtures.mjs";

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

// Task 10: the landing rules

const ALL = PHASES.map((p) => p.id);
const landing = (closed = ALL, overrides) => ({ ...fullState(closed, overrides), base: "project/demo" });
const pr = (number, head, mergedAt, body = "") => ({ number, head, body, mergedAt });
const accepted = pr(30, "feature/demo/user", "2026-12-01T10:00:00Z", "Closes #15");
const reasonsFor = (merged, extra = {}) => landingReasons({ state: landing(), merged, defaultBranch: "main", ...extra });

test("sync and narrative heads are exempt", () => {
  assert.equal(isExemptHead("feature/demo/sync-20261201", "demo"), true);
  assert.equal(isExemptHead("automation/narrative-pr-30", "demo"), true);
  assert.equal(isExemptHead("feature/other/sync-20261201", "demo"), false);
  assert.equal(isExemptHead("fix/typo", "demo"), false);
});

test("acceptance is the latest merge that closes the user sub-issue", () => {
  const amendment = pr(34, "feature/demo/user-amend", "2026-12-03T09:00:00Z", "Closes #15");
  assert.equal(acceptanceTime(landing(), [accepted, pr(31, "fix/a", "2026-12-02T00:00:00Z"), amendment]), "2026-12-03T09:00:00Z");
  assert.equal(acceptanceTime(landing(), [pr(31, "fix/a", "2026-12-02T00:00:00Z")]), null);
});

test("landing passes when every phase is done and nothing merged after acceptance", () => {
  assert.deepEqual(reasonsFor([pr(29, "feature/demo/dev-build", "2026-11-30T00:00:00Z", "Closes #14"), accepted]), []);
});

test("landing names each phase that is not done or in pushback", () => {
  const state = landing(["po", "analyst", "architect", "dev-plan"], { architect: { labels: ["phase:architect", "pushback"] } });
  const reasons = landingReasons({ state, merged: [], defaultBranch: "main" });
  assert.deepEqual(reasons, [
    "[Architect] Structure (#12) has pushback.",
    "[Dev] Build (#14) is not done.",
    "[User] Docs & acceptance (#15) is not done.",
  ]);
});

test("a merge after acceptance blocks landing", () => {
  const reasons = reasonsFor([accepted, pr(31, "fix/typo", "2026-12-01T10:00:01Z")]);
  assert.equal(reasons.length, 1);
  assert.match(reasons[0], /^#31 \(fix\/typo\) merged into project\/demo after acceptance, so it was not accepted\./);
  assert.match(reasons[0], /pushback --feature 1 --from user --to user --body-file <file>/);
});

test("a fix merged between the user merge and the sub-issue's close counts", () => {
  assert.equal(reasonsFor([accepted, pr(31, "fix/late", "2026-12-01T10:01:00Z")]).length, 1);
});

test("a user-phase amendment after the merge clears it", () => {
  const amendment = pr(34, "feature/demo/user-amend", "2026-12-03T09:00:00Z", "Closes #15");
  assert.deepEqual(reasonsFor([accepted, pr(31, "fix/typo", "2026-12-02T00:00:00Z"), amendment]), []);
});

test("syncs and narrative proposals after acceptance do not block landing", () => {
  assert.deepEqual(reasonsFor([accepted, pr(32, "feature/demo/sync-20261202", "2026-12-02T00:00:00Z"), pr(33, "automation/narrative-pr-30", "2026-12-02T01:00:00Z")]), []);
});

test("acceptance with no merged user pull request is not known", () => {
  const [reason] = reasonsFor([pr(31, "fix/typo", "2026-12-02T00:00:00Z")]);
  assert.match(reason, /no pull request merged into project\/demo closes \[User\] Docs & acceptance \(#15\)/);
});

test("an added ADR that reuses a number on the default branch is a collision", () => {
  assert.deepEqual(adrCollisions(["docs/adr/0011-ours.md", "docs/adr/0012-new.md", "docs/features/demo/03-architecture.md"], ["0011-theirs.md", "0010-old.md"]), [
    { path: "docs/adr/0011-ours.md", number: "0011", other: "docs/adr/0011-theirs.md" },
  ]);
  assert.deepEqual(adrCollisions(["docs/adr/0011-same.md"], ["0011-same.md"]), []);
});

test("landing reports ADR collisions", () => {
  const reasons = reasonsFor([accepted], { addedAdrs: ["docs/adr/0011-ours.md"], defaultAdrNames: ["0011-theirs.md"] });
  assert.deepEqual(reasons, ["docs/adr/0011-ours.md reuses ADR number 0011, which docs/adr/0011-theirs.md already has on main. Renumber it on project/demo."]);
});
