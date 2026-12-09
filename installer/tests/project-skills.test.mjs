import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readSkill, section } from "./helpers/skill-text.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ASSETS = join(HERE, "../assets");
const common = readFileSync(join(ASSETS, "lifecycle/skills/feature/templates/persona-common.md"), "utf8");
const template = readFileSync(join(ASSETS, "AGENTS.md.tmpl"), "utf8");

// Task 9: phases read from and target the feature's base

test("persona-common takes the base from status", () => {
  const finding = section(common, "## Finding the feature");
  assert.ok(finding.includes("branch strategy: project, on project/<slug>"));
  assert.ok(finding.includes("its base is the repository's default branch"));
  assert.ok(finding.includes("git show origin/<base>:<path>"));
});

test("phase pull requests branch from and target the base", () => {
  const opening = section(common, "## Opening the phase pull request");
  assert.ok(opening.includes("`feature/<slug>/<phase>`, made from `origin/<base>`"));
  assert.ok(opening.includes("and `<base>` for `base`"));
  assert.ok(opening.includes("against `origin/<base>`"));
});

test("amendments branch from and target the base", () => {
  assert.ok(section(common, "## Pushback").includes("`feature/<slug>/<phase>-amend`, made from `origin/<base>`, into `<base>`"));
});

test("lite pull requests are unchanged", () => {
  assert.ok(section(common, "## Opening the phase pull request").includes("The developer's plan step opens the plan pull request from `feature/<slug>/plan`."));
});

test("feature-analyze reads from the feature's base", () => {
  const steps = section(readSkill("feature-analyze"), "## Steps");
  assert.ok(steps.includes("otherwise on the feature's base"));
  assert.ok(steps.includes("branch strategy: project, on project/<slug>"));
});

test("the fingerprint is computed against the pull request's base", () => {
  assert.ok(template.includes("MERGE_BASE=$(git merge-base origin/<base> HEAD)"));
  assert.doesNotMatch(template, /merge-base origin\/main/);
});

// B11: the checks the baseline installs run on pull requests into any branch.
for (const workflow of ["files/.github/workflows/ai-fingerprint.yml", "files/.github/workflows/dotnet-build.yml.dotnet", "lifecycle/workflows/feature-gate.yml"]) {
  test(`${workflow} runs on pull requests into every branch`, () => {
    const text = readFileSync(join(ASSETS, workflow), "utf8");
    const trigger = text.slice(text.indexOf("  pull_request:"), text.indexOf("\n\n", text.indexOf("  pull_request:")));
    assert.ok(trigger.length > 0);
    assert.doesNotMatch(trigger, /branches/);
  });
}

test("the fingerprint check compares against the pull request's own base", () => {
  const text = readFileSync(join(ASSETS, "files/.github/workflows/ai-fingerprint.yml"), "utf8");
  assert.ok(text.includes("BASE_SHA: ${{ github.event.pull_request.base.sha }}"));
  assert.ok(text.includes('git merge-base "$BASE_SHA" "$HEAD_SHA"'));
});

// Task 16: acceptance, landing and ADR numbers

test("feature-user accepts the project branch and names the commit", () => {
  const work = section(readSkill("feature-user"), "## Work");
  assert.ok(work.includes("05-acceptance.md` names the project branch and the commit that was accepted"));
  assert.ok(work.includes("git rev-parse origin/<base>"));
});

test("feature-user leaves a project feature's parent open", () => {
  const checkpoint = section(readSkill("feature-user"), "## Checkpoint");
  assert.ok(checkpoint.includes("For a project feature, leave the parent issue open"));
  assert.ok(checkpoint.indexOf("For a trunk feature") < checkpoint.indexOf("state=closed"));
});

test("the feature skill opens a landing pull request and never merges it", () => {
  const landing = section(readSkill("feature"), "## Landing a project feature");
  for (const needle of [
    "Closes #<n>",
    "merge commit",
    "AI-Fingerprint footer",
    "no narrative-required label",
    "--jq .allow_merge_commit",
    "Carry on either way",
    '-f "head=project/<slug>" -f "base=<default>"',
    "Never merge it",
  ]) {
    assert.ok(landing.includes(needle), needle);
  }
});

// F2 in 05-acceptance.md: every merge into the project branch changes the landing diff.
test("the feature skill keeps the landing pull request's fingerprint current", () => {
  const landing = section(readSkill("feature"), "## Landing a project feature");
  assert.ok(landing.includes("Keep the fingerprint current"));
  assert.ok(landing.includes("git merge-base origin/<default> origin/project/<slug>"));
  assert.ok(landing.includes("repos/{owner}/{repo}/pulls/<landing>"));
  const reopen = section(readSkill("feature"), "## Reopening acceptance");
  assert.ok(reopen.includes("recompute the landing pull request's fingerprint"));
});

test("the feature skill reopens acceptance with pushback from user to user", () => {
  const reopen = section(readSkill("feature"), "## Reopening acceptance");
  assert.ok(reopen.includes("--from user --to user"));
  assert.ok(reopen.includes("feature-user in amendment mode"));
});

test("the feature skill's description names landing", () => {
  assert.match(readSkill("feature").split("\n").find((l) => l.startsWith("description:")), /landing a feature that runs on a project branch/);
});

test("feature-architect numbers ADRs across project branches", () => {
  const work = section(readSkill("feature-architect"), "## Work");
  assert.ok(work.includes("every `origin/project/*` branch"));
  assert.ok(work.includes("git ls-tree --name-only origin/<branch> docs/adr/"));
});

// Task 19: choosing, moving and the repository default

const initRepo = readFileSync(join(HERE, "../../plugins/pencils-down/skills/init-repo/SKILL.md"), "utf8");

test("the feature skill asks where a full-mode feature runs, recommending the repository default", () => {
  const starting = section(readSkill("feature"), "## Starting a feature");
  for (const needle of ["ask where it runs", "Recommend the repository's default", '"branchStrategy": "project"', "`--project` or `--trunk`", "A lite feature always runs on trunk"]) {
    assert.ok(starting.includes(needle), needle);
  }
  assert.ok(starting.indexOf("ask where it runs") < starting.indexOf("node scripts/feature.mjs start"));
});

test("the feature skill moves a feature with the move command", () => {
  const moving = section(readSkill("feature"), "## Moving a feature to a project branch");
  assert.ok(moving.includes("node scripts/feature.mjs move --feature <n>"));
  assert.ok(moving.includes("It never moves back"));
  assert.ok(moving.includes("already on the default branch"));
});

test("init-repo offers project branches only when the ruleset applied", () => {
  for (const needle of [
    "project-branch ruleset: applied",
    "project-branch ruleset: not available:",
    "on trunk (recommended)",
    "--skills-only --branch-strategy project",
  ]) {
    assert.ok(initRepo.includes(needle), needle);
  }
});

test("init-repo names the project workflow", () => {
  assert.ok(initRepo.includes("the `feature-project` workflow"));
});

// Task 20: syncing is described, never forced

test("the feature skill syncs only when asked, and leaves conflicts to people", () => {
  const sync = section(readSkill("feature"), "## Keeping a project branch current");
  for (const needle of [
    "Only when the feature owner asks; nothing syncs on its own or on a schedule",
    "feature/<slug>/sync-<yyyymmdd>",
    "git merge origin/<default>",
    "do not resolve them",
    "git diff --name-only --diff-filter=U",
    "into `project/<slug>`",
    "never reopens acceptance",
  ]) {
    assert.ok(sync.includes(needle), needle);
  }
});

test("no kit workflow runs on a schedule", () => {
  for (const name of ["feature-gate.yml", "feature-project.yml"]) {
    assert.doesNotMatch(readFileSync(join(ASSETS, "lifecycle/workflows", name), "utf8"), /schedule:/);
  }
});
