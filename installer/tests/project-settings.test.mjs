import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PROJECT_REF_PATTERN, PROJECT_RULESET } from "../assets/lifecycle/scripts/feature-lib.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "../scripts/apply-github-settings.sh");

// A gh on PATH that logs each call, and each body piped to a rulesets call, to GH_LOG.
const FAKE_GH = `#!/usr/bin/env bash
echo "$*" >> "$GH_LOG"
case "$*" in
  *"rulesets?per_page"*)
    if [ -n "$GH_LIST_FAIL" ]; then echo "$GH_LIST_FAIL" >&2; exit 1; fi
    printf '%s' "$GH_RULESET_ID" ;;
  *rulesets*)
    cat >> "$GH_LOG"
    if [ -n "$GH_WRITE_FAIL" ]; then echo "$GH_WRITE_FAIL" >&2; exit 1; fi ;;
  *"--input -"*) cat > /dev/null ;;
esac
`;

function applyWithFakeGh(env = {}) {
  const dir = mkdtempSync(join(tmpdir(), "fake-gh-"));
  writeFileSync(join(dir, "gh"), FAKE_GH);
  chmodSync(join(dir, "gh"), 0o755);
  const log = join(dir, "log");
  writeFileSync(log, "");
  const result = spawnSync("bash", [SCRIPT, "--repo", "o/r", "--stack", "none"], {
    encoding: "utf8",
    input: "",
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GH_LOG: log, ...env },
  });
  return { code: result.status, out: result.stdout, err: result.stderr, log: readFileSync(log, "utf8") };
}

function dryRunJson() {
  const result = spawnSync("bash", [SCRIPT, "--repo", "o/r", "--stack", "none", "--dry-run"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const blocks = result.stdout.match(/^\{\n[\s\S]*?\n\}$/gm).map((block) => JSON.parse(block));
  assert.equal(blocks.length, 2);
  return { protection: blocks[0], ruleset: blocks[1], out: result.stdout };
}

const rule = (ruleset, type) => ruleset.rules.find((r) => r.type === type);

// Task 5: one ruleset protects every project branch

test("the ruleset covers every project branch by name", () => {
  const { ruleset } = dryRunJson();
  assert.equal(ruleset.name, PROJECT_RULESET);
  assert.equal(ruleset.target, "branch");
  assert.equal(ruleset.enforcement, "active");
  assert.deepEqual(ruleset.conditions.ref_name.include, [PROJECT_REF_PATTERN]);
});

test("project branches get the default branch's protection", () => {
  const { protection, ruleset } = dryRunJson();
  const reviews = protection.required_pull_request_reviews;
  const pr = rule(ruleset, "pull_request").parameters;
  assert.ok(reviews && pr, "a pull request is required on both");
  assert.equal(pr.required_approving_review_count, reviews.required_approving_review_count);
  assert.equal(pr.require_code_owner_review, reviews.require_code_owner_reviews);
  assert.equal(pr.dismiss_stale_reviews_on_push, reviews.dismiss_stale_reviews);
  const checks = rule(ruleset, "required_status_checks").parameters;
  assert.deepEqual(checks.required_status_checks.map((c) => c.context), protection.required_status_checks.contexts);
  assert.equal(checks.strict_required_status_checks_policy, protection.required_status_checks.strict);
  assert.equal(protection.allow_force_pushes, false);
  assert.ok(rule(ruleset, "non_fast_forward"), "no force-push");
  assert.equal(protection.allow_deletions, false);
  assert.ok(rule(ruleset, "deletion"), "no deletion");
  assert.equal(protection.enforce_admins, false);
  assert.deepEqual(ruleset.bypass_actors, [{ actor_id: 5, actor_type: "RepositoryRole", bypass_mode: "always" }]);
});

test("dry run shows the ruleset and changes nothing", () => {
  const { out } = dryRunJson();
  assert.match(out, /project-branch ruleset: dry run/);
});

test("a first run creates the ruleset", () => {
  const { code, out, log } = applyWithFakeGh({ GH_RULESET_ID: "" });
  assert.equal(code, 0);
  assert.match(log, /^api -X POST repos\/o\/r\/rulesets --input -$/m);
  assert.match(log, /"name": "pencils-down project branches"/);
  assert.match(out, /project-branch ruleset: applied/);
});

test("a second run updates the ruleset it finds by name", () => {
  const { code, log } = applyWithFakeGh({ GH_RULESET_ID: "42" });
  assert.equal(code, 0);
  assert.match(log, /^api -X PUT repos\/o\/r\/rulesets\/42 --input -$/m);
  assert.doesNotMatch(log, /-X POST repos\/o\/r\/rulesets/);
});

test("where rulesets are refused it says why and applies everything else", () => {
  const { code, out, log } = applyWithFakeGh({ GH_LIST_FAIL: "HTTP 403: Upgrade to GitHub Pro" });
  assert.equal(code, 0);
  assert.match(out, /project-branch ruleset: not available: HTTP 403: Upgrade to GitHub Pro/);
  assert.match(out, /features run on trunk/);
  assert.match(log, /branches\/main\/protection/);
  assert.match(out, /Done\./);
});

test("a refused create is reported the same way", () => {
  const { code, out } = applyWithFakeGh({ GH_RULESET_ID: "", GH_WRITE_FAIL: "HTTP 403: rulesets need GitHub Team" });
  assert.equal(code, 0);
  assert.match(out, /project-branch ruleset: not available: HTTP 403: rulesets need GitHub Team/);
});
