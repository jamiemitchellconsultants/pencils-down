#!/usr/bin/env node
// Runs the integration-branches acceptance walkthroughs and prints only the misses.
//
//   Local build:  node installer/tests/acceptance/integration-branches/run.mjs
//   Deployed:     node installer/tests/acceptance/integration-branches/run.mjs --world github \
//                   --repo <owner/name> --clone <path of its clone> [--only W1,W2] [--report <file>]
//
// The deployed world needs a repository set up by init-repo at the installer pin, with its
// settings applied, and a signed-in gh with admin rights on it. It creates issues, branches and
// pull requests there, so use a disposable repository.

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { githubWorld } from "./github-world.mjs";
import { memoryWorld } from "./memory-world.mjs";
import { runWalkthroughs } from "./scenario.mjs";

export const PIN = "8f5c0cbd2f6ed12da2610931b7c82d299a0b3504";
const PACKAGE = `--package=github:jamiemitchellconsultants/pencils-down#${PIN}`;

function options(argv) {
  const opts = { world: "memory" };
  for (let i = 0; i < argv.length; i += 2) opts[argv[i].replace(/^--/, "")] = argv[i + 1];
  return opts;
}

export async function acceptance(argv, out = console.log) {
  const opts = options(argv);
  const real = opts.world === "github";
  const w = real ? githubWorld({ repo: opts.repo, clone: resolve(opts.clone), log: (l) => out(`  … ${l}`) }) : await memoryWorld();
  out(`Integration branches acceptance: ${w.name}`);
  const result = await runWalkthroughs({
    w,
    out,
    only: opts.only?.split(","),
    owner: real ? opts.repo.split("/")[0] : "acceptance",
    installer: ["npx", "--yes", PACKAGE, "pencils-down-init"],
    settings: ["npx", "--yes", PACKAGE, "pencils-down-github-settings", "--repo", opts.repo, "--stack", "none"],
  });
  const failed = result.report.filter((r) => r.verdict !== "PASS");
  out(failed.length === 0 ? `PASS (${result.report.length} walkthroughs)` : `FAIL (${failed.map((r) => r.id).join(", ")})`);
  if (opts.report) writeFileSync(opts.report, `${JSON.stringify(result, null, 2)}\n`);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { report } = await acceptance(process.argv.slice(2));
  process.exitCode = report.every((r) => r.verdict === "PASS") ? 0 : 2;
}
