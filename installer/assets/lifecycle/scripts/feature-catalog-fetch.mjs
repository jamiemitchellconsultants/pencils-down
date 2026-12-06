// Every read the catalog consult makes: a snapshot at a path, at an https URL or in a GitHub
// release, the token for it, and the saved copy one run reads entries from. Like feature-gh.mjs,
// it takes its side effects as an `io` object so tests can replace them.

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_BYTES } from "./feature-catalog.mjs";

/** A failure whose message is safe to show the user as the reason the catalog was not consulted. */
export class ReadError extends Error {}

/**
 * Runs a command without a shell and resolves with its standard output.
 * @param {string[]} argv - The program and its arguments.
 * @param {{timeoutMs: number}} options
 * @returns {Promise<string>}
 */
export function runCommand(argv, { timeoutMs }) {
  return new Promise((resolve, reject) => {
    execFile(argv[0], argv.slice(1), { timeout: timeoutMs, shell: false, windowsHide: true, encoding: "utf8" }, (error, stdout) =>
      error ? reject(error) : resolve(stdout),
    );
  });
}

/**
 * The real side effects. Tests pass their own object with the same keys.
 * @returns {CatalogIo}
 */
export function makeCatalogIo() {
  return {
    fetch: (...args) => globalThis.fetch(...args),
    env: process.env,
    now: () => new Date(),
    tempDir: tmpdir(),
    runCommand,
    timeoutMs: 30_000,
  };
}

export const tooLarge = (bytes) => `the snapshot is too large: ${bytes} bytes, over the limit of ${MAX_BYTES} bytes`;

function readPath(cwd, path) {
  const file = join(cwd, path);
  if (!existsSync(file)) return { ok: false, reason: `the snapshot file is missing: ${path}` };
  const { size } = statSync(file);
  if (size > MAX_BYTES) return { ok: false, reason: tooLarge(size) };
  return { ok: true, text: readFileSync(file, "utf8") };
}

/**
 * Reads the configured snapshot once. Tasks 10 to 12 add url and GitHub release sources.
 * @param {CatalogConfig} config
 * @param {{cwd: string, io: CatalogIo}} options
 * @returns {Promise<{ok: true, text: string, releaseTag?: string} | {ok: false, reason: string}>}
 */
export async function readSnapshot(config, { cwd, io }) {
  const { source } = config;
  if (source.kind === "path") return readPath(cwd, source.path);
  return { ok: false, reason: `${source.kind} sources are not supported yet` };
}

/**
 * Saves the snapshot one run read, so `catalog get` uses the same revision (B46).
 * @returns {string} The saved file's path.
 */
export function saveSnapshot(text, revision, io) {
  const dir = join(io.tempDir, "pencils-down-catalog");
  mkdirSync(dir, { recursive: true });
  const safe = String(revision).replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 64);
  const hash = createHash("sha256").update(text).digest("hex").slice(0, 12);
  const file = join(dir, `${safe}-${hash}.json`);
  writeFileSync(file, text);
  return file;
}
