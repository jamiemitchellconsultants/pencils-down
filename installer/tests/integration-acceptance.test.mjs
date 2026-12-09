// Integration branches acceptance, walkthroughs W1 to W11
// (docs/features/integration-branches/05-acceptance.md). The scenario is in
// installer/tests/acceptance/integration-branches/: one project feature end to end beside a trunk
// feature, then moving and landing.
//
//   Local build (default, CI): an in-memory GitHub behind this working tree's kit; no network.
//   Deployed: INTEGRATION_ACCEPTANCE=deployed with ACCEPTANCE_REPO=<owner/name> and
//   ACCEPTANCE_CLONE=<path> runs it against a disposable repository set up by init-repo at the
//   installer pin. It creates issues, branches and pull requests there and takes about an hour.

import { test } from "node:test";
import assert from "node:assert/strict";
import { githubWorld } from "./acceptance/integration-branches/github-world.mjs";
import { memoryWorld } from "./acceptance/integration-branches/memory-world.mjs";
import { PIN } from "./acceptance/integration-branches/run.mjs";
import { runWalkthroughs } from "./acceptance/integration-branches/scenario.mjs";

const DEPLOYED = process.env.INTEGRATION_ACCEPTANCE === "deployed";
const REPO = process.env.ACCEPTANCE_REPO;
const PACKAGE = `--package=github:jamiemitchellconsultants/pencils-down#${PIN}`;

test(`integration branches acceptance (${DEPLOYED ? "deployed" : "local build"})`, { timeout: DEPLOYED ? 3 * 60 * 60 * 1000 : 120_000 }, async (t) => {
  const w = DEPLOYED ? githubWorld({ repo: REPO, clone: process.env.ACCEPTANCE_CLONE }) : await memoryWorld();
  const lines = [];
  const { report } = await runWalkthroughs({
    w,
    out: (line) => lines.push(line),
    owner: DEPLOYED ? REPO.split("/")[0] : "acceptance",
    installer: ["npx", "--yes", PACKAGE, "pencils-down-init"],
    settings: ["npx", "--yes", PACKAGE, "pencils-down-github-settings", "--repo", REPO, "--stack", "none"],
  });
  assert.equal(report.length, 11, lines.join("\n"));
  for (const wt of report) {
    await t.test(`${wt.id} (${wt.ids.join(", ")})`, () => {
      const misses = wt.results.filter((r) => !r.ok).map((r) => `step ${r.step}: ${r.what}\n  got: ${r.detail}`);
      assert.equal(wt.error, null, wt.error ?? "");
      assert.deepEqual(misses, []);
    });
  }
});
