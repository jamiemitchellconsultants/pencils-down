#!/usr/bin/env node
// The service registry contract check a service team or registry maintainer runs in their own CI:
//   npx --yes --package=github:jamiemitchellconsultants/pencils-down#service-registry-contract-v1 pencils-down-service-registry-check description .pencils-down/services.json
//   npx --yes --package=github:jamiemitchellconsultants/pencils-down#service-registry-contract-v1 pencils-down-service-registry-check snapshot <snapshot.json>
// Exit 0: passes (warnings allowed). Exit 2: errors, listed by service id and field. Exit 1: unreadable file or wrong arguments.

import { existsSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FILE_KINDS, runRegistryCheck } from "../assets/lifecycle/scripts/feature-registry-contract.mjs";

const USAGE = "usage: pencils-down-service-registry-check <description|snapshot> <file.json>";

/**
 * @param {string[]} argv - The arguments after the program name: the kind of file, then its path.
 * @param {(line: string) => void} [out]
 * @returns {number} The exit code.
 */
export function runCheck(argv, out = console.log) {
  if (argv.length !== 2 || !FILE_KINDS.includes(argv[0])) {
    out(USAGE);
    return 1;
  }
  return runRegistryCheck(argv[0], resolve(argv[1]), out);
}

// npx runs bins through a symlink, so compare real paths.
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = runCheck(process.argv.slice(2));
}
