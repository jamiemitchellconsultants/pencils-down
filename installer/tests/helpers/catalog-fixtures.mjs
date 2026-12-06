import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { main } from "../../assets/lifecycle/scripts/feature.mjs";
import { tempDir } from "./fake-gh.mjs";

export const TODAY = "2026-12-06";

// A catalog entry that passes the contract check with no warnings. Override any field.
export function entry(overrides = {}) {
  return {
    id: "E1",
    title: "Entry one",
    summary: "One line about entry one.",
    kind: "technology",
    strength: "preferred",
    link: "https://catalog.example.test/rev-1/entries/E1",
    applicability: [],
    concerns: ["identity"],
    domain: { name: "Identity", authority: "Identity board", contact: "identity@example.test" },
    agentConsiderations: ["Prefer the managed option."],
    ...overrides,
  };
}

// A contract 1.0.0 snapshot holding the given entries. Override any top-level field.
export function snapshot(entries = [entry()], overrides = {}) {
  return {
    contractVersion: "1.0.0",
    name: "Example catalog",
    revision: "rev-1",
    contact: "catalog@example.test",
    vocabulary: { "workload-type": ["online", "batch"], hosting: ["cloud", "on-premises"] },
    entries,
    ...overrides,
  };
}

// A temp repo. `config` becomes .pencils-down/catalog.json; `files` maps paths to contents.
export function repoWith({ config, files = {} } = {}) {
  const dir = tempDir();
  const write = (path, content) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), typeof content === "string" ? content : JSON.stringify(content));
  };
  if (config !== undefined) write(".pencils-down/catalog.json", config);
  for (const [path, content] of Object.entries(files)) write(path, content);
  return dir;
}

// A stand-in for makeCatalogIo(). Every fetch is recorded in `calls`; with no `fetch` handler,
// any network call fails the test.
export function fakeIo({ fetch, env = {}, runCommand, now = new Date(`${TODAY}T12:00:00Z`), timeoutMs = 30_000 } = {}) {
  const calls = [];
  const commands = [];
  return {
    calls,
    commands,
    fetch: async (url, init) => {
      calls.push({ url, headers: { ...init.headers }, redirect: init.redirect });
      if (!fetch) throw new Error(`unexpected network call to ${url}`);
      return fetch(url, init);
    },
    env,
    now: () => now,
    tempDir: tempDir(),
    runCommand: async (argv, options) => {
      commands.push({ argv, options });
      if (!runCommand) throw new Error("unexpected command");
      return runCommand(argv, options);
    },
    timeoutMs,
  };
}

// Answers each URL from a map of URL to a function returning a Response; anything else is a 404.
export function routes(map) {
  return async (url) => (map[url] ? map[url]() : new Response("not found", { status: 404 }));
}

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
export const redirect = (location, status = 302) => new Response(null, { status, headers: { location } });

// Runs `feature.mjs catalog <argv>` and parses its JSON output when there is some.
export async function runCatalog(argv, { cwd, io }) {
  const lines = [];
  const code = await main(["catalog", ...argv], { gh: null, out: (line) => lines.push(line), cwd, io });
  const output = lines.join("\n");
  let parsed = null;
  try {
    parsed = JSON.parse(output);
  } catch {}
  return { code, output, json: parsed };
}
