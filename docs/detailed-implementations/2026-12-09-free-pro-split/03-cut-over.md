# 03 — Cut-over (Tasks 10–11)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

This increment moves Pencils Down onto its editions:

- a check that reads the end state through `gh api` and prints only what is wrong;
- the runbook James follows to cut over;
- the runbook for giving and removing Pro access;
- the cut-over itself, which James performs one step at a time with the agent reading each pasted output.

It depends on increments 01 and 02 being merged to `main` with CI green. When it is done:

- this repository is the private `pencils-down-dev`;
- `jamiemitchellconsultants/pencils-down` is public and serves the free edition and the homepage;
- `jamiemitchellconsultants/pencils-down-pro` is private and serves Pro;
- the check prints `no misses`.

### Task 10: the cut-over check and runbooks

**Files:**
- Create: `scripts/publish/verify-cutover.mjs`
- Test: `scripts/publish/tests/verify-cutover.test.mjs`
- Create: `docs/runbooks/free-pro-cutover.md`, `docs/runbooks/pro-customer-access.md`

**Interfaces:**

```js
// scripts/publish/verify-cutover.mjs
/**
 * Checks the cut-over's end state. `api(path)` returns the parsed JSON of `gh api <path>`, or null on 404.
 * Returns the misses, in the order checked; [] means all good. Each miss is one plain line:
 *   "<repo> does not exist"
 *   "pencils-down-dev is not private" | "pencils-down is not public" | "pencils-down-pro is not private"
 *   "pencils-down has Issues turned off"
 *   "<repo>: no active ruleset on main blocks pushes and lets a deploy key bypass"
 *   "<repo>: tag <tag> is missing"                (installer-v<version>, v<version>; contract tags on pencils-down)
 *   "<repo>: init-repo has no installer pin"
 *   "<repo>: init-repo pins <sha>, which is not a commit in <repo>"
 *   "pencils-down: Pages is not enabled" | "pencils-down-dev: Pages is still enabled"
 * @param {{ api: (path: string) => any, owner?: string, version: string, contractVersions: string[] }} options
 * @returns {string[]}
 */
export function verifyCutover({ api, owner = "jamiemitchellconsultants", version, contractVersions }) {}
/** Wraps `gh api <path>` (execFileSync), returning null when gh reports HTTP 404. */
export function ghApi(path) {}
// Command line: node scripts/publish/verify-cutover.mjs --version <x.y.z>
//   contractVersions come from installer/assets/catalog-contract/published.json (each version and its major).
//   Prints each miss and exits 1, or prints "no misses" and exits 0.
```

The superpowers plan says the check prints nothing when all is well. It prints `no misses` instead, so a pasted output is never empty and ambiguous. That is the only change.

- [ ] **Step 1: Write the failing test**

Create `scripts/publish/tests/verify-cutover.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyCutover } from "../verify-cutover.mjs";

const O = "jamiemitchellconsultants";
const TREE = { free: "a".repeat(40), pro: "b".repeat(40) };
const skill = (repo, sha) => ({ content: Buffer.from(`npx --package=github:${O}/${repo}#${sha} pencils-down-init`).toString("base64"), encoding: "base64" });
const ruleset = (overrides = {}) => ({
  id: 1, target: "branch", enforcement: "active",
  conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
  rules: [{ type: "update" }, { type: "deletion" }, { type: "non_fast_forward" }],
  bypass_actors: [{ actor_id: null, actor_type: "DeployKey", bypass_mode: "always" }],
  ...overrides,
});

// Every path the check reads, answering for a correct cut-over. Override a path with a value, or with null for a 404.
function api(overrides = {}) {
  const good = {
    [`repos/${O}/pencils-down-dev`]: { private: true },
    [`repos/${O}/pencils-down`]: { private: false, has_issues: true },
    [`repos/${O}/pencils-down-pro`]: { private: true, has_issues: false },
    [`repos/${O}/pencils-down/rulesets`]: [{ id: 1 }],
    [`repos/${O}/pencils-down/rulesets/1`]: ruleset(),
    [`repos/${O}/pencils-down-pro/rulesets`]: [{ id: 1 }],
    [`repos/${O}/pencils-down-pro/rulesets/1`]: ruleset(),
    [`repos/${O}/pencils-down/contents/plugins/pencils-down/skills/init-repo/SKILL.md`]: skill("pencils-down", TREE.free),
    [`repos/${O}/pencils-down-pro/contents/plugins/pencils-down-pro/skills/init-repo/SKILL.md`]: skill("pencils-down-pro", TREE.pro),
    [`repos/${O}/pencils-down/commits/${TREE.free}`]: { sha: TREE.free },
    [`repos/${O}/pencils-down-pro/commits/${TREE.pro}`]: { sha: TREE.pro },
    [`repos/${O}/pencils-down/pages`]: { build_type: "workflow" },
    [`repos/${O}/pencils-down-dev/pages`]: null,
  };
  for (const repo of ["pencils-down", "pencils-down-pro"]) {
    for (const tag of ["installer-v1.3.0", "v1.3.0"]) good[`repos/${O}/${repo}/git/ref/tags/${tag}`] = { ref: `refs/tags/${tag}` };
  }
  for (const tag of ["catalog-contract-v1.0.0", "catalog-contract-v1"]) good[`repos/${O}/pencils-down/git/ref/tags/${tag}`] = { ref: `refs/tags/${tag}` };
  const answers = { ...good, ...overrides };
  return (path) => {
    if (!(path in answers)) throw new Error(`unexpected gh api ${path}`);
    return answers[path];
  };
}

const check = (overrides) => verifyCutover({ api: api(overrides), version: "1.3.0", contractVersions: ["1.0.0", "1"] });

test("all good gives no misses", () => {
  assert.deepEqual(check(), []);
});

test("a public dev repo is a miss", () => {
  assert.deepEqual(check({ [`repos/${O}/pencils-down-dev`]: { private: false } }), ["pencils-down-dev is not private"]);
});

test("a missing edition repo is a miss and stops its other checks", () => {
  const misses = check({ [`repos/${O}/pencils-down-pro`]: null });
  assert.deepEqual(misses, ["pencils-down-pro does not exist"]);
});

test("a missing contract tag is a miss", () => {
  assert.deepEqual(check({ [`repos/${O}/pencils-down/git/ref/tags/catalog-contract-v1`]: null }), ["pencils-down: tag catalog-contract-v1 is missing"]);
});

test("a pin to an unknown commit is a miss", () => {
  assert.deepEqual(check({ [`repos/${O}/pencils-down/commits/${TREE.free}`]: null }), [`pencils-down: init-repo pins ${TREE.free}, which is not a commit in pencils-down`]);
});

test("a ruleset without the deploy key bypass is a miss", () => {
  assert.deepEqual(check({ [`repos/${O}/pencils-down/rulesets/1`]: ruleset({ bypass_actors: [] }) }), ["pencils-down: no active ruleset on main blocks pushes and lets a deploy key bypass"]);
});

test("Pages still on in the dev repo is a miss", () => {
  assert.deepEqual(check({ [`repos/${O}/pencils-down-dev/pages`]: { build_type: "workflow" } }), ["pencils-down-dev: Pages is still enabled"]);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node --test scripts/publish/tests/verify-cutover.test.mjs`

Expected: FAIL with `Cannot find module '.../scripts/publish/verify-cutover.mjs'`.

- [ ] **Step 3: Implement `scripts/publish/verify-cutover.mjs`**

Check in this order:

1. **Each repo's visibility:** `pencils-down-dev`, then `pencils-down` (and its Issues), then `pencils-down-pro`. When an edition repo is `null`, record "does not exist" and skip that repo's remaining checks.
2. **For each edition repo:**
   - **Rulesets.** List them, then fetch each by id. One must have `enforcement === "active"`, `target === "branch"`, an `include` holding `~DEFAULT_BRANCH` or `refs/heads/main`, a rule of type `update`, and a bypass actor of type `DeployKey`.
   - **Tags.** `installer-v<version>` and `v<version>`. For `pencils-down` also every `catalog-contract-v<x>`, in the given order.
   - **Pin.** Decode the `init-repo` `SKILL.md` from base64. Find the first `${owner}/${repo}#([0-9a-f]{40})`. If there is none, the miss is "has no installer pin". Otherwise the commit lookup must not be `null`.
3. **Pages:** on for `pencils-down`, off for `pencils-down-dev`.

`ghApi` runs `execFileSync("gh", ["api", path], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })` and parses the JSON. In the catch, it returns `null` when `error.stderr` includes `HTTP 404`, and rethrows otherwise. For `contractVersions`, the command line reads the keys of `installer/assets/catalog-contract/published.json` and adds each one's major (`"1.0.0"` gives `"1"`), with no duplicates. Guard the entry point as `catalog-check.mjs` does.

- [ ] **Step 4: Run the tests to make sure they pass**

Run: `node --test scripts/publish/tests/verify-cutover.test.mjs`

Expected: PASS, 7 tests.

- [ ] **Step 5: Write `docs/runbooks/free-pro-cutover.md`**

Write it as below. It follows James's instruction style:

- one step at a time;
- each step names the machine and the site;
- sequential commands are grouped into one pasteable fragment, with its variables at the top;
- each step says what and how, never why;
- each step has the expected result, which the agent checks against what James pastes back.

````markdown
# Cut-over to the free and Pro editions

Run the steps in order. After each one, paste the output back and wait for the next.

## 0. Before you start

Increments 01 and 02 are merged to `main`, and the last Tests run on `main` passed.

## 1. Mac, Terminal: take the homepage off this repository

The agent opens a pull request that deletes `.github/workflows/pages.yml` (label `narrative-required`).
Merge it on github.com, then run:

```bash
OWNER=jamiemitchellconsultants
gh api -X DELETE "repos/$OWNER/pencils-down/pages"
gh api "repos/$OWNER/pencils-down/pages" 2>&1 | tail -1
```

Expected: the last line ends `(HTTP 404)`. The homepage is offline until step 8.

## 2. Mac, Terminal: rename this repository and make it private

```bash
OWNER=jamiemitchellconsultants
CHECKOUT="$HOME/RiderProjects/pencils-down"
gh repo rename pencils-down-dev -R "$OWNER/pencils-down" --yes
gh repo edit "$OWNER/pencils-down-dev" --visibility private --accept-visibility-change-consequences
git -C "$CHECKOUT" remote set-url origin "https://github.com/$OWNER/pencils-down-dev.git"
gh repo view "$OWNER/pencils-down-dev" --json name,visibility
```

Expected: `{"name":"pencils-down-dev","visibility":"PRIVATE"}`.

## 3. Mac, Terminal: create the edition repositories

```bash
OWNER=jamiemitchellconsultants
gh repo create "$OWNER/pencils-down" --public --disable-wiki \
  --description "Pencils Down: AI agents deliver features in gated phases and stop at every boundary for review." \
  --homepage "https://jamiemitchellconsultants.github.io/pencils-down/"
gh repo create "$OWNER/pencils-down-pro" --private --disable-wiki --disable-issues \
  --description "Pencils Down Pro"
gh repo view "$OWNER/pencils-down" --json visibility,hasIssuesEnabled
gh repo view "$OWNER/pencils-down-pro" --json visibility
```

Expected: `PUBLIC` with Issues enabled, then `PRIVATE`.

## 4. Mac, Terminal: deploy keys and publish secrets

```bash
OWNER=jamiemitchellconsultants
KEYS="$(mktemp -d)"
for edition in free pro; do ssh-keygen -q -t ed25519 -N "" -C "pencils-down-publish-$edition" -f "$KEYS/$edition"; done
gh repo deploy-key add "$KEYS/free.pub" -R "$OWNER/pencils-down" --allow-write --title pencils-down-publish
gh repo deploy-key add "$KEYS/pro.pub" -R "$OWNER/pencils-down-pro" --allow-write --title pencils-down-publish
gh secret set PUBLISH_KEY_FREE -R "$OWNER/pencils-down-dev" < "$KEYS/free"
gh secret set PUBLISH_KEY_PRO -R "$OWNER/pencils-down-dev" < "$KEYS/pro"
rm -rf "$KEYS"
gh secret list -R "$OWNER/pencils-down-dev"
```

Expected: the list shows `PUBLISH_KEY_FREE` and `PUBLISH_KEY_PRO`.

## 5. Mac, Terminal: block pushes except publishing

```bash
OWNER=jamiemitchellconsultants
for repo in pencils-down pencils-down-pro; do
  gh api -X POST "repos/$OWNER/$repo/rulesets" --input - <<'JSON' --jq '.name + " " + .enforcement'
{ "name": "publish only", "target": "branch", "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "rules": [ { "type": "update" }, { "type": "deletion" }, { "type": "non_fast_forward" } ],
  "bypass_actors": [ { "actor_id": null, "actor_type": "DeployKey", "bypass_mode": "always" } ] }
JSON
done
```

Expected: `publish only active` twice. If GitHub refuses the bypass, create the ruleset without
`bypass_actors`, then on github.com open the repository's Settings › Rules › Rulesets › publish only ›
Bypass list › Add bypass › Deploy keys, and save.

## 6. Mac, Terminal: publish 1.3.0

```bash
OWNER=jamiemitchellconsultants
CHECKOUT="$HOME/RiderProjects/pencils-down"
git -C "$CHECKOUT" fetch -q origin
git -C "$CHECKOUT" tag release-v1.3.0 origin/main
git -C "$CHECKOUT" push -q origin release-v1.3.0
sleep 10
gh run watch -R "$OWNER/pencils-down-dev" --exit-status \
  "$(gh run list -R "$OWNER/pencils-down-dev" --workflow publish.yml --limit 1 --json databaseId --jq '.[0].databaseId')"
```

Expected: the run ends with every job green.

## 7. Mac, Terminal: turn the homepage on in the public repository

```bash
OWNER=jamiemitchellconsultants
gh api -X POST "repos/$OWNER/pencils-down/pages" -f build_type=workflow --jq .html_url
gh workflow run pages.yml -R "$OWNER/pencils-down"
sleep 60
curl -s -o /dev/null -w "%{http_code}\n" "https://jamiemitchellconsultants.github.io/pencils-down/"
```

Expected: the Pages URL, then `200`. If it prints `404`, wait a minute and run the `curl` line again.

## 8. Mac, Terminal: check the end state

```bash
CHECKOUT="$HOME/RiderProjects/pencils-down"
node "$CHECKOUT/scripts/publish/verify-cutover.mjs" --version 1.3.0
```

Expected: `no misses`.

## 9. Browser, claude.ai and github.com: listings and links

1. At claude.ai/directory/manage, re-validate the Pencils Down plugin against
   `jamiemitchellconsultants/pencils-down`, and submit from `main`.
2. Then, in Terminal:

```bash
for url in \
  https://github.com/jamiemitchellconsultants/pencils-down \
  https://jamiemitchellconsultants.github.io/pencils-down/ \
  https://github.com/composio-community/awesome-claude-plugins/pull/902; do
  printf '%s %s\n' "$(curl -s -o /dev/null -w '%{http_code}' -L "$url")" "$url"
done
```

Expected: `200` for each.

## 10. Mac, Claude Code and Terminal: try both editions as a user

In a scratch folder, run:

```bash
OWNER=jamiemitchellconsultants
gh auth setup-git
for repo in pencils-down pencils-down-pro; do
  plugin="$repo"
  sha="$(gh api "repos/$OWNER/$repo/contents/plugins/$plugin/skills/init-repo/SKILL.md" -H "Accept: application/vnd.github.raw" | grep -o "$repo#[0-9a-f]\{40\}" | head -1 | cut -d'#' -f2)"
  scratch="$(mktemp -d)"; git -C "$scratch" init -q
  npx --yes --package="github:$OWNER/$repo#$sha" pencils-down-init --target "$scratch" --skills-only > /dev/null
  printf '%s: %s\n' "$repo" "$(ls "$scratch/.claude/skills" | tr '\n' ' ')"
done
```

Expected:

- `pencils-down:` lists seven skills, with no `feature-analyze`;
- `pencils-down-pro:` lists eight, including `feature-analyze`.

Then in Claude Code:

```
/plugin marketplace update pencils-down
/plugin marketplace add jamiemitchellconsultants/pencils-down-pro
```

Expected: both succeed. If the Pro `npx` line or the Pro marketplace add fails, stop here and paste
the error. Pro would then ship as release tarballs instead, which is a separate plan.

This step runs with your own account, which has admin rights. The first customer's install, made
with read access only, confirms the same path for customers.

## 11. Done

Merges can resume. Tell the agent the contact address for the free README's Pro section.
````

- [ ] **Step 6: Write `docs/runbooks/pro-customer-access.md`**

````markdown
# Giving and removing Pencils Down Pro access

Customers are billed outside GitHub. Access is read access to `jamiemitchellconsultants/pencils-down-pro`
for each customer's GitHub account.

Before the first customer, check on github.com how your organisation's plan bills outside
collaborators on private repositories.

## Add a customer (Mac, Terminal)

```bash
OWNER=jamiemitchellconsultants
LOGIN=<customer's GitHub login>
gh api -X PUT "repos/$OWNER/pencils-down-pro/collaborators/$LOGIN" -f permission=pull --jq '.id // "already a collaborator"'
```

Expected: an invitation id. Send the customer the install steps in the repository's README. The
invitation expires after seven days if not accepted.

## See who has access (Mac, Terminal)

```bash
OWNER=jamiemitchellconsultants
gh api "repos/$OWNER/pencils-down-pro/collaborators?affiliation=outside" --jq '.[].login'
gh api "repos/$OWNER/pencils-down-pro/invitations" --jq '.[] | "\(.id) \(.invitee.login) (pending)"'
```

## Remove a customer (Mac, Terminal)

```bash
OWNER=jamiemitchellconsultants
LOGIN=<customer's GitHub login>
gh api -X DELETE "repos/$OWNER/pencils-down-pro/collaborators/$LOGIN"
```

For a pending invitation, delete it by id from the list above:
`gh api -X DELETE "repos/$OWNER/pencils-down-pro/invitations/<id>"`.

Files already installed in the customer's repositories keep working. Removing access stops updates
and new installs.

## When a customer cannot install

- `npx` fails with an authentication error: the customer runs `gh auth setup-git`, and
  `gh auth status` must show the account that was invited.
- The invitation was never accepted: it is listed as pending above. Send a new one after deleting it.
````

- [ ] **Step 7: Run the whole suite**

Run: `node --test installer/tests/*.test.mjs scripts/publish/tests/*.test.mjs`

Expected: PASS.

- [ ] **Step 8: Commit and push**

```
git add -A
git commit -m "feat(publish): cut-over check and runbooks"
git push
```

### Task 11: perform the cut-over (James, guided)

**Files:**
- Delete: `.github/workflows/pages.yml` (step 1 of the runbook, in its own pull request)
- Modify: `publish/free/README.md` (the contact line, after step 11)

**Interfaces:**

```text
Consumes: docs/runbooks/free-pro-cutover.md and scripts/publish/verify-cutover.mjs (Task 10);
the publish workflow (Task 8). Produces: the live editions. There is no code.
```

- [ ] **Step 1: Open the pull request that takes the homepage off this repository**

The branch deletes `.github/workflows/pages.yml`. The pull request carries the label `narrative-required`, the fingerprint footer, and these Narrative sections:

- **Narrative Context:** Pencils Down is splitting into a free edition and Pencils Down Pro, published from this repository, which goes private (ADR 0011).
- **Narrative Decision:** The homepage moves to the public `pencils-down` repository, so this repository stops deploying it.
- **Narrative Consequences:** The homepage is offline from this merge until the cut-over's Pages step. Installs made before 1.3.0 need `/plugin marketplace update pencils-down`.

James merges it.

- [ ] **Step 2: Step James through the runbook**

Give runbook steps 1–10 one at a time:

- quote the step's fragment;
- wait for the pasted output;
- read it against the step's expected result and say pass or fail.

On a fail, diagnose from the output before going on, and never skip a step. Step 10's fallback (tarballs) ends the task there with a note to James. It does not start a new plan unasked.

- [ ] **Step 3: Fill in the contact line, release 1.3.1, and check again**

Put James's contact address in `publish/free/README.md`. Then:

1. In a reviewed pull request, bump the version to `1.3.1` in `package.json` and both `plugin.json` files.
2. After the merge, have James push `release-v1.3.1` using the same fragment as runbook step 6.
3. Run runbook step 8 with `--version 1.3.1`.

Expected: `no misses`.

- [ ] **Step 4: Update the agent's memory**

These are memory notes, not repository files:

- **The homepage note:** the site now deploys from `jamiemitchellconsultants/pencils-down`.
- **The directory-submission note:** the listing comes from the public edition repo, and pins move by publishing.
- **The lifecycle-dogfooding note:** this repo is `pencils-down-dev`, and it is unchanged otherwise.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "docs(editions): add the Pro contact to the free README"
git push
```
