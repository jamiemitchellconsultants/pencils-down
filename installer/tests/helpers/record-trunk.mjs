// Records how trunk features behave today, into fixtures/trunk-golden.json. Run it once, before
// any integration-branches change, and never again: the golden file is the "before" of Q1.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runAll } from "./trunk-scenarios.mjs";

const file = join(dirname(fileURLToPath(import.meta.url)), "../fixtures/trunk-golden.json");
writeFileSync(file, `${JSON.stringify(runAll(), null, 2)}\n`);
console.log(`wrote ${file}`);
