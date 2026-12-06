// The catalog consult's rules, with no I/O: the repo's catalog config, the snapshot schema and
// contract check, applicability matching, and the result `feature.mjs catalog consult` prints.
// Reading a snapshot from disk or the network is in feature-catalog-fetch.mjs.

export const CONFIG_PATH = ".pencils-down/catalog.json";
export const STRENGTHS = ["required", "preferred", "permitted", "discouraged", "prohibited"];
export const STATUSES = ["proposed", "active", "retired"];
export const CONCERNS = [
  "identity",
  "storage",
  "messaging",
  "scheduling",
  "integration",
  "mobile",
  "access",
  "scaling",
  "availability",
  "backup",
  "security",
  "other",
];
export const SUPPORTED_MAJOR = 1;
export const MAX_ENTRIES = 1000;
export const MAX_BYTES = 5 * 1024 * 1024;
export const DEFAULT_API = "https://api.github.com";

const CONFIG_KEYS = ["source", "token", "context"];

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const nonEmpty = (value) => typeof value === "string" && value.trim() !== "";
const fail = (reason) => ({ ok: false, reason });

function isHttps(value) {
  if (!nonEmpty(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.host !== "";
  } catch {
    return false;
  }
}

/**
 * Parses and validates the text of `.pencils-down/catalog.json`.
 * @param {string} text - The file's text.
 * @returns {{ok: true, config: CatalogConfig, ignoredKeys: string[]} | {ok: false, reason: string}}
 */
export function parseConfig(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return fail(`it is not valid JSON (${error.message})`);
  }
  if (!isObject(raw)) return fail("it must be a JSON object");
  if (raw.source === undefined) return fail("it has no source");
  const source = parseSource(raw.source);
  if (typeof source === "string") return fail(source);
  const token = raw.token === undefined ? null : parseToken(raw.token);
  if (typeof token === "string") return fail(token);
  const context = raw.context === undefined ? {} : parseContext(raw.context);
  if (typeof context === "string") return fail(context);
  const ignoredKeys = Object.keys(raw).filter((key) => !CONFIG_KEYS.includes(key)).sort();
  return { ok: true, config: { source, token, context }, ignoredKeys };
}

function parseSource(source) {
  if (!isObject(source)) return "source must be an object with path, url or githubRelease";
  const kinds = ["path", "url", "githubRelease"].filter((kind) => Object.hasOwn(source, kind));
  if (kinds.length !== 1) return "source must have exactly one of path, url or githubRelease";
  const [kind] = kinds;
  if (kind === "path") {
    const path = source.path;
    if (!nonEmpty(path)) return "source.path must be a non-empty string";
    const escapes = path.split(/[\\/]/).includes("..");
    if (path.startsWith("/") || path.startsWith("\\") || /^[A-Za-z]:/.test(path) || escapes) {
      return `source.path must be relative to the repo root and stay inside it: ${path}`;
    }
    return { kind, path };
  }
  if (kind === "url") {
    if (!isHttps(source.url)) return `source.url must be an https URL: ${source.url}`;
    return { kind, url: source.url };
  }
  const release = source.githubRelease;
  if (!isObject(release)) return "source.githubRelease must be an object";
  if (!nonEmpty(release.repo) || !/^[^/\s]+\/[^/\s]+$/.test(release.repo)) {
    return "source.githubRelease.repo must be owner/name";
  }
  if (!nonEmpty(release.asset)) return "source.githubRelease.asset must be a non-empty string";
  if (release.release !== undefined && !nonEmpty(release.release)) {
    return 'source.githubRelease.release must be "latest" or a tag';
  }
  const api = release.api ?? DEFAULT_API;
  if (!isHttps(api)) return `source.githubRelease.api must be an https URL: ${api}`;
  return { kind, repo: release.repo, asset: release.asset, release: release.release ?? "latest", api: api.replace(/\/+$/, "") };
}

function parseToken(token) {
  if (!isObject(token)) return "token must be an object with env or command";
  const kinds = ["env", "command"].filter((kind) => Object.hasOwn(token, kind));
  if (kinds.length !== 1) return "token must have exactly one of env or command";
  if (kinds[0] === "env") {
    return nonEmpty(token.env) ? { kind: "env", name: token.env } : "token.env must name an environment variable";
  }
  const argv = token.command;
  if (!Array.isArray(argv) || argv.length === 0 || !argv.every(nonEmpty)) {
    return "token.command must be a non-empty array of strings";
  }
  return { kind: "command", argv };
}

function parseContext(context) {
  if (!isObject(context)) return "context must be an object of dimension to value or list of values";
  const out = {};
  for (const [dimension, value] of Object.entries(context)) {
    const values = Array.isArray(value) ? value : [value];
    if (values.length === 0 || !values.every(nonEmpty)) {
      return `context.${dimension} must be a string or a non-empty list of strings`;
    }
    out[dimension] = values;
  }
  return out;
}

/**
 * Splits an applicability tag `dimension:value` at its first colon.
 * @param {string} tag
 * @returns {{dimension: string, value: string}}
 */
export function parseTag(tag) {
  const at = tag.indexOf(":");
  return { dimension: tag.slice(0, at), value: tag.slice(at + 1) };
}

/**
 * Decides whether an entry applies to a repo context (B10, B11, B48).
 * @param {object} entry - A catalog entry with `applicability` tags.
 * @param {Object<string, string[]>} context - The repo context, each dimension a list of values.
 * @returns {{applies: boolean, unconfirmed: string[], partial: {dimension: string, matched: string[]}[]}}
 */
export function matchEntry(entry, context) {
  const wanted = new Map();
  for (const tag of entry.applicability ?? []) {
    const { dimension, value } = parseTag(tag);
    if (!wanted.has(dimension)) wanted.set(dimension, new Set());
    wanted.get(dimension).add(value);
  }
  const unconfirmed = [];
  const partial = [];
  for (const dimension of [...wanted.keys()].sort()) {
    const repoValues = context[dimension];
    if (!repoValues) {
      unconfirmed.push(dimension);
      continue;
    }
    const matched = repoValues.filter((value) => wanted.get(dimension).has(value));
    if (matched.length === 0) return { applies: false, unconfirmed: [], partial: [] };
    if (matched.length < repoValues.length) partial.push({ dimension, matched });
  }
  return { applies: true, unconfirmed, partial };
}

/**
 * Tells whether an entry guides the architect (B12). Task 20 adds the sunset date.
 * @param {object} entry
 * @param {string} today - Today's date as YYYY-MM-DD (UTC).
 * @returns {boolean}
 */
export function isActive(entry, today) {
  return (entry.status ?? "active") === "active";
}

/** Orders entries strongest first, then by id (Q5). */
export function compareEntries(a, b) {
  const byStrength = STRENGTHS.indexOf(a.strength) - STRENGTHS.indexOf(b.strength);
  if (byStrength !== 0) return byStrength;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
