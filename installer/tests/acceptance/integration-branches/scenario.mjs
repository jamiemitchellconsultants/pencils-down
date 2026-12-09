// Acceptance scenario for feature #88, integration branches (docs/features/integration-branches/
// 05-acceptance.md). One project feature (alpha) runs end to end beside a trunk feature (bravo),
// and three more features (charlie, echo, foxtrot) exercise moving. The walkthroughs share one
// repository and run in order. Each step compares what happened with the expected result and
// reports only misses; timings for Q2 and Q4 are collected as it goes.
//
// The same scenario runs in two worlds: memory-world.mjs (the local build) and github-world.mjs
// (the deployed environment). Steps that only GitHub can show are skipped in memory, and say so.

import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const FIVE_MINUTES = 300;
const NARRATIVE = "## Narrative Context\n\nAcceptance test phase.\n\n## Narrative Decision\n\nRecord the test decision.\n\n## Narrative Consequences\n\nNone beyond the test repository.\n";
const CRITERIA = {
  po: ["the problem is stated in user terms", "the target users are named", "outcomes and success measures are listed", "scope and out-of-scope are explicit", "research findings are summarised with sources"],
  analyst: ["every outcome is covered by at least one behaviour", "each behaviour is a Given/When/Then scenario", "no uncertainty is left unresolved (each one is either decided or explicitly deferred as out of scope)", "new domain terms are added to the target repo's ontology"],
  architect: ["components are listed with their responsibilities", "every behaviour is served by at least one component", "deployment and runtime are described", "each significant decision has an ADR, linked from the Narrative sections"],
  "dev-plan": ["a superpowers plan exists", "the plan opens with its increments, and every behaviour id belongs to exactly one increment", "the detailed implementation plan exists, following the target repo's convention"],
  "dev-build": ["every task in the detailed plan is executed and committed", "each increment ended with green CI, a handoff and a stop before the next began", "tests pass"],
};
const SOURCES = { analyst: "01-vision.md", architect: "01-vision.md, 02-behaviours.md", user: "01-vision.md, 02-behaviours.md, 03-architecture.md" };

const artefact = (feature, slug, phase, title, extra = "") =>
  `---\nfeature: ${feature}\nslug: ${slug}\nphase: ${phase}\n${SOURCES[phase] ? `sources: [${SOURCES[phase]}]\n` : ""}---\n\n# ${title}\n\nTest artefact for the integration-branches acceptance run.${extra}\n`;

export function scenario({ w, date = "20261209", owner = "acceptance", installer, settings, out = () => {} }) {
  const ctx = { timings: [], notes: [] };
  const tmp = mkdtempSync(join(tmpdir(), "ib-scenario-"));
  const bodyFile = (name, text) => {
    const file = join(tmp, name);
    writeFileSync(file, text);
    return file;
  };

  let results;
  const expect = (step, what, ok, detail = "") => {
    results.push({ step, what, ok: Boolean(ok), detail: ok ? "" : String(detail).slice(0, 1500) });
  };
  const skip = (step, what, why) => results.push({ step, what, ok: true, skipped: why });
  const note = (text) => {
    ctx.notes.push(text);
    out(`  note: ${text}`);
  };
  const timing = (id, what, s) => {
    ctx.timings.push({ id, what, seconds: s });
    out(`  timing ${id}: ${what}: ${s === null ? "not observed" : `${s} s`}`);
  };

  const run = (...argv) => w.feature(argv);
  const subOf = async (feature, phase) => (await w.subIssues(feature)).find((s) => s.phaseId === phase);
  const tickAll = async (feature, phase) => {
    for (const text of CRITERIA[phase]) {
      const r = await run("tick", "--feature", String(feature), "--phase", phase, "--text", text);
      if (r.code !== 0) throw new Error(`tick ${phase} failed: ${r.out}`);
    }
  };
  const phasePr = async ({ feature, slug, phase, base, head, files, narrative = false, closes }) => {
    const sub = closes ?? (await subOf(feature, phase)).number;
    return w.openPr({
      head: head ?? `feature/${slug}/${phase}`,
      base,
      files,
      title: `${slug}: ${phase}`,
      labels: narrative ? ["narrative-required"] : [],
      body: `Closes #${sub}\n\n${narrative ? NARRATIVE : ""}`,
    });
  };
  // Opens, gates, merges and waits for the record of one phase pull request into its base.
  const phaseThrough = async (step, { feature, slug, phase, base, files, narrative, timingId }) => {
    const sub = (await subOf(feature, phase)).number;
    const pr = await phasePr({ feature, slug, phase, base, files, narrative });
    const gate = await w.gate(pr);
    expect(`${step}a`, `the ${phase} pull request #${pr} passes feature-gate`, gate.ok, gate.text);
    const { mergedAt } = await w.merge(pr);
    const closed = await w.waitClosed(sub, mergedAt);
    expect(`${step}b`, `#${pr}'s merge into ${base} closes the ${phase} sub-issue #${sub}`, closed.closed, JSON.stringify(closed));
    if (timingId) {
      timing(timingId, `${slug} ${phase}: merge to sub-issue closed`, closed.seconds);
      expect(`${step}c`, `the ${phase} sub-issue closes within 5 minutes of the merge`, closed.seconds !== null && closed.seconds <= FIVE_MINUTES, closed.seconds);
    }
    return { pr, sub, mergedAt };
  };

  const state = {};

  const walkthroughs = [
    {
      id: "W1",
      title: "Settings and the repository default",
      ids: ["B16", "B31", "B32", "B33", "Q6"],
      async run() {
        let ruleset;
        let protection;
        if (w.real) {
          const sets = (await w.rulesets()).filter((r) => r.name === "pencils-down project branches");
          expect(1, "exactly one ruleset named pencils-down project branches", sets.length === 1, JSON.stringify(sets));
          ruleset = await w.ruleset(sets[0].id);
          const p = await w.protection("main");
          protection = {
            approvals: p.required_pull_request_reviews.required_approving_review_count,
            codeOwners: p.required_pull_request_reviews.require_code_owner_reviews,
            checks: [...p.required_status_checks.contexts].sort(),
            forcePush: p.allow_force_pushes.enabled,
            deletion: p.allow_deletions.enabled,
          };
          const before = sets[0].updated_at;
          const dry = spawnSync(settings[0], [...settings.slice(1), "--dry-run"], { encoding: "utf8" });
          const after = (await w.rulesets()).filter((r) => r.name === "pencils-down project branches");
          expect(3, "--dry-run prints the ruleset and changes nothing", dry.stdout.includes("project-branch ruleset: dry run") && after.length === 1 && after[0].updated_at === before, dry.stdout.slice(-400));
          const again = spawnSync(settings[0], settings.slice(1), { encoding: "utf8" });
          const once = (await w.rulesets()).filter((r) => r.name === "pencils-down project branches");
          expect(3, "a second run updates the one ruleset and creates no other", again.stdout.includes("project-branch ruleset: applied") && once.length === 1 && once[0].id === sets[0].id, again.stdout.slice(-400));
        } else {
          const dry = spawnSync("bash", [join(ROOT, "installer/scripts/apply-github-settings.sh"), "--repo", "o/r", "--stack", "none", "--dry-run"], { encoding: "utf8" });
          const blocks = dry.stdout.match(/^\{\n[\s\S]*?\n\}$/gm).map((b) => JSON.parse(b));
          const p = blocks[0];
          ruleset = blocks[1];
          protection = {
            approvals: p.required_pull_request_reviews.required_approving_review_count,
            codeOwners: p.required_pull_request_reviews.require_code_owner_reviews,
            checks: [...p.required_status_checks.contexts].sort(),
            forcePush: p.allow_force_pushes,
            deletion: p.allow_deletions,
          };
          expect(1, "the settings step would create one ruleset named pencils-down project branches", ruleset.name === "pencils-down project branches", ruleset.name);
          expect(3, "--dry-run prints the ruleset, says it would create or update it by name, and changes nothing", dry.stdout.includes("project-branch ruleset: dry run") && dry.stdout.includes('update the one named "pencils-down project branches"'), dry.stdout.slice(-400));
        }
        const rule = (type) => ruleset.rules.find((r) => r.type === type);
        const pr = rule("pull_request")?.parameters;
        const checks = (rule("required_status_checks")?.parameters.required_status_checks ?? []).map((c) => c.context).sort();
        expect(1, "the ruleset covers refs/heads/project/* and is active", ruleset.enforcement === "active" && ruleset.conditions.ref_name.include.includes("refs/heads/project/*"), JSON.stringify(ruleset.conditions));
        expect(1, "it requires a pull request with one code-owner approval", pr?.required_approving_review_count === 1 && pr?.require_code_owner_review === true, JSON.stringify(pr));
        expect(1, "it requires the ai-fingerprint and feature-gate checks", JSON.stringify(checks) === '["ai-fingerprint","feature-gate"]', JSON.stringify(checks));
        expect(1, "it refuses force-pushes and deletion, with repository admins as the bypass", rule("non_fast_forward") && rule("deletion") && ruleset.bypass_actors?.[0]?.actor_id === 5 && ruleset.bypass_actors[0].actor_type === "RepositoryRole", JSON.stringify(ruleset.bypass_actors));
        expect(2, "Q6: the default branch's protection has the same approval, code-owner, check, force-push and deletion rules",
          protection.approvals === pr?.required_approving_review_count && protection.codeOwners === pr?.require_code_owner_review && JSON.stringify(protection.checks) === JSON.stringify(checks) && protection.forcePush === false && protection.deletion === false,
          JSON.stringify(protection));

        const set = await w.setRepositoryDefault("project", installer);
        const file = await w.repositoryDefaultFile();
        expect(4, "init-repo --branch-strategy project records the default in .pencils-down/lifecycle.json", set.code === 0 && JSON.parse(file ?? "{}").branchStrategy === "project", `${set.out ?? ""} ${file}`);
        const again = await w.setRepositoryDefault(undefined, installer);
        const kept = await w.repositoryDefaultFile();
        expect(4, "running init-repo again without a choice keeps the recorded default", again.code === 0 && JSON.parse(kept ?? "{}").branchStrategy === "project", `${again.out ?? ""} ${kept}`);
        if (w.real) {
          const pr = await w.commitRepositoryDefault();
          const gate = await w.gate(pr);
          expect(4, "the pull request that records it is not a phase pull request", gate.ok && /not a phase PR/.test(gate.text), gate.text);
          await w.merge(pr);
        }
      },
    },

    {
      id: "W2",
      title: "Starting a project feature",
      ids: ["B1", "B2", "B15", "B21", "B32", "B34"],
      async run() {
        const r = await run("start", "--name", "Alpha", "--owner", owner);
        const n = Number(r.out.match(/started feature #(\d+) \(full mode\)/)?.[1]);
        state.alpha = n;
        expect(1, "start with no option uses the repository default and creates project/alpha from main", r.code === 0 && /created branch project\/alpha from main/.test(r.out) && /every phase pull request targets project\/alpha/.test(r.out), r.out);
        expect(1, "project/alpha exists on GitHub", await w.branchExists("project/alpha"));
        const parent = await w.issue(n);
        expect(1, "the parent issue records the base", /<!-- feature: slug=alpha mode=full base=project\/alpha -->/.test(parent.body), parent.body.slice(0, 200));
        expect(1, "one sub-issue per phase", (await w.subIssues(n)).length === 6);
        const s = await run("status", "--feature", String(n));
        expect(2, "status shows the strategy, the branch and the first phase", /branch strategy: project, on project\/alpha/.test(s.out) && /project\/alpha is up to date with main/.test(s.out) && /current phase: \[PO\] Vision/.test(s.out), s.out);

        await w.createBranch("project/beta", "main");
        const count = await w.featureCount();
        const beta = await run("start", "--name", "Beta", "--project", "--owner", owner);
        expect(3, "start refuses a branch that already exists, naming it", beta.code === 1 && /branch project\/beta already exists; nothing created/.test(beta.out), beta.out);
        expect(3, "and creates no issue", (await w.featureCount()) === count);

        const gamma = await run("start", "--name", "Gamma", "--lite", "--project", "--owner", owner);
        expect(4, "start refuses a lite feature on a project branch", gamma.code === 1 && /lite features run on trunk/.test(gamma.out), gamma.out);
        expect(4, "and creates no issue", (await w.featureCount()) === count);

        await w.setRuleset(false);
        const delta = await run("start", "--name", "Delta", "--project", "--owner", owner);
        await w.setRuleset(true);
        expect(5, "start refuses where project branches cannot be protected, saying why and offering trunk", delta.code === 1 && /project branches cannot be protected here: .*not active/.test(delta.out) && /run start again with --trunk/.test(delta.out), delta.out);
        expect(5, "and creates no branch and no issue", !(await w.branchExists("project/delta")) && (await w.featureCount()) === count);

        if (w.real) {
          const push = await w.directPush("project/beta");
          expect(6, "a direct push to a project branch is reported as bypassing its rules", /Bypassed rule violations/i.test(push.out), push.out);
          const rules = await w.branchRules("project/beta");
          expect(6, "GitHub applies the pull request, status check, force-push and deletion rules to it", ["pull_request", "required_status_checks", "non_fast_forward", "deletion"].every((t) => rules.includes(t)), rules.join(", "));
        } else {
          skip(6, "GitHub enforces the ruleset", "deployed only");
        }
      },
    },

    {
      id: "W3",
      title: "A trunk feature beside it",
      ids: ["B14", "B15", "B17"],
      async run() {
        const r = await run("start", "--name", "Bravo", "--trunk", "--owner", owner);
        const n = Number(r.out.match(/started feature #(\d+)/)?.[1]);
        state.bravo = n;
        expect(1, "start --trunk creates no branch and names no strategy", r.code === 0 && !/created branch/.test(r.out) && !/branch strategy/.test(r.out), r.out);
        expect(1, "project/bravo does not exist", !(await w.branchExists("project/bravo")));
        expect(1, "the parent marker has no base", /<!-- feature: slug=bravo mode=full -->/.test((await w.issue(n)).body));
        const s = await run("status", "--feature", String(n));
        expect(2, "status shows no strategy line", !/branch strategy/.test(s.out) && /current phase: \[PO\] Vision/.test(s.out), s.out);
        const po = (await subOf(n, "po")).number;
        const pr = await phasePr({ feature: n, slug: "bravo", phase: "po", base: "main", files: { "docs/features/bravo/01-vision.md": artefact(n, "bravo", "po", "Bravo vision") } });
        const gate = await w.gate(pr);
        expect(3, "bravo's PO pull request into main passes feature-gate", gate.ok && /gate open for \[PO\] Vision/.test(gate.text), gate.text);
        const { mergedAt } = await w.merge(pr);
        const closed = await w.waitClosed(po, mergedAt);
        expect(3, "GitHub closes bravo's PO sub-issue", closed.closed);
        expect(3, "alpha's PO sub-issue is still open", (await subOf(state.alpha, "po")).state === "open");
        await tickAll(n, "po");
      },
    },

    {
      id: "W4",
      title: "Phases merge into the project branch",
      ids: ["B3", "B4", "B5", "B7", "B8", "B11", "B12", "B13", "Q2"],
      async run() {
        const n = state.alpha;
        const vision = { "docs/features/alpha/01-vision.md": artefact(n, "alpha", "po", "Alpha vision") };
        const wrong = await phasePr({ feature: n, slug: "alpha", phase: "po", base: "main", head: "feature/alpha/po-wrong-base", files: vision });
        const wg = await w.gate(wrong);
        expect(1, "a phase pull request into main fails feature-gate, naming the expected base", !wg.ok && /targets main, but the feature runs on project\/alpha\. Change its base to project\/alpha\./.test(wg.text), wg.text);
        await w.closePr(wrong);

        const status = await run("status", "--feature", String(n));
        const base = status.out.match(/branch strategy: project, on (\S+)/)?.[1];
        expect(2, "the base the skills read from status is project/alpha", base === "project/alpha", status.out);
        const po = (await subOf(n, "po")).number;
        const pr = await phasePr({ feature: n, slug: "alpha", phase: "po", base, files: vision, narrative: true });
        const gate = await w.gate(pr);
        expect(2, "the PO pull request into project/alpha passes feature-gate", gate.ok && /gate open for \[PO\] Vision/.test(gate.text), gate.text);
        if (w.real) {
          const checks = await w.checkNames(pr);
          const by = Object.fromEntries(checks.map((c) => [c.name, c.conclusion]));
          expect(2, "B11: feature-gate, ai-fingerprint and the ontology check run on it", "feature-gate" in by && "ai-fingerprint" in by && Object.keys(by).length >= 3, JSON.stringify(checks));
          expect(2, "B12: the AI-Fingerprint computed against origin/project/alpha passes", by["ai-fingerprint"] === "success", JSON.stringify(checks));
        } else {
          skip(2, "the baseline's checks run on it", "deployed only");
        }
        const { mergedAt } = await w.merge(pr);
        state.alphaMerges = [];
        const closed = await w.waitClosed(po, mergedAt);
        expect(3, "the merge closes the PO sub-issue", closed.closed, JSON.stringify(closed));
        timing("Q2", "alpha po: merge to sub-issue closed", closed.seconds);
        expect(3, "within 5 minutes", closed.seconds !== null && closed.seconds <= FIVE_MINUTES, closed.seconds);
        const poIssue = await w.issue(po);
        expect(3, "the sub-issue says which pull request closed it", poIssue.comments.some((c) => c.includes(`Closed by #${pr}, merged into project/alpha.`)), poIssue.comments.join(" | "));
        const s2 = await run("status", "--feature", String(n));
        expect(3, "status names the next phase", /current phase: \[Analyst\] Behaviours/.test(s2.out), s2.out);

        if (w.real) {
          const proposal = await w.narrativeProposal(pr);
          expect(4, "B13: Project Narrative proposes the PO entry as a pull request into project/alpha", proposal?.base === "project/alpha", JSON.stringify(proposal));
          if (proposal) await w.merge(proposal.number);
        } else {
          skip(4, "Project Narrative proposes into project/alpha", "deployed only: Project Narrative runs in GitHub Actions");
        }
        await tickAll(n, "po");

        const analyst = (await subOf(n, "analyst")).number;
        const abandoned = await phasePr({ feature: n, slug: "alpha", phase: "analyst", base, head: "feature/alpha/analyst-abandoned", files: { "docs/features/alpha/02-behaviours.md": artefact(n, "alpha", "analyst", "Abandoned") } });
        await w.closePr(abandoned);
        expect(5, "closing a pull request without merging leaves its sub-issue open", w.real ? await w.staysOpen(analyst) : (await w.issue(analyst)).state === "open");

        expect(6, "the vision is on project/alpha", (await w.fileOn("project/alpha", "docs/features/alpha/01-vision.md")) !== null);
        expect(6, "and not on main", (await w.fileOn("main", "docs/features/alpha/01-vision.md")) === null);
        const common = await w.installedText(".claude/skills/feature/templates/persona-common.md");
        expect(6, "persona-common tells every persona to read from origin/<base> and branch from it", common.includes("git show origin/<base>:<path>") && common.includes("made from `origin/<base>`") && common.includes("against `origin/<base>`"), "persona-common text");

        await phaseThrough(7, { feature: n, slug: "alpha", phase: "analyst", base, files: { "docs/features/alpha/02-behaviours.md": artefact(n, "alpha", "analyst", "Alpha behaviours") }, timingId: "Q2" });
        await tickAll(n, "analyst");
      },
    },

    {
      id: "W5",
      title: "Pushback and an amendment on the project branch",
      ids: ["B9"],
      async run() {
        const n = state.alpha;
        const analyst = (await subOf(n, "analyst")).number;
        const p = await run("pushback", "--feature", String(n), "--from", "architect", "--to", "analyst", "--body-file", bodyFile("pushback-analyst.md", "## Pushback\n\nB2 is ambiguous.\n"));
        expect(1, "pushback reopens the analyst phase", p.code === 0 && /pushback recorded against \[Analyst\] Behaviours/.test(p.out), p.out);
        const reopened = await w.issue(analyst);
        expect(1, "the analyst sub-issue is open and labelled pushback", reopened.state === "open" && reopened.labels.includes("pushback"), JSON.stringify(reopened.labels));
        const g = await run("gate", "--feature", String(n), "--phase", "architect");
        expect(2, "the architect gate is closed, naming the pushback", g.code === 2 && /\[Analyst\] Behaviours \(#\d+\) has pushback/.test(g.out), g.out);
        const pr = await phasePr({ feature: n, slug: "alpha", phase: "analyst", base: "project/alpha", head: "feature/alpha/analyst-amend", files: { "docs/features/alpha/02-behaviours.md": artefact(n, "alpha", "analyst", "Alpha behaviours, amended") } });
        const gate = await w.gate(pr);
        expect(3, "the amendment from feature/alpha/analyst-amend into project/alpha passes feature-gate", gate.ok, gate.text);
        const { mergedAt } = await w.merge(pr);
        const closed = await w.waitClosed(analyst, mergedAt);
        expect(3, "its merge closes the analyst sub-issue again", closed.closed);
        timing("Q2", "alpha analyst amendment: merge to sub-issue closed", closed.seconds);
        const c = await run("clear-pushback", "--feature", String(n), "--phase", "analyst");
        const g2 = await run("gate", "--feature", String(n), "--phase", "architect");
        expect(4, "clear-pushback removes the label and the architect gate opens", c.code === 0 && g2.code === 0 && !(await w.issue(analyst)).labels.includes("pushback"), `${c.out}\n${g2.out}`);
      },
    },

    {
      id: "W6",
      title: "Other pull requests into the project branch",
      ids: ["B6", "B17", "B39"],
      async run() {
        const n = state.alpha;
        const other = await w.createIssue({ title: "An issue that is not a phase" });
        const pr = await w.openPr({ head: "feature/alpha/note", base: "project/alpha", files: { "notes/alpha-note.txt": "a note\n" }, body: `Closes #${other}\n` });
        const gate = await w.gate(pr);
        expect(1, "a pull request into project/alpha that closes another issue passes feature-gate", gate.ok, gate.text);
        await w.merge(pr);
        const comment = w.waitPrComment ? await w.waitPrComment(pr, /did not close/) : (await w.pr(pr)).comments.find((c) => /did not close/.test(c));
        expect(1, "the merge does not close that issue", (await w.issue(other)).state === "open");
        expect(1, "a comment on the pull request says which reference was ignored and why", comment && comment.includes(`did not close #${other}: only sub-issues of feature #${n}`), comment);

        const before = JSON.stringify((await w.subIssues(n)).map((s) => [s.number, s.state]));
        const fix = await w.openPr({ head: "fix/alpha-typo", base: "project/alpha", files: { "src/typo.txt": "fixed\n" }, body: "A teammate's fix.\n" });
        const fg = await w.gate(fix);
        expect(2, "a teammate's fix is treated as an ordinary pull request", fg.ok && /not a phase PR: the feature gate does not apply/.test(fg.text), fg.text);
        await w.merge(fix);
        await w.pause(60_000);
        const after = JSON.stringify((await w.subIssues(n)).map((s) => [s.number, s.state]));
        expect(2, "its merge closes no sub-issue", before === after, `${before} -> ${after}`);
        const s = await run("status", "--feature", String(n));
        expect(2, "and changes no gate: the current phase is still the architect's", /current phase: \[Architect\] Structure/.test(s.out) && /next: run the feature-architect skill/.test(s.out), s.out);

        const bravo = await w.subIssues(state.bravo);
        expect(3, "bravo's sub-issues are untouched by alpha's merges", bravo.find((x) => x.phaseId === "po").state === "closed" && bravo.filter((x) => x.phaseId !== "po").every((x) => x.state === "open"), JSON.stringify(bravo.map((x) => [x.phaseId, x.state])));
      },
    },

    {
      id: "W7",
      title: "The build phases, a missed record and acceptance",
      ids: ["B10", "B22", "B23", "B24", "B36", "B38", "Q2"],
      async run() {
        const n = state.alpha;
        const adr = "docs/adr/0001-alpha-storage.md";
        const architecture = await phaseThrough(1, {
          feature: n, slug: "alpha", phase: "architect", base: "project/alpha", timingId: "Q2",
          files: {
            "docs/features/alpha/03-architecture.md": artefact(n, "alpha", "architect", "Alpha architecture"),
            [adr]: `---\nstatus: accepted\ndate: 2026-12-09\nfeature: ${n}\n---\n\n# 0001 Alpha storage\n\nA test decision.\n`,
          },
        });
        state.alphaArchitect = architecture.pr;
        await tickAll(n, "architect");

        expect(2, "the repository allows merge commits, so landing needs no warning", await w.allowsMergeCommit());
        const landing = await w.openLanding({ slug: "alpha", title: "Land feature: Alpha", body: `Closes #${n}\n\nPlease land this with a merge commit, so every commit on project/alpha stays reachable from main.` });
        state.landing = landing;
        const lp = await w.pr(landing);
        expect(2, "the landing pull request goes from project/alpha into main", lp.head === "project/alpha" && lp.base === "main", `${lp.head} -> ${lp.base}`);
        expect(2, "its body starts with the closing reference and ends with the AI-Fingerprint footer", lp.body.startsWith(`Closes #${n}`) && /AI-Fingerprint: sha256:[0-9a-f]{12}\s*$/.test(lp.body), lp.body);
        expect(2, "it carries no narrative-required label", !lp.labels.includes("narrative-required"), lp.labels.join(","));

        const lg = await w.gate(landing);
        expect(3, "the landing check fails while phases are unfinished, naming each", !lg.ok && /not ready/.test(lg.text) && /\[Dev\] Plan \(#\d+\) is not done/.test(lg.text) && /\[Dev\] Build \(#\d+\) is not done/.test(lg.text) && /\[User\] Docs & acceptance \(#\d+\) is not done/.test(lg.text), lg.text);

        const plan = (await subOf(n, "dev-plan")).number;
        await w.disableRecorder();
        const pp = await phasePr({ feature: n, slug: "alpha", phase: "dev-plan", base: "project/alpha", files: { "docs/plans/alpha.md": "# Alpha plan\n" } });
        const pg = await w.gate(pp);
        expect(4, "the plan pull request passes feature-gate", pg.ok, pg.text);
        await w.merge(pp);
        expect(4, "with the recording workflow disabled, the plan sub-issue stays open", w.real ? await w.staysOpen(plan, 60_000) : (await w.issue(plan)).state === "open");
        const s = await run("status", "--feature", String(n));
        expect(4, "status names the unrecorded merge and the command that records it", new RegExp(`unrecorded merge: #${pp} has merged, but \\[Dev\\] Plan \\(#${plan}\\) is still open`).test(s.out) && s.out.includes(`record-merge --pr ${pp}`), s.out);
        const rec = await run("record-merge", "--pr", String(pp));
        expect(4, "record-merge closes it", rec.code === 0 && new RegExp(`closed #${plan} \\(\\[Dev\\] Plan\\)`).test(rec.out) && (await w.issue(plan)).state === "closed", rec.out);
        const rec2 = await run("record-merge", "--pr", String(pp));
        expect(4, "Q2: recording the same merge again changes nothing", rec2.code === 0 && new RegExp(`#${plan} \\(\\[Dev\\] Plan\\) is already closed`).test(rec2.out), rec2.out);
        await w.enableRecorder();
        await tickAll(n, "dev-plan");

        const { behind } = await w.compare("main", "project/alpha");
        const s2 = await run("status", "--feature", String(n));
        expect(5, `status says how far project/alpha is behind main (${behind})`, behind > 0 && s2.out.includes(`project/alpha is ${behind} commit${behind === 1 ? "" : "s"} behind main`), s2.out);
        const sync = await w.openSyncPr({ slug: "alpha", date: `${date}a`, body: "Brings main into project/alpha." });
        expect(5, "the sync merges cleanly", sync.number !== null, JSON.stringify(sync.conflicts));
        const sg = await w.gate(sync.number);
        expect(5, "the sync pull request is not a phase pull request, and its frontmatter passes", sg.ok && /sync pull request into project\/alpha: not a phase pull request/.test(sg.text) && /frontmatter: ok/.test(sg.text), sg.text);
        await w.merge(sync.number);
        const s3 = await run("status", "--feature", String(n));
        expect(5, "afterwards project/alpha is up to date with main", /project\/alpha is up to date with main/.test(s3.out), s3.out);
        expect(5, "bravo's vision arrived on project/alpha", (await w.fileOn("project/alpha", "docs/features/bravo/01-vision.md")) !== null);

        const build = await phaseThrough(6, { feature: n, slug: "alpha", phase: "dev-build", base: "project/alpha", files: { "src/alpha.txt": "alpha\n" }, timingId: "Q2" });
        expect(6, "B36: the phase pull request after the sync gated as before", true, build);
        await tickAll(n, "dev-build");

        const accepted = await w.tipOf("project/alpha");
        state.accepted = accepted;
        const user = await phaseThrough(7, {
          feature: n, slug: "alpha", phase: "user", base: "project/alpha", timingId: "Q2",
          files: { "docs/features/alpha/05-acceptance.md": artefact(n, "alpha", "user", "Alpha acceptance", `\n\nAccepted on project/alpha at ${accepted}.`) },
        });
        expect(7, "05-acceptance.md names the project branch and the accepted commit", (await w.fileOn("project/alpha", "docs/features/alpha/05-acceptance.md"))?.includes(`project/alpha at ${accepted}`));
        const ready = await w.gateAfter(landing, user.mergedAt);
        expect(8, "once acceptance has merged, the landing check passes", ready.ok && /ready/.test(ready.text), ready.text);
        const s4 = await run("status", "--feature", String(n));
        expect(8, "status says all phases are done and names the landing pull request", /all phases are done/.test(s4.out) && new RegExp(`landing pull request #${landing} is open`).test(s4.out), s4.out);
      },
    },

    {
      id: "W8",
      title: "Changes after acceptance, and reopening it",
      ids: ["B25", "B26", "B27", "B37", "Q4"],
      async run() {
        const n = state.alpha;
        const landing = state.landing;
        const user = (await subOf(n, "user")).number;
        const reopen = async (step, label) => {
          const since = await w.now();
          const p = await run("pushback", "--feature", String(n), "--from", "user", "--to", "user", "--body-file", bodyFile(`reopen-${label}.md`, `## Pushback\n\n${label}\n`));
          expect(step, "pushback --from user --to user reopens acceptance", p.code === 0 && /acceptance reopened on \[User\] Docs & acceptance/.test(p.out), p.out);
          return since;
        };
        const amend = async (step, label, narrative) => {
          const pr = await phasePr({ feature: n, slug: "alpha", phase: "user", base: "project/alpha", head: `feature/alpha/user-amend-${label}`, narrative, files: { "docs/features/alpha/05-acceptance.md": artefact(n, "alpha", "user", "Alpha acceptance", `\n\nAccepted again (${label}).`) } });
          const g = await w.gate(pr);
          expect(step, `the user-phase amendment #${pr} passes feature-gate`, g.ok, g.text);
          const { mergedAt } = await w.merge(pr);
          const closed = await w.waitClosed(user, mergedAt);
          expect(step, "its merge closes the user sub-issue again", closed.closed);
          const cleared = await w.now();
          const c = await run("clear-pushback", "--feature", String(n), "--phase", "user");
          expect(step, "clear-pushback clears the user phase", c.code === 0, c.out);
          const after = await w.gateAfter(landing, cleared);
          expect(step, "removing the pushback label re-runs the landing check, and it passes again", after.ok && /ready/.test(after.text), after.text);
          // Deployed, a feature-gate run that started after clear-pushback can only be the project workflow's re-run.
          if (w.real) timing("Q4", `${label}: clear-pushback to landing check passing`, after.seconds);
          else expect(step, "the project workflow asked for that re-run", after.rerun);
          return pr;
        };

        const since = await reopen(1, "first");
        const failed = await w.gateAfter(landing, since);
        expect(1, "the landing check is re-run and fails, naming the reopened phase", !failed.ok && new RegExp(`\\[User\\] Docs & acceptance \\(#${user}\\) has pushback`).test(failed.text), failed.text);
        timing("Q4", "pushback to landing check failing", failed.seconds);
        if (w.real) {
          expect(1, "within 5 minutes", failed.seconds !== null && failed.seconds <= FIVE_MINUTES, failed.seconds);
          const lp = await w.pr(landing);
          expect(1, "B27: the landing pull request is blocked from merging", lp.mergeableState === "blocked", lp.mergeableState);
        } else {
          expect(1, "the project workflow asked for the landing check to be re-run", failed.rerun);
        }
        const firstAmend = await amend(2, "first", true);

        const fix = await w.openPr({ head: "fix/after-acceptance", base: "project/alpha", files: { "src/late-fix.txt": "late\n" }, body: "A fix after acceptance.\n" });
        const fg = await w.gate(fix);
        expect(3, "a teammate's fix after acceptance passes its own check", fg.ok, fg.text);
        const { mergedAt } = await w.merge(fix);
        const blocked = await w.gateAfter(landing, mergedAt);
        expect(3, "the landing check fails, naming that pull request", !blocked.ok && new RegExp(`#${fix} \\(fix/after-acceptance\\) merged into project/alpha after acceptance`).test(blocked.text), blocked.text);
        timing("Q4", "merge after acceptance to landing check failing", blocked.seconds);
        if (w.real) {
          expect(3, "within 5 minutes", blocked.seconds !== null && blocked.seconds <= FIVE_MINUTES, blocked.seconds);
          const lp = await w.pr(landing);
          expect(4, "B27: the landing pull request is blocked from merging", lp.mergeableState === "blocked", lp.mergeableState);
        } else {
          skip(4, "GitHub blocks the merge", "deployed only");
        }
        await reopen(5, "second");
        await amend(5, "second", false);

        const proposal = await w.narrativeProposal(firstAmend);
        expect(6, "a narrative proposal for the first amendment targets project/alpha", proposal?.base === "project/alpha", JSON.stringify(proposal));
        if (proposal) {
          const { mergedAt: pm } = await w.merge(proposal.number);
          const still = await w.gateAfter(landing, pm);
          expect(6, "B26: merging the narrative proposal after acceptance does not fail the landing check", still.ok, still.text);
        }

        const bravo = state.bravo;
        await phaseThrough(7, { feature: bravo, slug: "bravo", phase: "analyst", base: "main", files: { "docs/features/bravo/02-behaviours.md": artefact(bravo, "bravo", "analyst", "Bravo behaviours") } });
        const { behind } = await w.compare("main", "project/alpha");
        const behindGate = await w.rerunGate(landing);
        expect(7, `B37: with project/alpha ${behind} commits behind main, the landing check still passes`, behind > 0 && behindGate.ok, behindGate.text);
        const sync = await w.openSyncPr({ slug: "alpha", date: `${date}b`, body: "Brings main into project/alpha after acceptance." });
        const sg = await w.gate(sync.number);
        expect(8, "the sync after acceptance passes its own check", sg.ok && /sync pull request/.test(sg.text), sg.text);
        const { mergedAt: sm } = await w.merge(sync.number);
        const synced = await w.gateAfter(landing, sm);
        expect(8, "B26: merging the sync does not fail the landing check", synced.ok && /ready/.test(synced.text), synced.text);
      },
    },

    {
      id: "W9",
      title: "Moving a trunk feature to a project branch",
      ids: ["B18", "B19", "B20", "B21"],
      async run() {
        const r = await run("start", "--name", "Charlie", "--trunk", "--owner", owner);
        const n = Number(r.out.match(/started feature #(\d+)/)?.[1]);
        await phaseThrough(1, { feature: n, slug: "charlie", phase: "po", base: "main", files: { "docs/features/charlie/01-vision.md": artefact(n, "charlie", "po", "Charlie vision") } });
        await tickAll(n, "po");
        const open = await phasePr({ feature: n, slug: "charlie", phase: "analyst", base: "main", files: { "docs/features/charlie/02-behaviours.md": artefact(n, "charlie", "analyst", "Charlie behaviours") } });
        const refused = await run("move", "--feature", String(n));
        expect(2, "move refuses while a phase pull request is open, naming it", refused.code === 1 && new RegExp(`#${open} is open for \\[Analyst\\] Behaviours\\. Merge or close it, then move the feature\\.`).test(refused.out), refused.out);
        await w.closePr(open);
        const moved = await run("move", "--feature", String(n));
        expect(3, "move creates project/charlie from main", moved.code === 0 && new RegExp(`moved feature #${n} to project/charlie, created from main`).test(moved.out) && (await w.branchExists("project/charlie")), moved.out);
        expect(3, "and says which phases are already on main", /already on main, and not part of the landing pull request: \[PO\] Vision/.test(moved.out), moved.out);
        expect(3, "the parent marker records the base", /base=project\/charlie/.test((await w.issue(n)).body));
        const s = await run("status", "--feature", String(n));
        expect(3, "status shows the new strategy", /branch strategy: project, on project\/charlie/.test(s.out), s.out);
        const wrong = await phasePr({ feature: n, slug: "charlie", phase: "analyst", base: "main", head: "feature/charlie/analyst-main", files: { "docs/features/charlie/02-behaviours.md": artefact(n, "charlie", "analyst", "Charlie behaviours") } });
        const wg = await w.gate(wrong);
        expect(4, "a later phase pull request into main now fails, naming project/charlie", !wg.ok && /runs on project\/charlie/.test(wg.text), wg.text);
        await w.closePr(wrong);

        const back = await run("move", "--feature", String(state.alpha));
        expect(5, "a project feature cannot move back to trunk", back.code === 1 && /already runs on project\/alpha, and a project feature does not move back to trunk\. Land it, or abandon it/.test(back.out), back.out);

        const e = await run("start", "--name", "Echo", "--lite", "--owner", owner);
        const echo = Number(e.out.match(/started feature #(\d+)/)?.[1]);
        const em = await run("move", "--feature", String(echo));
        expect(6, "a lite feature cannot move; it is told to promote first", em.code === 1 && /is in lite mode, and lite features run on trunk\. Promote it first/.test(em.out), em.out);

        const f = await run("start", "--name", "Foxtrot", "--trunk", "--owner", owner);
        const fox = Number(f.out.match(/started feature #(\d+)/)?.[1]);
        for (const s2 of await w.subIssues(fox)) if (s2.phaseId !== "user") await w.closeIssue(s2.number);
        const fm = await run("move", "--feature", String(fox));
        expect(7, "a feature whose build is done can still move, and is told its code is already on main", fm.code === 0 && /\[Dev\] Build is done, so the feature's code is already on main\./.test(fm.out) && /not part of the landing pull request: .*\[Dev\] Build/.test(fm.out), fm.out);
      },
    },

    {
      id: "W10",
      title: "Landing",
      ids: ["B23", "B28", "B29", "B30", "Q5"],
      async run() {
        const n = state.alpha;
        const landing = state.landing;
        if (w.real) {
          const edited = await w.now();
          await w.refreshFingerprint(landing);
          const fingerprint = await w.checkAfter(landing, "ai-fingerprint", edited);
          expect(1, "with its footer recomputed, the landing pull request's AI-Fingerprint check passes", fingerprint === "success", fingerprint);
        }
        const g = await w.gate(landing);
        expect(1, "the landing check passes", g.ok && /ready/.test(g.text), g.text);
        const branchCommits = await w.tipOf("project/alpha");
        const { mergedAt, sha } = await w.merge(landing);
        const closed = await w.waitClosed(n, mergedAt);
        expect(2, "merging the landing pull request closes the parent issue", closed.closed);
        const s = await run("status", "--feature", String(n));
        expect(2, "status reports the feature as landed and done", /landed: every commit on project\/alpha is on main, and the feature is done/.test(s.out), s.out);
        const cmp = await w.compare("main", "project/alpha");
        expect(3, "Q5: project/alpha has no commit that main lacks", cmp.ahead === 0, JSON.stringify(cmp));
        expect(3, "Q5: the branch's last commit is reachable from main", await w.isAncestor(branchCommits, "main"));
        if (w.real) {
          const lp = await w.pr(landing);
          expect(3, "Q5: it landed with a merge commit", lp.mergeCommit === sha, `${lp.mergeCommit} ${sha}`);
        }
        const late = await w.openPr({ head: "feature/alpha/late", base: "project/alpha", files: { "notes/late.txt": "late\n" }, body: "Late work.\n" });
        const lg = await w.gate(late);
        expect(4, "B29: a pull request into the landed branch fails feature-gate", !lg.ok && /project\/alpha takes no more work: its feature has landed or been closed\. New work needs a new feature\./.test(lg.text), lg.text);
        await w.closePr(late);
        expect(5, "B30: project/alpha is left in place", await w.branchExists("project/alpha"));
        if (w.real) {
          const rules = await w.branchRules("project/alpha");
          expect(5, "B30: and stays protected from deletion", rules.includes("deletion"), rules.join(", "));
        }
      },
    },

    {
      id: "W11",
      title: "Inspections: least privilege and portability",
      ids: ["Q3", "Q7"],
      async run() {
        const wf = await w.installedText(".github/workflows/feature-project.yml");
        const job = (name) => wf.split(/\n  (?=[a-z]+:\n)/).find((b) => b.startsWith(`${name}:`)) ?? "";
        const perms = (block) => (block.match(/permissions:\n((?: {6}[a-z-]+: [a-z]+\n)+)/)?.[1] ?? "").trim().split(/\n\s*/).sort().join(", ");
        const code = wf.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
        expect(1, "the project workflow never uses pull_request_target", !code.includes("pull_request_target") && /on:\n  pull_request:\n    types: \[closed\]/.test(code));
        expect(1, "it grants nothing at the workflow level", /\npermissions: \{\}\n/.test(wf));
        expect(1, "the record job can write only issues and pull request comments", perms(job("record")) === "contents: read, issues: write, pull-requests: write", perms(job("record")));
        expect(1, "the record job runs only for a merged pull request into project/*", /github\.event\.pull_request\.merged == true && startsWith\(github\.event\.pull_request\.base\.ref, 'project\/'\)/.test(job("record")));
        expect(1, "the refresh job can only re-run workflows and read", perms(job("refresh")) === "actions: write, contents: read, issues: read, pull-requests: read", perms(job("refresh")));
        const gh = spawnSync("gh", ["--version"], { encoding: "utf8" }).stdout.split("\n")[0];
        note(`Q7: ${process.platform} ${process.arch}, Node ${process.version}, ${gh || "gh not found"}`);
      },
    },
  ];

  return { walkthroughs, ctx, state, bind: (r) => (results = r) };
}

export async function runWalkthroughs({ w, only, out = console.log, ...options }) {
  const { walkthroughs, ctx, state, bind } = scenario({ w, out, ...options });
  const report = [];
  for (const wt of walkthroughs) {
    if (only && !only.includes(wt.id)) continue;
    const results = [];
    bind(results);
    out(`${wt.id} ${wt.title} (${wt.ids.join(", ")})`);
    let error = null;
    try {
      await wt.run();
    } catch (e) {
      error = e;
    }
    const misses = results.filter((r) => !r.ok);
    for (const m of misses) out(`  MISS step ${m.step}: ${m.what}\n    got: ${m.detail.replace(/\n/g, "\n         ")}`);
    if (error) out(`  ERROR: ${error.stack}`);
    const skipped = results.filter((r) => r.skipped).map((r) => `step ${r.step} (${r.skipped})`);
    if (skipped.length > 0) out(`  skipped: ${skipped.join("; ")}`);
    const verdict = misses.length === 0 && !error ? "PASS" : `FAIL (${misses.length} miss${misses.length === 1 ? "" : "es"}${error ? ", stopped by an error" : ""})`;
    out(`  ${verdict}`);
    report.push({ id: wt.id, ids: wt.ids, verdict, results, error: error?.message ?? null });
    if (error) break;
  }
  return { report, ctx, state };
}
