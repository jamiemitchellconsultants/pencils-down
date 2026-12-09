import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderParentBody, renderSubIssueBody } from "../../assets/lifecycle/scripts/feature-lib.mjs";
import { fullState } from "./fixtures.mjs";
import { fakeGh, run, tempDir } from "./fake-gh.mjs";

// Wraps a fake gh so every method call, reads included, is recorded in order (Q1).
function recording(gh) {
  const log = [];
  const wrapped = {};
  for (const [name, value] of Object.entries(gh)) {
    wrapped[name] = typeof value === "function"
      ? (...args) => {
          log.push([name, ...args]);
          return value(...args);
        }
      : value;
  }
  return { gh: wrapped, log };
}

const trunkParent = { number: 1, title: "Feature: Demo", body: renderParentBody({ name: "Demo", slug: "demo", mode: "full" }) };
const sub = (phaseId) => ({ number: 0, title: "", body: renderSubIssueBody({ phaseId, parentNumber: 1 }), state: "open", labels: [] });
const architecture = "---\nfeature: 1\nslug: demo\nphase: architect\nsources: [02-behaviours.md]\n---\n";

// Each scenario is a trunk feature command, as it ran before integration branches existed.
export const SCENARIOS = {
  "start full": { argv: ["start", "--name", "Demo", "--owner", "jamie"], gh: {} },
  "start lite": { argv: ["start", "--name", "Small Fix", "--lite"], gh: {} },
  "status list": { argv: ["status"], gh: { features: [trunkParent] } },
  "status current": {
    argv: ["status", "--feature", "1"],
    gh: { states: { 1: fullState(["po"]) }, linkedPrs: { 11: [{ number: 7, state: "open" }] } },
  },
  "status done": { argv: ["status", "--feature", "1"], gh: { states: { 1: fullState(["po", "analyst", "architect", "dev-plan", "dev-build", "user"]) } } },
  "gate closed": { argv: ["gate", "--feature", "1", "--phase", "architect"], gh: { states: { 1: fullState(["po"]) } } },
  "gate open": { argv: ["gate", "--feature", "1", "--phase", "analyst"], gh: { states: { 1: fullState(["po"]) } } },
  tick: {
    argv: ["tick", "--feature", "1", "--phase", "analyst", "--text", "each behaviour is a Given/When/Then scenario"],
    gh: { states: { 1: fullState(["po"]) } },
  },
  handoff: { argv: ["handoff", "--feature", "1", "--body-file", "body.md"], gh: {}, files: { "body.md": "handoff text" } },
  pushback: {
    argv: ["pushback", "--feature", "1", "--from", "architect", "--to", "analyst", "--body-file", "body.md"],
    gh: { states: { 1: fullState(["po", "analyst"]) } },
    files: { "body.md": "pushback text" },
  },
  "clear-pushback": { argv: ["clear-pushback", "--feature", "1", "--phase", "analyst"], gh: { states: { 1: fullState(["po"]) } } },
  "gate-pr not a phase": { argv: ["gate-pr", "--pr", "9"], gh: { pr: { body: "See #3", files: ["README.md"], labels: [] } } },
  "gate-pr open": {
    argv: ["gate-pr", "--pr", "9"],
    gh: {
      pr: { body: "Closes #12", files: ["docs/features/demo/03-architecture.md"], labels: [], head: "feature/demo/architect" },
      issues: { 12: sub("architect") },
      features: [trunkParent],
      states: { 1: fullState(["po", "analyst"]) },
      prFiles: { "docs/features/demo/03-architecture.md": architecture },
    },
  },
  "gate-pr closed": {
    argv: ["gate-pr", "--pr", "9"],
    gh: { pr: { body: "Closes #12", files: [], labels: [], head: "feature/demo/architect" }, issues: { 12: sub("architect") }, states: { 1: fullState(["po"]) } },
  },
};

export function runScenario({ argv, gh: options, files = {} }) {
  const cwd = tempDir();
  for (const [name, text] of Object.entries(files)) writeFileSync(join(cwd, name), text);
  const { gh, log } = recording(fakeGh(options));
  const { code, output } = run(argv, gh, cwd);
  return { code, output, calls: JSON.parse(JSON.stringify(log)) };
}

export function runAll() {
  return Object.fromEntries(Object.entries(SCENARIOS).map(([name, scenario]) => [name, runScenario(scenario)]));
}
