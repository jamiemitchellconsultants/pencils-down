import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseParent, renderParentBody, renderSubIssueBody } from "../assets/lifecycle/scripts/feature-lib.mjs";
import { fullState } from "./helpers/fixtures.mjs";
import { fakeGh, run, tempDir } from "./helpers/fake-gh.mjs";

const projectState = (closed, overrides) => ({ ...fullState(closed, overrides), base: "project/demo" });

function repoWithDefault(strategy) {
  const cwd = tempDir();
  mkdirSync(join(cwd, ".pencils-down"));
  writeFileSync(join(cwd, ".pencils-down/lifecycle.json"), JSON.stringify({ branchStrategy: strategy }));
  return cwd;
}

const creates = (gh) => gh.calls.filter((c) => c[0] === "createIssue").map((c) => c[1]);

// Task 4: starting on a project branch

test("start --project creates the branch before any issue and records the base", () => {
  const gh = fakeGh();
  const { code, output } = run(["start", "--name", "Demo", "--project"], gh);
  assert.equal(code, 0, output);
  assert.deepEqual(gh.calls[0], ["createBranch", "project/demo", "main"]);
  assert.deepEqual(parseParent(creates(gh)[0].body), { slug: "demo", mode: "full", base: "project/demo" });
  assert.equal(creates(gh).length, 7);
  assert.match(output, /created branch project\/demo from main/);
  assert.match(output, /every phase pull request targets project\/demo/);
});

test("start --project branches from the repository's default branch", () => {
  const gh = fakeGh({ defaultBranch: "trunk" });
  run(["start", "--name", "Demo", "--project"], gh);
  assert.deepEqual(gh.calls[0], ["createBranch", "project/demo", "trunk"]);
});

test("start uses the repository default when no option is given", () => {
  const gh = fakeGh();
  const { code } = run(["start", "--name", "Demo"], gh, repoWithDefault("project"));
  assert.equal(code, 0);
  assert.equal(parseParent(creates(gh)[0].body).base, "project/demo");
});

test("start --trunk overrides a project default", () => {
  const gh = fakeGh();
  run(["start", "--name", "Demo", "--trunk"], gh, repoWithDefault("project"));
  assert.equal(parseParent(creates(gh)[0].body).base, undefined);
  assert.equal(gh.calls.some((c) => c[0] === "createBranch"), false);
});

test("start with no option and no default runs on trunk", () => {
  const gh = fakeGh();
  run(["start", "--name", "Demo"], gh);
  assert.equal(parseParent(creates(gh)[0].body).base, undefined);
});

test("start refuses --project with --trunk", () => {
  const gh = fakeGh();
  const { code, output } = run(["start", "--name", "Demo", "--project", "--trunk"], gh);
  assert.equal(code, 1);
  assert.match(output, /not both/);
  assert.deepEqual(gh.calls, []);
});

test("start refuses an unreadable default", () => {
  const cwd = tempDir();
  mkdirSync(join(cwd, ".pencils-down"));
  writeFileSync(join(cwd, ".pencils-down/lifecycle.json"), "{");
  const { code, output } = run(["start", "--name", "Demo"], fakeGh(), cwd);
  assert.equal(code, 1);
  assert.match(output, /lifecycle.json is not valid JSON/);
});

test("start refuses an unknown default", () => {
  const { code, output } = run(["start", "--name", "Demo"], fakeGh(), repoWithDefault("release"));
  assert.equal(code, 1);
  assert.match(output, /expected trunk or project/);
});

test("start refuses a branch that already exists", () => {
  const gh = fakeGh({ branches: ["main", "project/demo"] });
  const { code, output, cwd } = run(["start", "--name", "Demo", "--project"], gh);
  assert.equal(code, 1);
  assert.match(output, /branch project\/demo already exists; nothing created/);
  assert.deepEqual(gh.calls, []);
  assert.equal(existsSync(join(cwd, "docs")), false);
});

test("start refuses a lite project feature", () => {
  const gh = fakeGh();
  const { code, output } = run(["start", "--name", "Demo", "--lite", "--project"], gh);
  assert.equal(code, 1);
  assert.match(output, /lite features run on trunk/);
  assert.match(output, /promoted to full mode it can be moved/);
  assert.deepEqual(gh.calls, []);
});

test("a lite start runs on trunk even when the default is project", () => {
  const gh = fakeGh();
  const { code } = run(["start", "--name", "Demo", "--lite"], gh, repoWithDefault("project"));
  assert.equal(code, 0);
  assert.equal(parseParent(creates(gh)[0].body).base, undefined);
});

test("start refuses a project feature where branches cannot be protected", () => {
  const gh = fakeGh({ ruleset: { protected: false, reason: "GitHub refused to list rulesets: HTTP 403" } });
  const { code, output } = run(["start", "--name", "Demo", "--project"], gh);
  assert.equal(code, 1);
  assert.match(output, /project branches cannot be protected here: GitHub refused to list rulesets: HTTP 403/);
  assert.match(output, /run on trunk instead: run start again with --trunk/);
  assert.deepEqual(gh.calls, []);
});

test("status shows a project feature's branch", () => {
  const { output } = run(["status", "--feature", "1"], fakeGh({ states: { 1: projectState(["po"]) } }));
  assert.match(output, /^feature #1 demo \(full mode\)\nbranch strategy: project, on project\/demo$/m);
});

test("status lists a project feature with its branch", () => {
  const features = [{ number: 1, title: "Feature: Demo", body: renderParentBody({ name: "Demo", slug: "demo", mode: "full", base: "project/demo" }) }];
  const { output } = run(["status"], fakeGh({ features }));
  assert.equal(output, "#1 Feature: Demo (full mode, project/demo)");
});

// Task 6: recording a phase merge into a project branch

const projectParent = (number, slug) => ({
  number,
  title: `Feature: ${slug}`,
  body: renderParentBody({ name: slug, slug, mode: "full", base: `project/${slug}` }),
});
const trunkParent = { number: 2, title: "Feature: other", body: renderParentBody({ name: "other", slug: "other", mode: "full" }) };
const subOf = (parentNumber, phaseId, state = "open") => ({ body: renderSubIssueBody({ phaseId, parentNumber }), state, labels: [] });
const mergedPr = (body, base = "project/demo") => ({ body, files: [], labels: [], head: "feature/demo/analyst", base, merged: true, mergedAt: "2026-12-01T10:00:00Z" });

test("record-merge closes the feature's sub-issue a merged pull request names", () => {
  const gh = fakeGh({ pr: mergedPr("Closes #11"), features: [projectParent(1, "demo")], issues: { 11: subOf(1, "analyst") } });
  const { code, output } = run(["record-merge", "--pr", "9"], gh);
  assert.equal(code, 0, output);
  assert.deepEqual(gh.calls, [["close", 11], ["comment", 11, "Closed by #9, merged into project/demo."]]);
  assert.match(output, /closed #11 \(\[Analyst\] Behaviours\): #9 merged into project\/demo/);
});

test("record-merge twice changes nothing", () => {
  const gh = fakeGh({ pr: mergedPr("Closes #11"), features: [projectParent(1, "demo")], issues: { 11: subOf(1, "analyst", "closed") } });
  const { code, output } = run(["record-merge", "--pr", "9"], gh);
  assert.equal(code, 0);
  assert.deepEqual(gh.calls, []);
  assert.match(output, /#11 \(\[Analyst\] Behaviours\) is already closed/);
});

test("record-merge does nothing for a pull request closed without merging", () => {
  const gh = fakeGh({ pr: { ...mergedPr("Closes #11"), merged: false, mergedAt: null }, features: [projectParent(1, "demo")], issues: { 11: subOf(1, "analyst") } });
  const { code, output } = run(["record-merge", "--pr", "9"], gh);
  assert.equal(code, 0);
  assert.deepEqual(gh.calls, []);
  assert.match(output, /closed without merging; nothing recorded/);
});

test("record-merge leaves merges into the default branch to GitHub", () => {
  const gh = fakeGh({ pr: mergedPr("Closes #11", "main"), features: [projectParent(1, "demo")], issues: { 11: subOf(1, "analyst") } });
  const { output } = run(["record-merge", "--pr", "9"], gh);
  assert.deepEqual(gh.calls, []);
  assert.match(output, /not a project branch; GitHub closes its issues itself/);
});

test("record-merge ignores another feature's issue and says so on the pull request", () => {
  const gh = fakeGh({
    pr: mergedPr("Closes #11, closes #21 and fixes #30"),
    features: [projectParent(1, "demo"), trunkParent],
    issues: { 11: subOf(1, "analyst"), 21: subOf(2, "po"), 30: { body: "a bug", state: "open", labels: [] } },
  });
  const { code, output } = run(["record-merge", "--pr", "9"], gh);
  assert.equal(code, 0);
  assert.deepEqual(gh.calls.filter((c) => c[0] === "close"), [["close", 11]]);
  const note = gh.calls.find((c) => c[0] === "comment" && c[1] === 9);
  assert.match(note[2], /did not close #21, #30: only sub-issues of feature #1, which runs on project\/demo/);
  assert.match(output, /ignored #21, #30: not a sub-issue of feature #1/);
});

test("record-merge comments about ignored references only once", () => {
  const gh = fakeGh({
    pr: mergedPr("Closes #21"),
    features: [projectParent(1, "demo")],
    issues: { 21: subOf(2, "po") },
    prComments: ["<!-- feature-record-merge -->\nThe merge into project/demo did not close #21"],
  });
  run(["record-merge", "--pr", "9"], gh);
  assert.deepEqual(gh.calls, []);
});

test("record-merge only closes issues of the feature on that branch", () => {
  const gh = fakeGh({
    pr: mergedPr("Closes #41", "project/beta"),
    features: [projectParent(1, "demo"), projectParent(4, "beta")],
    issues: { 41: subOf(4, "po") },
  });
  run(["record-merge", "--pr", "9"], gh);
  assert.deepEqual(gh.calls.filter((c) => c[0] === "close"), [["close", 41]]);
});

test("record-merge says when no open feature runs on the branch", () => {
  const gh = fakeGh({ pr: mergedPr("Closes #11"), features: [trunkParent], issues: { 11: subOf(1, "analyst") } });
  const { code, output } = run(["record-merge", "--pr", "9"], gh);
  assert.equal(code, 0);
  assert.deepEqual(gh.calls, []);
  assert.match(output, /no open feature runs on project\/demo; nothing recorded/);
});

test("record-merge closes a reopened sub-issue when its amendment merges", () => {
  const gh = fakeGh({ pr: { ...mergedPr("Closes #12"), head: "feature/demo/architect-amend" }, features: [projectParent(1, "demo")], issues: { 12: { ...subOf(1, "architect"), labels: ["pushback"] } } });
  run(["record-merge", "--pr", "9"], gh);
  assert.deepEqual(gh.calls[0], ["close", 12]);
});

// Task 8: the base rule in gate-pr

const architecture = "---\nfeature: 1\nslug: demo\nphase: architect\nsources: [02-behaviours.md]\n---\n";
const phasePr = (base) => ({
  body: "Closes #12",
  files: ["docs/features/demo/03-architecture.md"],
  labels: [],
  head: "feature/demo/architect",
  base,
  defaultBranch: "main",
});
const gateGh = (base, state) => fakeGh({
  pr: phasePr(base),
  issues: { 12: subOf(1, "architect") },
  features: [projectParent(1, "demo")],
  states: { 1: state },
  prFiles: { "docs/features/demo/03-architecture.md": architecture },
});

test("gate-pr passes a phase pull request into its project branch", () => {
  const { code, output } = run(["gate-pr", "--pr", "9"], gateGh("project/demo", projectState(["po", "analyst"])));
  assert.equal(code, 0, output);
  assert.match(output, /gate open for \[Architect\] Structure/);
});

test("gate-pr fails a project feature's phase pull request into the default branch", () => {
  const { code, output } = run(["gate-pr", "--pr", "9"], gateGh("main", projectState(["po", "analyst"])));
  assert.equal(code, 2);
  assert.match(output, /feature #1: this pull request targets main, but the feature runs on project\/demo\. Change its base to project\/demo\./);
});

test("gate-pr fails a trunk feature's phase pull request into a project branch", () => {
  const { code, output } = run(["gate-pr", "--pr", "9"], gateGh("project/demo", fullState(["po", "analyst"])));
  assert.equal(code, 2);
  assert.match(output, /targets project\/demo, but the feature runs on main/);
});

test("gate-pr passes a teammate's fix into a project branch as it does on trunk", () => {
  const gh = fakeGh({
    pr: { body: "Fix the typo in the README", files: ["README.md"], labels: [], head: "fix/typo", base: "project/demo", defaultBranch: "main" },
    features: [projectParent(1, "demo")],
  });
  const { code, output } = run(["gate-pr", "--pr", "9"], gh);
  assert.equal(code, 0);
  assert.match(output, /not a phase PR/);
});

// Task 12: the landing check

const ALL_PHASES = ["po", "analyst", "architect", "dev-plan", "dev-build", "user"];
const acceptedPr = { number: 30, head: "feature/demo/user", body: "Closes #15", mergedAt: "2026-12-01T10:00:00Z" };
const landingPr = (extra = {}) => ({
  body: "Closes #1",
  files: ["docs/features/demo/05-acceptance.md", "src/a.js"],
  added: [],
  labels: [],
  head: "project/demo",
  base: "main",
  defaultBranch: "main",
  ...extra,
});
const landingGh = ({ state = projectState(ALL_PHASES), merged = [acceptedPr], ...rest } = {}) => fakeGh({
  pr: landingPr(rest.pr),
  features: [projectParent(1, "demo")],
  states: { 1: state },
  merged: { "project/demo": merged },
  adrs: rest.adrs ?? {},
});

test("gate-pr passes a landing pull request once everything is accepted", () => {
  const { code, output } = run(["gate-pr", "--pr", "50"], landingGh());
  assert.equal(code, 0, output);
  assert.equal(output, "landing feature #1 from project/demo: ready");
});

test("gate-pr fails landing while a phase is unfinished", () => {
  const { code, output } = run(["gate-pr", "--pr", "50"], landingGh({ state: projectState(["po", "analyst", "architect", "dev-plan", "dev-build"]) }));
  assert.equal(code, 2);
  assert.match(output, /landing feature #1 from project\/demo: not ready\n {2}- \[User\] Docs & acceptance \(#15\) is not done\./);
});

test("gate-pr fails landing after an unaccepted merge, naming it", () => {
  const fix = { number: 31, head: "fix/typo", body: "", mergedAt: "2026-12-02T00:00:00Z" };
  const { code, output } = run(["gate-pr", "--pr", "50"], landingGh({ merged: [acceptedPr, fix] }));
  assert.equal(code, 2);
  assert.match(output, /#31 \(fix\/typo\) merged into project\/demo after acceptance/);
});

test("gate-pr ignores a sync merged after acceptance", () => {
  const sync = { number: 32, head: "feature/demo/sync-20261202", body: "", mergedAt: "2026-12-02T00:00:00Z" };
  assert.equal(run(["gate-pr", "--pr", "50"], landingGh({ merged: [acceptedPr, sync] })).code, 0);
});

test("gate-pr fails landing on an ADR number the default branch already uses", () => {
  const gh = landingGh({ pr: { added: ["docs/adr/0011-ours.md", "docs/features/demo/05-acceptance.md"] }, adrs: { main: ["0011-theirs.md"] } });
  const { code, output } = run(["gate-pr", "--pr", "50"], gh);
  assert.equal(code, 2);
  assert.match(output, /docs\/adr\/0011-ours\.md reuses ADR number 0011/);
});

test("gate-pr lets the override label through a landing", () => {
  const gh = landingGh({ state: projectState([]), pr: { labels: ["gate-override"] } });
  const { code, output } = run(["gate-pr", "--pr", "50"], gh);
  assert.equal(code, 0);
  assert.match(output, /gate-override label present/);
});

test("being behind the default branch fails nothing", () => {
  const gh = landingGh();
  gh.compare = () => ({ ahead: 3, behind: 40 });
  assert.equal(run(["gate-pr", "--pr", "50"], gh).code, 0);
});

test("a project branch into a branch other than the default is not a landing", () => {
  const gh = landingGh({ pr: { base: "release" } });
  const { output } = run(["gate-pr", "--pr", "50"], gh);
  assert.doesNotMatch(output, /landing feature/);
});

// Task 13: reopening acceptance

function bodyFile() {
  const cwd = tempDir();
  writeFileSync(join(cwd, "why.md"), "A fix merged after acceptance.");
  return cwd;
}

test("pushback from user to user reopens a project feature's acceptance", () => {
  const gh = fakeGh({ states: { 1: projectState(ALL_PHASES) } });
  const { code, output } = run(["pushback", "--feature", "1", "--from", "user", "--to", "user", "--body-file", "why.md"], gh, bodyFile());
  assert.equal(code, 0, output);
  assert.deepEqual(gh.calls, [["comment", 15, "A fix merged after acceptance."], ["reopen", 15], ["addLabels", 15, ["pushback"]]]);
  assert.match(output, /acceptance reopened on \[User\] Docs & acceptance \(#15\)/);
  assert.match(output, /fails until a user-phase amendment merges into project\/demo/);
  assert.match(output, /re-run feature-user in amendment mode/);
});

test("pushback from user to user is refused for a trunk feature", () => {
  const gh = fakeGh({ states: { 1: fullState(ALL_PHASES) } });
  const { code, output } = run(["pushback", "--feature", "1", "--from", "user", "--to", "user", "--body-file", "why.md"], gh, bodyFile());
  assert.equal(code, 1);
  assert.match(output, /reopens a project feature's acceptance only/);
  assert.deepEqual(gh.calls, []);
});

test("pushback to the same phase is still refused for other phases", () => {
  const { code, output } = run(["pushback", "--feature", "1", "--from", "architect", "--to", "architect", "--body-file", "why.md"], fakeGh(), bodyFile());
  assert.equal(code, 1);
  assert.match(output, /--to must be an earlier phase than --from/);
});

// Task 14: refreshing the landing check

const landingOpen = { "project/demo": { number: 50, headSha: "land1" } };

test("refresh-landing re-runs the landing pull request's gate after a merge", () => {
  const gh = fakeGh({ openPulls: landingOpen, runs: { land1: 77 } });
  const { code, output } = run(["refresh-landing", "--branch", "project/demo"], gh);
  assert.equal(code, 0);
  assert.deepEqual(gh.calls, [["rerunGate", "land1"]]);
  assert.equal(output, "re-ran feature-gate (run 77) on landing pull request #50");
});

test("refresh-landing finds the branch from a reopened sub-issue", () => {
  const gh = fakeGh({ issues: { 15: subOf(1, "user") }, states: { 1: projectState(ALL_PHASES) }, openPulls: landingOpen, runs: { land1: 77 } });
  run(["refresh-landing", "--issue", "15"], gh);
  assert.deepEqual(gh.calls, [["rerunGate", "land1"]]);
});

test("refresh-landing does nothing for a trunk feature's sub-issue", () => {
  const gh = fakeGh({ issues: { 15: subOf(1, "user") }, states: { 1: fullState(ALL_PHASES) } });
  const { code, output } = run(["refresh-landing", "--issue", "15"], gh);
  assert.equal(code, 0);
  assert.deepEqual(gh.calls, []);
  assert.match(output, /runs on trunk; nothing to refresh/);
});

test("refresh-landing does nothing for an issue that is not a sub-issue", () => {
  const gh = fakeGh({ issues: { 30: { body: "a bug", state: "open", labels: [] } } });
  const { output } = run(["refresh-landing", "--issue", "30"], gh);
  assert.match(output, /#30 is not a phase sub-issue; nothing to refresh/);
});

test("refresh-landing does nothing without a landing pull request", () => {
  const gh = fakeGh();
  const { output } = run(["refresh-landing", "--branch", "project/demo"], gh);
  assert.deepEqual(gh.calls, []);
  assert.match(output, /no open landing pull request from project\/demo/);
});

test("refresh-landing says when the gate has not run yet", () => {
  const gh = fakeGh({ openPulls: landingOpen });
  const { output } = run(["refresh-landing", "--branch", "project/demo"], gh);
  assert.match(output, /#50 has no feature-gate run yet/);
});

test("refresh-landing needs a branch or an issue", () => {
  const { code, output } = run(["refresh-landing"], fakeGh());
  assert.equal(code, 1);
  assert.match(output, /needs --branch or --issue/);
});

// Task 15: status after acceptance and after landing

test("status reports a landed project feature as done", () => {
  const gh = fakeGh({ states: { 1: { ...projectState(ALL_PHASES), closed: true } }, compare: { "main...project/demo": { ahead: 0, behind: 4 } } });
  const { code, output } = run(["status", "--feature", "1"], gh);
  assert.equal(code, 0);
  assert.equal(output, "feature #1 demo (full mode)\nbranch strategy: project, on project/demo\nlanded: every commit on project/demo is on main, and the feature is done");
});

test("status says when a project feature was closed without landing", () => {
  const gh = fakeGh({ states: { 1: { ...projectState(["po"]), closed: true } }, compare: { "main...project/demo": { ahead: 3, behind: 0 } } });
  const { output } = run(["status", "--feature", "1"], gh);
  assert.match(output, /closed without landing: project\/demo has 3 commits that main does not/);
});

test("status points an accepted project feature at landing", () => {
  const { output } = run(["status", "--feature", "1"], fakeGh({ states: { 1: projectState(ALL_PHASES) } }));
  assert.match(output, /all phases are done\nnext: land the feature: ask the feature skill to open the landing pull request from project\/demo into main/);
});

test("status names an open landing pull request", () => {
  const gh = fakeGh({ states: { 1: projectState(ALL_PHASES) }, openPulls: { "project/demo": { number: 50, headSha: "land1" } } });
  assert.match(run(["status", "--feature", "1"], gh).output, /next: landing pull request #50 is open/);
});

// Task 18: moving a trunk feature to a project branch

const trunkBody = renderParentBody({ name: "Demo", slug: "demo", mode: "full" });
const moveGh = (state, extra = {}) => fakeGh({ states: { 1: state }, issues: { 1: { number: 1, body: trunkBody, state: "open", labels: [] } }, ...extra });

test("move creates the branch and records the base on the parent", () => {
  const gh = moveGh(fullState(["po", "analyst"]));
  const { code, output } = run(["move", "--feature", "1"], gh);
  assert.equal(code, 0, output);
  assert.deepEqual(gh.calls[0], ["createBranch", "project/demo", "main"]);
  const edit = gh.calls.find((c) => c[0] === "editBody");
  assert.equal(edit[1], 1);
  assert.deepEqual(parseParent(edit[2]), { slug: "demo", mode: "full", base: "project/demo" });
  assert.match(output, /moved feature #1 to project\/demo, created from main/);
  assert.match(output, /already on main, and not part of the landing pull request: \[PO\] Vision, \[Analyst\] Behaviours/);
});

test("move after the build says the code is already on the default branch", () => {
  const { code, output } = run(["move", "--feature", "1"], moveGh(fullState(["po", "analyst", "architect", "dev-plan", "dev-build"])));
  assert.equal(code, 0);
  assert.match(output, /\[Dev\] Build is done, so the feature's code is already on main/);
});

test("move is refused while a phase pull request is open", () => {
  const gh = moveGh(fullState(["po"]), { linkedPrs: { 11: [{ number: 7, state: "open" }] } });
  const { code, output } = run(["move", "--feature", "1"], gh);
  assert.equal(code, 1);
  assert.match(output, /#7 is open for \[Analyst\] Behaviours/);
  assert.deepEqual(gh.calls, []);
});

test("move is refused for a project feature", () => {
  const gh = moveGh(projectState(["po"]));
  const { code, output } = run(["move", "--feature", "1"], gh);
  assert.equal(code, 1);
  assert.match(output, /already runs on project\/demo, and a project feature does not move back to trunk\. Land it, or abandon it/);
  assert.deepEqual(gh.calls, []);
});

test("move is refused for a lite feature", () => {
  const gh = fakeGh({ states: { 1: { number: 1, slug: "demo", mode: "lite", body: "", labels: [] } } });
  const { code, output } = run(["move", "--feature", "1"], gh);
  assert.equal(code, 1);
  assert.match(output, /lite features run on trunk\. Promote it first/);
  assert.deepEqual(gh.calls, []);
});

test("move is refused when every phase is done", () => {
  const { code, output } = run(["move", "--feature", "1"], moveGh(fullState(ALL_PHASES)));
  assert.equal(code, 1);
  assert.match(output, /nothing left to move/);
});

test("move is refused when the branch exists", () => {
  const gh = moveGh(fullState(["po"]), { branches: ["main", "project/demo"] });
  const { code, output } = run(["move", "--feature", "1"], gh);
  assert.equal(code, 1);
  assert.match(output, /branch project\/demo already exists/);
  assert.deepEqual(gh.calls, []);
});

test("move is refused where project branches cannot be protected", () => {
  const gh = moveGh(fullState(["po"]), { ruleset: { protected: false, reason: "there is no ruleset" } });
  const { code, output } = run(["move", "--feature", "1"], gh);
  assert.equal(code, 1);
  assert.match(output, /project branches cannot be protected here: there is no ruleset/);
  assert.match(output, /Feature #1 can carry on running on trunk\./);
  assert.deepEqual(gh.calls, []);
});

// Task 20: sync pull requests

const adrText = (feature) => `---\nstatus: accepted\ndate: 2026-12-01\nfeature: ${feature}\n---\n# ADR\n`;
const otherVision = "---\nfeature: 2\nslug: other\nphase: po\n---\n";
const syncPr = (files, extra = {}) => ({
  body: "Bring main into project/demo",
  files,
  labels: [],
  head: "feature/demo/sync-20261205",
  base: "project/demo",
  defaultBranch: "main",
  ...extra,
});

test("gate-pr checks a sync's frontmatter only, each file against its own feature", () => {
  const gh = fakeGh({
    pr: syncPr(["docs/features/other/01-vision.md", "docs/adr/0011-other.md", "src/a.js"]),
    features: [projectParent(1, "demo"), trunkParent],
    states: { 1: projectState(["po"]) },
    prFiles: { "docs/features/other/01-vision.md": otherVision, "docs/adr/0011-other.md": adrText(2) },
  });
  const { code, output } = run(["gate-pr", "--pr", "60"], gh);
  assert.equal(code, 0, output);
  assert.equal(output, "sync pull request into project/demo: not a phase pull request, so only frontmatter is checked\nfrontmatter: ok");
});

test("gate-pr fails a sync that brings invalid frontmatter", () => {
  const gh = fakeGh({
    pr: syncPr(["docs/adr/0011-other.md"]),
    features: [projectParent(1, "demo")],
    prFiles: { "docs/adr/0011-other.md": "---\nstatus: accepted\ndate: 2026-12-01\n---\n" },
  });
  const { code, output } = run(["gate-pr", "--pr", "60"], gh);
  assert.equal(code, 2);
  assert.match(output, /docs\/adr\/0011-other\.md: feature is missing, expected the number of the feature that wrote it\./);
});

test("a sync head into another feature's branch is not a sync", () => {
  const gh = fakeGh({ pr: syncPr(["README.md"], { base: "project/other" }), features: [projectParent(2, "other")] });
  assert.match(run(["gate-pr", "--pr", "60"], gh).output, /not a phase PR/);
});

test("a phase pull request into a branch behind the default branch passes", () => {
  const gh = gateGh("project/demo", projectState(["po", "analyst"]));
  gh.compare = () => ({ ahead: 1, behind: 25 });
  assert.equal(run(["gate-pr", "--pr", "9"], gh).code, 0);
});

// Task 21: a landed branch takes no more work

test("gate-pr fails any pull request into a landed project branch", () => {
  const gh = fakeGh({ pr: { body: "Fix", files: ["src/a.js"], labels: [], head: "fix/late", base: "project/demo", defaultBranch: "main" }, features: [trunkParent] });
  const { code, output } = run(["gate-pr", "--pr", "70"], gh);
  assert.equal(code, 2);
  assert.equal(output, "project/demo takes no more work: its feature has landed or been closed. New work needs a new feature.");
});

test("gate-pr fails a sync into a landed project branch", () => {
  const gh = fakeGh({ pr: syncPr(["README.md"]), features: [] });
  assert.equal(run(["gate-pr", "--pr", "70"], gh).code, 2);
});

// Task 22: how far behind, and merges the workflow missed

test("status says how far the project branch is behind the default branch", () => {
  const gh = fakeGh({ states: { 1: projectState(["po"]) }, compare: { "main...project/demo": { ahead: 4, behind: 12 } } });
  assert.match(run(["status", "--feature", "1"], gh).output, /^project\/demo is 12 commits behind main$/m);
});

test("status says when the project branch is up to date", () => {
  assert.match(run(["status", "--feature", "1"], fakeGh({ states: { 1: projectState(["po"]) } })).output, /^project\/demo is up to date with main$/m);
});

test("status finds a merge the workflow did not record and gives the command", () => {
  const gh = fakeGh({ states: { 1: projectState(["po"]) }, linkedPrs: { 11: [{ number: 7, state: "merged" }] } });
  const { code, output } = run(["status", "--feature", "1"], gh);
  assert.equal(code, 0);
  assert.match(output, /unrecorded merge: #7 has merged, but \[Analyst\] Behaviours \(#11\) is still open\nnext: record it with node scripts\/feature\.mjs record-merge --pr 7$/);
});

test("status does not offer to record a pushback sub-issue's earlier merge", () => {
  const state = projectState(["po"], { analyst: { labels: ["phase:analyst", "pushback"] } });
  const gh = fakeGh({ states: { 1: state }, linkedPrs: { 11: [{ number: 7, state: "merged" }] } });
  assert.doesNotMatch(run(["status", "--feature", "1"], gh).output, /unrecorded merge/);
});

test("status never reports unrecorded merges for a trunk feature", () => {
  const gh = fakeGh({ states: { 1: fullState(["po"]) }, linkedPrs: { 11: [{ number: 7, state: "merged" }] } });
  assert.doesNotMatch(run(["status", "--feature", "1"], gh).output, /unrecorded merge|behind/);
});
