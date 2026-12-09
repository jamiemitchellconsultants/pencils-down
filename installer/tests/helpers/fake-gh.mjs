import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { main } from "../../assets/lifecycle/scripts/feature.mjs";

export function tempDir() {
  return mkdtempSync(join(tmpdir(), "feature-cli-"));
}

// A stand-in for makeGh(): returns canned data and records every write in calls.
// New issues are numbered from 100. failWith makes every method throw that message.
// prFiles maps a path to its content at the PR head; reading any other path throws, as does
// every read when readFails is set.
// ruleset is what projectRuleset() answers; branches lists the branches that exist. merged maps a
// base to its merged pull requests, openPulls a head to its open pull request, adrs a ref to its
// ADR file names, compare "base...head" to { ahead, behind }, and runs a head sha to a run id.
export function fakeGh({
  features = [],
  states = {},
  issues = {},
  pr,
  sideIssues = [],
  linkedPrs = {},
  prFiles = {},
  readFails,
  failWith,
  ruleset = { protected: true },
  branches = ["main"],
  defaultBranch = "main",
  prComments = [],
  merged = {},
  openPulls = {},
  adrs = {},
  compare = {},
  runs = {},
} = {}) {
  const calls = [];
  let nextNumber = 100;
  const guard = (fn) => (...args) => {
    if (failWith) throw new Error(failWith);
    return fn(...args);
  };
  const record = (name) => guard((...args) => {
    calls.push([name, ...args]);
  });
  return {
    calls,
    createIssue: guard((spec) => {
      calls.push(["createIssue", spec]);
      return nextNumber++;
    }),
    addSubIssue: record("addSubIssue"),
    listFeatures: guard(() => features),
    listSideIssues: guard(() => sideIssues),
    linkedPullRequests: guard((n) => linkedPrs[n] ?? []),
    viewIssue: guard((n) => issues[n] ?? { number: n, title: "", body: "", state: "open", labels: [] }),
    viewPr: guard(() => ({ deleted: [], added: [], headSha: "head", ...(pr ?? { body: "", files: [], labels: [] }) })),
    readPrFile: guard((path, sha) => {
      calls.push(["readPrFile", path, sha]);
      if (readFails) throw new Error(readFails);
      if (!Object.hasOwn(prFiles, path)) throw new Error(`no canned content for ${path}`);
      return prFiles[path];
    }),
    loadFeature: guard((n) => {
      if (!states[n]) throw new Error(`#${n} is not a feature issue: its body has no feature marker`);
      return structuredClone(states[n]);
    }),
    comment: record("comment"),
    reopen: record("reopen"),
    close: record("close"),
    addLabels: record("addLabels"),
    removeLabels: record("removeLabels"),
    editBody: record("editBody"),
    projectRuleset: guard(() => ruleset),
    branchExists: guard((name) => branches.includes(name)),
    defaultBranch: guard(() => defaultBranch),
    createBranch: record("createBranch"),
    commentBodies: guard(() => prComments),
    mergedPullsInto: guard((base) => merged[base] ?? []),
    openPullFrom: guard((head) => openPulls[head] ?? null),
    adrNames: guard((ref) => adrs[ref] ?? []),
    compare: guard((base, head) => compare[`${base}...${head}`] ?? { ahead: 0, behind: 0 }),
    rerunGate: guard((sha) => {
      calls.push(["rerunGate", sha]);
      return runs[sha] ?? null;
    }),
  };
}

export function run(argv, gh, cwd = tempDir()) {
  const lines = [];
  const code = main(argv, { gh, out: (line) => lines.push(line), cwd });
  return { code, output: lines.join("\n"), cwd };
}
