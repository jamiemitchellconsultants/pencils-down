#!/usr/bin/env node
// Applies the repository baseline to a local git repository: agent steering files, Project
// Narrative, the ontology kit, the AI fingerprint protocol and (optionally) the .NET build workflow.
// Non-destructive: an existing file is kept and reported, never overwritten. The exceptions are
// the ontology kit's own scripts, which a later run brings up to the kit's version; the kit's
// workflow when the kit writes it in this run, since feature-gate runs its checks; and the PR
// template's fingerprint footer, which gets the heading the Narrative needs.
//
// Usage:
//   node init-files.mjs --target <repo> --name <ProjectName> --description "<one line>" \
//        --owner <github-handle> [--stack dotnet|none] [--narrative <checkout>] \
//        [--ontology-kit <checkout>] [--branch-strategy trunk|project] [--dry-run]
//   node init-files.mjs --target <repo> --skills-only [--branch-strategy trunk|project] [--dry-run]
//
// The feature lifecycle kit (persona skills, scripts/feature*.mjs, the feature-gate and
// feature-project workflows) is init-repo-owned: unlike the rest of the baseline it is overwritten
// on every run. The feature-gate workflow also runs the AI fingerprint and ontology checks, in one
// job, so neither gets a workflow of its own.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SKILL_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ASSETS = join(SKILL_ROOT, "assets");
const VENDOR = join(SKILL_ROOT, "vendor");
const VERSION = JSON.parse(readFileSync(join(SKILL_ROOT, "..", "package.json"), "utf8")).version;

// The edition this installer belongs to, recorded in the kit record.
let edition = "free";

const VALUE_OPTIONS = ["target", "name", "description", "owner", "stack", "narrative", "ontology-kit", "branch-strategy"];
const HELP = [
  "Sets up a git repository for Pencils Down. Existing files are kept, except the feature lifecycle's own.",
  "",
  'Full setup:       --target <repo> --name <Name> --description "<one line>" --owner <github-handle>',
  "Lifecycle only:   --target <repo> --skills-only",
  "",
  "  --target <repo>                   the git repository to set up",
  "  --name <Name>                     the project's name",
  '  --description "<one line>"        what the project does',
  "  --owner <github-handle>           the code owner",
  "  --stack dotnet|none               dotnet (the default) adds a .NET build workflow",
  "  --branch-strategy trunk|project   how features reach the default branch",
  "  --skills-only                     refresh the feature lifecycle files and nothing else",
  "  --dry-run                         print what would change, and change nothing",
  "  --narrative <checkout>            run this Project Narrative instead of the bundled copy",
  "  --ontology-kit <checkout>         run this ontology kit instead of the bundled copy",
  "  --help, -h                        print this",
];
const args = { stack: "dotnet" };
const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log(HELP.join("\n"));
  process.exit(0);
}
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--dry-run") args.dryRun = true;
  else if (arg === "--skills-only") args.skillsOnly = true;
  else if (arg.startsWith("--") && VALUE_OPTIONS.includes(arg.slice(2))) {
    const value = argv[++i];
    if (value === undefined || value.startsWith("--")) fail(`${arg} needs a value`);
    args[arg.slice(2)] = value;
  } else fail(`unknown option "${arg}"`);
}

function fail(message) {
  console.error(`init-repo: ${message}`);
  process.exit(1);
}

let targetOnly = args.skillsOnly;
for (const required of targetOnly ? ["target"] : ["target", "name", "description", "owner"]) {
  if (!args[required]) fail(`--${required} is required`);
}
if (!["dotnet", "none"].includes(args.stack)) fail('--stack must be "dotnet" or "none"');
const strategy = args["branch-strategy"];
if (strategy !== undefined && !["trunk", "project"].includes(strategy)) fail('--branch-strategy must be "trunk" or "project"');

const target = resolve(args.target);
if (!existsSync(join(target, ".git"))) fail(`${target} is not a git repository — run git init first`);

const dotnet = args.stack === "dotnet";
const values = { PROJECT_NAME: args.name, DESCRIPTION: args.description, OWNER: (args.owner ?? "").replace(/^@/, "") };

function render(text) {
  let out = text.replace(/\{\{([A-Z_]+)\}\}/g, (match, key) => {
    if (!(key in values)) fail(`no value for placeholder ${match}`);
    return values[key];
  });
  // <!-- if:dotnet --> ... <!-- endif --> blocks are kept for a .NET stack and dropped otherwise.
  out = out.replace(/<!-- if:dotnet -->\n([\s\S]*?)<!-- endif -->\n/g, (m, body) => (dotnet ? body : ""));
  return out.replace(/\n{3,}/g, "\n\n");
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function run(command, commandArgs, options = {}) {
  console.log(`  $ ${command} ${commandArgs.join(" ")}`);
  if (args.dryRun) return;
  execFileSync(command, commandArgs, { cwd: target, stdio: "inherit", ...options });
}

const report = [];
function writeIfMissing(dest, content) {
  const path = join(target, dest);
  if (existsSync(path)) {
    report.push(`kept     ${dest}`);
    return false;
  }
  if (!args.dryRun) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  report.push(`created  ${dest}`);
  return true;
}

const KIT = join(ASSETS, "lifecycle");
const SKILL_DIRS = [".claude/skills", ".agents/skills", ".kiro/skills"];

// Scripts the package needs for its own commands, such as pencils-down-catalog-check, that an
// edition's kit may leave out of a repository.
let packageOnlyScripts = ["feature-catalog-contract.mjs", "feature-registry-contract.mjs"];

// Kit files are init-repo-owned, so they are overwritten rather than kept.
const kitFiles = [];
function writeKitFile(dest, content) {
  kitFiles.push(dest.split(sep).join("/"));
  const path = join(target, dest);
  const outcome = !existsSync(path) ? "created" : readFileSync(path).equals(content) ? "kept" : "updated";
  if (outcome !== "kept" && !args.dryRun) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  report.push(`${outcome.padEnd(8)} ${dest}`);
}

const walkKit = (dir) => walk(dir).filter((file) => !relative(dir, file).split(sep).some((part) => part.startsWith(".")));

function installLifecycleKit() {
  console.log("\nFeature lifecycle kit");
  const skills = join(KIT, "skills");
  for (const file of walkKit(skills)) {
    for (const dir of SKILL_DIRS) writeKitFile(join(dir, relative(skills, file)), readFileSync(file));
  }
  const scripts = join(KIT, "scripts");
  for (const file of walkKit(scripts)) {
    if (packageOnlyScripts.includes(relative(scripts, file))) continue;
    writeKitFile(join("scripts", relative(scripts, file)), readFileSync(file));
  }
  for (const workflow of ["feature-gate.yml", "feature-project.yml"]) {
    writeKitFile(join(".github/workflows", workflow), readFileSync(join(KIT, "workflows", workflow)));
  }
  findLeftovers();
  writeKitRecord();
}

// A refresh keeps every file an earlier kit wrote that this kit does not write, and lists it once
// (ADR 0015). The names come from the repository, never from this kit.
let leftoverHeading = "These files now come with Pencils Down Pro. This refresh kept them as they are, and the skills no longer use them:";
let listsConfigs = true;
const leftovers = [];

// The files an earlier kit wrote: its record, or with none (a repository set up before the kit
// record), whatever sits in today's kit locations.
function earlierKitFiles() {
  const record = join(target, KIT_RECORD);
  if (existsSync(record)) {
    try {
      const { files } = JSON.parse(readFileSync(record, "utf8"));
      if (Array.isArray(files)) return files;
    } catch {
      // An unreadable record counts as none.
    }
  }
  const found = [];
  for (const dir of SKILL_DIRS) {
    const skills = join(target, dir);
    if (!existsSync(skills)) continue;
    for (const name of readdirSync(skills).filter((n) => n.startsWith("feature"))) {
      if (statSync(join(skills, name)).isDirectory()) found.push(...walk(join(skills, name)).map((file) => relative(target, file)));
    }
  }
  const scripts = join(target, "scripts");
  if (existsSync(scripts)) found.push(...readdirSync(scripts).filter((n) => /^feature.*\.mjs$/.test(n)).map((n) => join("scripts", n)));
  return found.map((file) => file.split(sep).join("/"));
}

// Configuration files in .pencils-down/ that no kit writes, checked with or without a record.
function configFiles() {
  const dir = join(target, ".pencils-down");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json") && !["lifecycle.json", "kit.json"].includes(name))
    .map((name) => `.pencils-down/${name}`);
}

function findLeftovers() {
  const written = new Set(kitFiles);
  const candidates = new Set([...earlierKitFiles(), ...(listsConfigs ? configFiles() : [])]);
  leftovers.push(...[...candidates].filter((file) => !written.has(file) && existsSync(join(target, file))).sort());
}

// The kit record: the edition, the version and every kit file this run wrote (ADR 0015).
const KIT_RECORD = ".pencils-down/kit.json";
function writeKitRecord() {
  const path = join(target, KIT_RECORD);
  const content = `${JSON.stringify({ edition, version: VERSION, files: [...kitFiles].sort() }, null, 2)}\n`;
  const outcome = !existsSync(path) ? "created" : readFileSync(path, "utf8") === content ? "kept" : "updated";
  if (outcome !== "kept" && !args.dryRun) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  report.push(`${outcome.padEnd(8)} ${KIT_RECORD}`);
}

// The repository's default branch strategy for new features (B16). Without the option an existing
// file is kept; with no file at all, features default to trunk.
const LIFECYCLE_CONFIG = ".pencils-down/lifecycle.json";
function writeBranchStrategy() {
  if (strategy === undefined) return;
  const path = join(target, LIFECYCLE_CONFIG);
  const content = `${JSON.stringify({ branchStrategy: strategy }, null, 2)}\n`;
  const outcome = !existsSync(path) ? "created" : readFileSync(path, "utf8") === content ? "kept" : "updated";
  if (outcome !== "kept" && !args.dryRun) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  report.push(`${outcome.padEnd(8)} ${LIFECYCLE_CONFIG} (branch strategy: ${strategy})`);
}

function printSummary() {
  console.log("\nSummary");
  for (const line of report) console.log(`  ${line}`);
  if (leftovers.length > 0) {
    console.log(`\n  ${leftoverHeading}`);
    for (const file of leftovers) console.log(`    ${file}`);
  }
  for (const line of notes) console.log(`\n  ${line}`);
}

// The checks feature-gate runs in its one job used to have workflows of their own, each a billed
// runner minute on every pull request. The kit writes its ontology workflow on every run, so one it
// wrote just now is removed, and the protocol it splices into AGENTS.md is pointed at feature-gate.
// One that was already there belongs to the repository: it is kept, and printRetiredWorkflows says
// what to do about it.
const notes = [];
const ONTOLOGY_WORKFLOW = ".github/workflows/ontology-lint.yml";
const RETIRED_WORKFLOWS = [".github/workflows/ai-fingerprint.yml", ONTOLOGY_WORKFLOW];
const KIT_ENFORCEMENT = /both run on every pull(\s+)request and every push to the default branch, via `\.github\/workflows\/ontology-lint\.yml`\./g;

function retireOntologyWorkflow(existedBefore) {
  if (existedBefore) return;
  if (!args.dryRun) rmSync(join(target, ONTOLOGY_WORKFLOW), { force: true });
  report.push(`removed  ${ONTOLOGY_WORKFLOW} (its checks run in feature-gate)`);
  const agents = join(target, "AGENTS.md");
  if (args.dryRun || !existsSync(agents)) return;
  const text = readFileSync(agents, "utf8");
  const updated = text.replace(KIT_ENFORCEMENT, "both run on every pull$1request, as steps of the `feature-gate` check (`.github/workflows/feature-gate.yml`).");
  if (updated !== text) {
    writeFileSync(agents, updated);
    report.push("updated  AGENTS.md (the ontology protocol names feature-gate)");
  } else if (text.includes(ONTOLOGY_WORKFLOW)) {
    notes.push(`AGENTS.md still names ${ONTOLOGY_WORKFLOW}, which this run removed: its ontology protocol is not worded as expected. Point it at the feature-gate check by hand.`);
  }
}

// Narrative's workflow runs its action with write access to the repository, from a tag that can move.
// One this run has just written is pointed at the commit this installer carries; one that was
// already there belongs to the repository and is kept.
const NARRATIVE_WORKFLOW = ".github/workflows/narrative.yml";
function pinNarrativeWorkflow(existedBefore) {
  if (existedBefore) return;
  const { repository, version, commit } = JSON.parse(readFileSync(join(VENDOR, "vendor.json"), "utf8")).narrative;
  const path = join(target, NARRATIVE_WORKFLOW);
  if (!args.dryRun) {
    if (!existsSync(path)) return;
    const text = readFileSync(path, "utf8");
    const pinned = text.replace(new RegExp(`(uses: ${repository})@\\S+`, "g"), `$1@${commit} # ${version}`);
    if (pinned === text) fail(`${NARRATIVE_WORKFLOW} does not run ${repository}, so it cannot be pinned`);
    writeFileSync(path, pinned);
  }
  report.push(`updated  ${NARRATIVE_WORKFLOW} (pinned to ${repository} ${version}, ${commit})`);
}

// The kit's installer keeps the scripts a repository already has. Its --force would replace them, but
// also a workflow the repository keeps, so the kit is installed into a temporary folder and only its
// scripts are compared and copied. A dry run does the same, so it reports what would change.
const ONTOLOGY_SCRIPTS = ["build-ontology.mjs", "check-ontology-terms.mjs", "ontology-config.mjs", "owl-ontology.mjs"].map((name) => join("scripts", name));

function currentOntologyScripts([command, commandArgs]) {
  const dir = mkdtempSync(join(tmpdir(), "ontology-kit-"));
  try {
    mkdirSync(join(dir, ".git"));
    execFileSync(command, [...commandArgs, "--target", dir, "--default-branch", "main"], { cwd: dir, stdio: ["ignore", "ignore", "pipe"] });
    return ONTOLOGY_SCRIPTS.filter((path) => existsSync(join(dir, path))).map((path) => ({ path, content: readFileSync(join(dir, path)) }));
  } catch (error) {
    if (!args.dryRun) throw error;
    notes.push("The ontology kit did not run, so this dry run could not compare the ontology scripts with it.");
    return [];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function refreshOntologyScripts(scripts) {
  for (const { path, content } of scripts) {
    const file = join(target, path);
    const outcome = !existsSync(file) ? "created" : readFileSync(file).equals(content) ? "kept" : "updated";
    if (outcome !== "kept" && !args.dryRun) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    }
    report.push(`${outcome.padEnd(8)} ${path.split(sep).join("/")}`);
  }
}

function printRetiredWorkflows() {
  const present = RETIRED_WORKFLOWS.filter((path) => existsSync(join(target, path)));
  if (present.length === 0) return;
  console.log("\nfeature-gate now runs these checks: delete them, then require only feature-gate (re-run pencils-down-github-settings):");
  for (const path of present) console.log(`  ${path}`);
  if (present.includes(ONTOLOGY_WORKFLOW)) console.log("  and point the ontology protocol in AGENTS.md at the feature-gate check.");
}

function printAgentsSectionIfMissing() {
  const agents = join(target, "AGENTS.md");
  if (existsSync(agents) && readFileSync(agents, "utf8").includes("## Feature lifecycle")) return;
  console.log("\nAdd this section to AGENTS.md (it is not there yet):\n");
  console.log(readFileSync(join(KIT, "agents-section.md"), "utf8"));
}

// The Narrative action reads each section until the next level-two heading, and a horizontal rule
// does not end one, so the fingerprint footer sits under a heading of its own. A template from
// before that keeps its footer and gets the heading, in place of a divider just above it.
const PR_METADATA = "## PR Metadata";
function updatePrTemplate({ addFooter }) {
  const dest = ".github/pull_request_template.md";
  const template = join(target, dest);
  if (!existsSync(template)) return;
  const text = readFileSync(template, "utf8");
  let next = text;
  let why;
  if (!/^AI-Fingerprint:/m.test(text)) {
    if (!addFooter) return;
    next = text.replace(/\n*$/, "\n") + readFileSync(join(ASSETS, "pr-template-footer.md"), "utf8");
    why = "fingerprint footer";
  } else if (!text.split("\n").some((line) => line.trimEnd() === PR_METADATA)) {
    next = text.replace(/(?:^---[ \t]*\n(?:[ \t]*\n)*)?^(?=AI-Fingerprint:)/m, `${PR_METADATA}\n\n`);
    why = "PR Metadata heading";
  }
  if (!why) report.push(`kept     ${dest} (footer already present)`);
  else {
    if (!args.dryRun) writeFileSync(template, next);
    report.push(`updated  ${dest} (${why})`);
  }
}

function printFingerprintHeadingAdvice() {
  const agents = join(target, "AGENTS.md");
  if (!existsSync(agents)) return;
  const text = readFileSync(agents, "utf8");
  if (!text.includes("AI-Fingerprint:") || text.includes(PR_METADATA)) return;
  console.log(`\nAGENTS.md's AI fingerprint protocol does not put the footer under a \`${PR_METADATA}\` heading.`);
  console.log("  Merge the protocol's footer rule from the installer's AGENTS.md template: without the heading,");
  console.log("  a pull request body that supplies its own footer puts it in the Narrative consequences.");
}

if (args.skillsOnly) {
  console.log(`init-repo: ${args.dryRun ? "planning" : "applying"} the feature lifecycle kit in ${target}`);
  installLifecycleKit();
  writeBranchStrategy();
  updatePrTemplate({ addFooter: false });
  printSummary();
  printRetiredWorkflows();
  printAgentsSectionIfMissing();
  printFingerprintHeadingAdvice();
  process.exit(0);
}

console.log(`init-repo: ${args.dryRun ? "planning" : "applying"} baseline in ${target} (stack: ${args.stack})`);

// 1. Hand-written files. AGENTS.md goes first because the ontology installer splices its protocol
//    into whichever agent file already exists, and would otherwise create one containing only that.
writeIfMissing("AGENTS.md", render(readFileSync(join(ASSETS, "AGENTS.md.tmpl"), "utf8")));
const agentsPreexisting = report[0].startsWith("kept");

for (const file of walk(join(ASSETS, "files"))) {
  let dest = relative(join(ASSETS, "files"), file);
  if (dest.endsWith(".dotnet")) {
    if (!dotnet) continue;
    dest = dest.slice(0, -".dotnet".length);
  }
  writeIfMissing(dest, render(readFileSync(file, "utf8")));
}

// 2. Project Narrative.
console.log("\nProject Narrative");
// The installer runs its own copies of both tools (ADR 0039), and another checkout only when asked.
const requestedNarrative = args.narrative ?? process.env.NARRATIVE_REPO;
const narrativeCli = join(requestedNarrative ? resolve(requestedNarrative) : join(VENDOR, "narrative"), "bin", "narrative.mjs");
if (!existsSync(narrativeCli)) fail(`Project Narrative not found at ${resolve(requestedNarrative)} — pass --narrative <checkout>`);
const narrative = (sub) => run("node", [narrativeCli, sub]);
const narrativeWorkflowExisted = existsSync(join(target, NARRATIVE_WORKFLOW));
narrative("install");
if (!requestedNarrative) pinNarrativeWorkflow(narrativeWorkflowExisted);

const narrativeConfig = join(target, ".project-narrative.json");
if (!args.dryRun && existsSync(narrativeConfig)) {
  const config = JSON.parse(readFileSync(narrativeConfig, "utf8"));
  if (config.title === "Project Narrative") {
    config.title = `${args.name} — Project Narrative`;
    writeFileSync(narrativeConfig, `${JSON.stringify(config, null, 2)}\n`);
    narrative("compile");
  }
}
narrative("check");

// 3. The PR template the Narrative installer writes needs the fingerprint footer.
updatePrTemplate({ addFooter: true });

// 4. Ontology kit.
console.log("\nOntology kit");
const requestedKit = args["ontology-kit"] ?? process.env.ONTOLOGY_KIT_REPO;
const kitInstaller = join(requestedKit ? resolve(requestedKit) : join(VENDOR, "ontology-kit"), "bin", "install-ontology.mjs");
if (!existsSync(kitInstaller)) fail(`ontology kit not found at ${resolve(requestedKit)} — pass --ontology-kit <checkout>`);
const ontologyWorkflowExisted = existsSync(join(target, ONTOLOGY_WORKFLOW));
const ontologyKit = ["node", [kitInstaller]];
// The kit's configuration file is what tells its scripts from others of the same name.
const ontologyScripts = existsSync(join(target, "ontology.config.json")) ? currentOntologyScripts(ontologyKit) : [];
run(ontologyKit[0], [...ontologyKit[1], "--target", target, "--project-name", args.name, "--default-branch", "main"]);
refreshOntologyScripts(ontologyScripts);
run("node", ["scripts/build-ontology.mjs"]);
retireOntologyWorkflow(ontologyWorkflowExisted);

installLifecycleKit();
writeBranchStrategy();
printSummary();
printRetiredWorkflows();
if (agentsPreexisting) {
  console.log("\n  AGENTS.md already existed: it was kept, so merge the missing sections from");
  console.log(`  ${join(ASSETS, "AGENTS.md.tmpl")} by hand (the ontology protocol was spliced in).`);
}
printFingerprintHeadingAdvice();
console.log("\nNext: replace the placeholder Example* rows in docs/ontology.ttl, rebuild, then run the checks.");
