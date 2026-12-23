#!/usr/bin/env node
// The catalog contract check a provider runs in its own CI:
//   npx --yes --package=github:jamiemitchellconsultants/pencils-down#catalog-contract-v1 pencils-down-catalog-check <snapshot.json>
// Exit 0: passes (warnings allowed). Exit 2: errors, listed by entry id and field. Exit 1: unreadable file.

import { existsSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runCatalogCheck } from "../assets/lifecycle/scripts/feature-catalog-contract.mjs";

/**
 * @param {string[]} argv - The arguments after the program name: one snapshot path.
 * @param {(line: string) => void} [out]
 * @returns {number} The exit code.
 */
export function runCheck(argv, out = console.log) {
  if (argv.length !== 1) {
    out("usage: pencils-down-catalog-check <snapshot.json>");
    return 1;
  }
  return runCatalogCheck(resolve(argv[0]), out);
}

// npx runs bins through a symlink, so compare real paths.
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = runCheck(process.argv.slice(2));
}
