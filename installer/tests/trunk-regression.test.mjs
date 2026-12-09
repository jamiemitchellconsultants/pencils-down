import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SCENARIOS, runScenario } from "./helpers/trunk-scenarios.mjs";

const GOLDEN = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fixtures/trunk-golden.json"), "utf8"));

test("the golden file covers every trunk scenario", () => {
  assert.deepEqual(Object.keys(GOLDEN).sort(), Object.keys(SCENARIOS).sort());
});

for (const [name, scenario] of Object.entries(SCENARIOS)) {
  test(`trunk ${name} is unchanged`, () => {
    assert.deepEqual(runScenario(scenario), GOLDEN[name]);
  });
}
