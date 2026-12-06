// Every read the catalog consult makes: a snapshot at a path, at an https URL or in a GitHub
// release, the token for it, and the saved copy one run reads entries from. Like feature-gh.mjs,
// it takes its side effects as an `io` object so tests can replace them.

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_BYTES } from "./feature-catalog.mjs";

export const MAX_REDIRECTS = 5;
export const USER_AGENT = "pencils-down-catalog";
export const TOKEN_COMMAND_MS = 10_000;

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

/**
 * Resolves the configured token (B5). Errors never include the command's output.
 * @param {{kind: "env", name: string} | {kind: "command", argv: string[]} | null} spec
 * @param {CatalogIo} io
 * @returns {Promise<string|null>}
 */
export async function resolveToken(spec, io) {
  if (!spec) return null;
  if (spec.kind === "env") {
    const value = io.env[spec.name];
    if (typeof value !== "string" || value.trim() === "") throw new ReadError(`the token variable ${spec.name} is not set`);
    return value.trim();
  }
  let stdout;
  try {
    stdout = await io.runCommand(spec.argv, { timeoutMs: TOKEN_COMMAND_MS });
  } catch (error) {
    const code = error?.code === undefined ? "" : ` (${error.code})`;
    throw new ReadError(`the token command ${spec.argv[0]} failed${code}`);
  }
  const value = String(stdout ?? "").trim();
  if (value === "") throw new ReadError(`the token command ${spec.argv[0]} printed no token`);
  return value;
}

function readPath(cwd, path) {
  const file = join(cwd, path);
  if (!existsSync(file)) return { ok: false, reason: `the snapshot file is missing: ${path}` };
  const { size } = statSync(file);
  if (size > MAX_BYTES) return { ok: false, reason: tooLarge(size) };
  return { ok: true, text: readFileSync(file, "utf8") };
}

function failureFor(status, what) {
  if (status === 401 || status === 403) return `${what} was refused as unauthorised (HTTP ${status})`;
  if (status === 404) return `${what} was not found (HTTP 404)`;
  return `${what} failed with HTTP ${status}`;
}

/**
 * Fetches a URL, following redirects itself so the token goes only to `tokenHost` (ADR 0004).
 * @param {string} url - An https URL.
 * @param {{headers?: object, token?: string|null, tokenHost?: string|null, io: CatalogIo, signal?: AbortSignal}} options
 * @returns {Promise<Response>} The first response that is not a redirect.
 */
export async function fetchFollowing(url, { headers = {}, token = null, tokenHost = null, io, signal }) {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const sendToken = token !== null && new URL(current).host === tokenHost;
    const response = await io.fetch(current, {
      headers: { "User-Agent": USER_AGENT, ...headers, ...(sendToken ? { Authorization: `Bearer ${token}` } : {}) },
      redirect: "manual",
      signal,
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      const next = new URL(location, current);
      if (next.protocol !== "https:") throw new ReadError(`a redirect pointed to a URL that is not https: ${next.origin}`);
      current = next.href;
      continue;
    }
    return response;
  }
  throw new ReadError(`there were too many redirects (more than ${MAX_REDIRECTS})`);
}

/**
 * Reads a response body as text, refusing more than `maxBytes` (Q3).
 * @returns {Promise<string>}
 */
export async function readBodyCapped(response, maxBytes) {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new ReadError(tooLarge(declared));
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new ReadError(tooLarge(total));
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function readUrl(url, { token, io, signal }) {
  const response = await fetchFollowing(url, { headers: { Accept: "application/json" }, token, tokenHost: new URL(url).host, io, signal });
  if (!response.ok) throw new ReadError(failureFor(response.status, "the snapshot"));
  return { text: await readBodyCapped(response, MAX_BYTES) };
}

function reasonFor(error, io) {
  if (error instanceof ReadError) return error.message;
  if (error?.name === "TimeoutError" || error?.name === "AbortError") {
    return `the read timed out after ${io.timeoutMs / 1000} seconds`;
  }
  return `the catalog host is unreachable (${error?.cause?.code ?? error?.message ?? "unknown error"})`;
}

/**
 * Reads the configured snapshot once. Task 12 adds the GitHub release source.
 * @param {CatalogConfig} config
 * @param {{cwd: string, io: CatalogIo}} options
 * @returns {Promise<{ok: true, text: string, releaseTag?: string} | {ok: false, reason: string}>}
 */
export async function readSnapshot(config, { cwd, io }) {
  const { source } = config;
  if (source.kind === "path") return readPath(cwd, source.path);
  if (source.kind !== "url") return { ok: false, reason: `${source.kind} sources are not supported yet` };
  const signal = AbortSignal.timeout(io.timeoutMs);
  try {
    const token = await resolveToken(config.token, io);
    return { ok: true, ...(await readUrl(source.url, { token, io, signal })) };
  } catch (error) {
    return { ok: false, reason: reasonFor(error, io) };
  }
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
