// The local-build world for the integration-branches acceptance scenario: an in-memory GitHub
// (issues, sub-issues, branches, commits, pull requests and the ruleset) behind the kit's own
// feature.mjs, run in-process from this working tree. It stands in for the two Actions workflows
// the way GitHub runs them: feature-gate is evaluated when a step asks for it, and a merge into a
// project branch runs record-merge and refresh-landing as feature-project.yml does. A merge into
// the default branch closes the issues its body names, as GitHub's closing keywords do.

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const KIT = join(ROOT, "installer/assets/lifecycle");

export async function memoryWorld() {
  const { main } = await import(pathToFileURL(join(KIT, "scripts/feature.mjs")).href);
  const lib = await import(pathToFileURL(join(KIT, "scripts/feature-lib.mjs")).href);
  const cwd = mkdtempSync(join(tmpdir(), "integration-acceptance-"));
  const { GIT_DIR, GIT_WORK_TREE, ...env } = process.env;
  spawnSync("git", ["init", "-q"], { cwd, env });

  let clock = Date.parse("2026-12-09T09:00:00Z");
  const now = () => new Date((clock += 1000)).toISOString();
  let nextNumber = 1;
  let nextCommit = 1;
  let nextRun = 1;
  const issues = new Map();
  const prs = new Map();
  const commits = new Map();
  const branches = new Map();
  const reruns = [];
  const workflowLog = [];
  let events = [];
  let ruleset = { protected: true };
  let recorderEnabled = true;

  const commit = (files, parents) => {
    const id = `c${nextCommit++}`;
    commits.set(id, { ...files });
    return { id, set: new Set([...parents, id]) };
  };
  const tip = (name) => {
    const b = branches.get(name);
    if (!b) throw new Error(`no branch ${name}`);
    return b;
  };
  const filesAt = (name) => commits.get(tip(name).tip);
  {
    const c = commit({}, []);
    branches.set("main", { tip: c.id, commits: c.set });
  }

  const newIssue = (fields) => {
    const number = nextNumber++;
    issues.set(number, { number, state: "open", labels: [], comments: [], subIssues: [], closedAt: null, ...fields });
    return number;
  };
  const issue = (n) => {
    const i = issues.get(n) ?? prs.get(n);
    if (!i) throw new Error(`no issue #${n}`);
    return i;
  };
  const prHeadSha = (pr) => (pr.state === "open" && branches.has(pr.head) ? tip(pr.head).tip : pr.headSha);

  const gh = {
    createIssue({ title, body, labels = [] }) {
      return newIssue({ title, body, labels: [...labels] });
    },
    addSubIssue(parent, child) {
      issue(parent).subIssues.push(child);
    },
    listFeatures() {
      return [...issues.values()].filter((i) => i.state === "open" && i.labels.includes("feature")).map(({ number, title, body }) => ({ number, title, body }));
    },
    listSideIssues(featureNumber) {
      return [...issues.values()]
        .filter((i) => i.state === "open" && i.labels.includes("side-issue") && i.body.includes(`Side issue of #${featureNumber},`))
        .map(({ number, title }) => ({ number, title }));
    },
    linkedPullRequests(n) {
      return [...prs.values()]
        .filter((pr) => lib.classifyPr({ body: pr.body, files: [], labels: [] }).closes.includes(n))
        .map((pr) => ({ number: pr.number, state: pr.merged ? "merged" : pr.state }));
    },
    viewIssue(n) {
      const i = issue(n);
      return { number: i.number, title: i.title, body: i.body, state: i.state, labels: [...i.labels] };
    },
    viewPr(n) {
      const pr = prs.get(n);
      return {
        body: pr.body,
        files: [...pr.files],
        deleted: [...pr.deleted],
        added: [...pr.added],
        labels: [...pr.labels],
        head: pr.head,
        headSha: prHeadSha(pr),
        base: pr.base,
        defaultBranch: "main",
        merged: pr.merged,
        mergedAt: pr.mergedAt,
      };
    },
    mergedPullsInto(base) {
      return [...prs.values()].filter((pr) => pr.base === base && pr.merged).map(({ number, head, body, mergedAt }) => ({ number, head, body, mergedAt }));
    },
    openPullFrom(head, base) {
      const pr = [...prs.values()].find((p) => p.state === "open" && p.head === head && p.base === base);
      return pr ? { number: pr.number, headSha: prHeadSha(pr) } : null;
    },
    adrNames(ref) {
      return Object.keys(filesAt(ref)).filter((p) => /^docs\/adr\/[^/]+$/.test(p)).map((p) => p.slice("docs/adr/".length));
    },
    compare(base, head) {
      const b = tip(base).commits;
      const h = tip(head).commits;
      return { ahead: [...h].filter((c) => !b.has(c)).length, behind: [...b].filter((c) => !h.has(c)).length };
    },
    rerunGate(headSha) {
      const id = nextRun++;
      reruns.push({ id, headSha, at: now() });
      return id;
    },
    commentBodies(n) {
      return issue(n).comments.map((c) => c.body);
    },
    readPrFile(path, sha) {
      const files = commits.get(sha);
      if (!files || !Object.hasOwn(files, path)) throw new Error(`gh api failed: 404 ${path}@${sha}`);
      return files[path];
    },
    loadFeature(n) {
      const parent = issue(n);
      const marker = lib.parseParent(parent.body);
      if (!marker) throw new Error(`#${n} is not a feature issue: its body has no feature marker`);
      if (marker.mode === "lite") return { number: n, slug: marker.slug, mode: "lite", body: parent.body, labels: [...parent.labels] };
      const subIssues = parent.subIssues.flatMap((c) => {
        const child = issue(c);
        const sub = lib.parseSubIssue(child.body);
        return sub ? [{ phaseId: sub.phaseId, number: c, state: child.state, labels: [...child.labels], body: child.body }] : [];
      });
      return {
        number: n,
        slug: marker.slug,
        mode: "full",
        subIssues,
        ...(marker.base ? { base: marker.base, closed: parent.state === "closed" } : {}),
      };
    },
    defaultBranch: () => "main",
    branchExists: (name) => branches.has(name),
    createBranch(name, from) {
      const b = tip(from);
      branches.set(name, { tip: b.tip, commits: new Set(b.commits) });
    },
    projectRuleset: () => ({ ...ruleset }),
    comment(n, body) {
      issue(n).comments.push({ body });
    },
    reopen(n) {
      issue(n).state = "open";
      issue(n).closedAt = null;
      events.push({ action: "reopened", issue: n });
    },
    close(n) {
      issue(n).state = "closed";
      issue(n).closedAt = now();
    },
    addLabels(n, labels) {
      for (const l of labels) {
        if (!issue(n).labels.includes(l)) issue(n).labels.push(l);
        events.push({ action: "labeled", issue: n, label: l });
      }
    },
    removeLabels(n, labels) {
      for (const l of labels) if (issue(n).labels.includes(l)) events.push({ action: "unlabeled", issue: n, label: l });
      issue(n).labels = issue(n).labels.filter((l) => !labels.includes(l));
    },
    editBody(n, body) {
      issue(n).body = body;
    },
  };

  const runKit = (argv) => {
    const lines = [];
    const code = main(argv, { gh, out: (line) => lines.push(line), cwd });
    return { code, out: lines.join("\n") };
  };

  // feature-project.yml's refresh job for issue events, which only a person's token triggers.
  const drainIssueEvents = () => {
    const pending = events;
    events = [];
    for (const e of pending) {
      if (e.action === "reopened" || e.label === "pushback") workflowLog.push(runKit(["refresh-landing", "--issue", String(e.issue)]));
    }
  };

  const changeSet = (pr, headFiles, baseFiles) => {
    pr.added = pr.files.filter((p) => headFiles[p] !== undefined && baseFiles[p] === undefined);
    pr.deleted = pr.files.filter((p) => headFiles[p] === undefined);
  };

  return {
    real: false,
    name: "local build (in-memory GitHub, kit from this working tree)",
    defaultBranch: "main",
    cwd,

    async feature(argv) {
      const result = await runKit(argv);
      drainIssueEvents();
      return result;
    },

    async createIssue({ title, body = "", labels = [] }) {
      return newIssue({ title, body, labels });
    },
    async closeIssue(n) {
      gh.close(n);
    },
    async issue(n) {
      const i = issue(n);
      return { state: i.state, labels: [...i.labels], body: i.body, closedAt: i.closedAt, comments: i.comments.map((c) => c.body) };
    },
    async subIssues(parent) {
      return gh.loadFeature(parent).subIssues;
    },
    async featureCount() {
      return [...issues.values()].filter((i) => i.labels.includes("feature")).length;
    },

    async branchExists(name) {
      return branches.has(name);
    },
    async createBranch(name, from = "main") {
      gh.createBranch(name, from);
    },
    async fileOn(branch, path) {
      return branches.has(branch) ? filesAt(branch)[path] ?? null : null;
    },
    async tipOf(branch) {
      return tip(branch).tip;
    },
    async compare(base, head) {
      return gh.compare(base, head);
    },
    async isAncestor(sha, branch) {
      return tip(branch).commits.has(sha);
    },

    async openPr({ head, base, files, body, title = head, labels = [] }) {
      const from = tip(base);
      const baseFiles = filesAt(base);
      const headFiles = { ...baseFiles };
      for (const [p, content] of Object.entries(files)) {
        if (content === null) delete headFiles[p];
        else headFiles[p] = content;
      }
      const c = commit(headFiles, from.commits);
      branches.set(head, { tip: c.id, commits: c.set });
      const number = nextNumber++;
      const pr = { number, title, body, head, base, labels: [...labels], files: Object.keys(files), state: "open", merged: false, mergedAt: null, headSha: c.id, comments: [] };
      changeSet(pr, headFiles, baseFiles);
      prs.set(number, pr);
      return number;
    },

    // feature/<slug>/sync-<date> from the project branch, with the default branch merged in (B35).
    async openSyncPr({ slug, date, body }) {
      const base = lib.projectBranchFor(slug);
      const head = `feature/${slug}/sync-${date}`;
      const projectFiles = filesAt(base);
      const mainFiles = filesAt("main");
      const changed = Object.keys(mainFiles).filter((p) => mainFiles[p] !== projectFiles[p]);
      const headFiles = { ...projectFiles };
      for (const p of changed) headFiles[p] = mainFiles[p];
      const c = commit(headFiles, [...tip(base).commits, ...tip("main").commits]);
      branches.set(head, { tip: c.id, commits: c.set });
      const number = nextNumber++;
      const pr = { number, title: `Sync ${base}`, body, head, base, labels: [], files: changed, state: "open", merged: false, mergedAt: null, headSha: c.id, comments: [] };
      changeSet(pr, headFiles, projectFiles);
      prs.set(number, pr);
      return { number, conflicts: [] };
    },

    // The landing pull request's head is the project branch itself.
    async openLanding({ slug, body, title }) {
      const head = lib.projectBranchFor(slug);
      const headFiles = filesAt(head);
      const mainFiles = filesAt("main");
      const number = nextNumber++;
      const files = Object.keys(headFiles).filter((p) => headFiles[p] !== mainFiles[p]);
      const pr = { number, title, body: `${body}\n\nAI-Fingerprint: sha256:000000000000\n`, head, base: "main", labels: [], files, state: "open", merged: false, mergedAt: null, headSha: tip(head).tip, comments: [] };
      changeSet(pr, headFiles, mainFiles);
      prs.set(number, pr);
      return number;
    },
    async allowsMergeCommit() {
      return true;
    },
    // Project Narrative runs only in GitHub Actions; here its proposal is stood in for by a pull
    // request from the head it would use, so the landing rules for that head can be checked.
    async narrativeProposal(n) {
      const pr = prs.get(n);
      const number = await this.openPr({ head: `automation/narrative-pr-${n}`, base: pr.base, files: { [`narrative/entries/pr-${n}.md`]: "entry\n" }, body: "Narrative proposal.\n" });
      return { number, base: pr.base, head: `automation/narrative-pr-${n}`, simulated: true };
    },
    async pause() {},
    async editPrBody(n, body) {
      prs.get(n).body = body;
    },
    async pr(n) {
      const pr = prs.get(n);
      return { number: n, head: pr.head, base: pr.base, body: pr.body, labels: [...pr.labels], state: pr.state, merged: pr.merged, mergedAt: pr.mergedAt, headSha: prHeadSha(pr), comments: pr.comments.map((c) => c.body) };
    },
    async closePr(n) {
      prs.get(n).state = "closed";
      prs.get(n).headSha = tip(prs.get(n).head).tip;
    },

    async merge(n) {
      const pr = prs.get(n);
      const head = tip(pr.head);
      const headFiles = filesAt(pr.head);
      const files = { ...filesAt(pr.base) };
      for (const p of pr.files) {
        if (headFiles[p] === undefined) delete files[p];
        else files[p] = headFiles[p];
      }
      pr.headSha = head.tip;
      const c = commit(files, [...tip(pr.base).commits, ...head.commits]);
      branches.set(pr.base, { tip: c.id, commits: c.set });
      pr.state = "closed";
      pr.merged = true;
      pr.mergedAt = now();
      if (pr.base === "main") {
        for (const number of lib.classifyPr({ body: pr.body, files: [], labels: [] }).closes) {
          if (issues.has(number)) gh.close(number);
        }
      } else if (pr.base.startsWith("project/")) {
        if (recorderEnabled) workflowLog.push(runKit(["record-merge", "--pr", String(n)]));
        workflowLog.push(runKit(["refresh-landing", "--branch", pr.base]));
      }
      events = [];
      return { mergedAt: pr.mergedAt, sha: c.id };
    },

    // The world's own clock, so times compare with the merges and closes it records.
    async now() {
      return new Date(clock).toISOString();
    },
    async gate(n) {
      const { code, out } = runKit(["gate-pr", "--pr", String(n)]);
      return { ok: code === 0, conclusion: code === 0 ? "success" : "failure", text: out };
    },
    // In memory the check is evaluated on demand, so it is always current; what is measured here
    // is that the refresh job asked for a re-run, or that the head moved (synchronize).
    async gateAfter(n, since) {
      const result = await this.gate(n);
      const rerun = reruns.some((r) => r.at > since && r.headSha === prHeadSha(prs.get(n)));
      return { ...result, seconds: 0, rerun };
    },
    async rerunGate(n) {
      return this.gate(n);
    },
    async waitClosed(n) {
      const i = issue(n);
      return i.state === "closed" ? { closed: true, seconds: 0 } : { closed: false, seconds: null };
    },
    async disableRecorder() {
      recorderEnabled = false;
    },
    async enableRecorder() {
      recorderEnabled = true;
    },
    async setRuleset(active) {
      ruleset = active ? { protected: true } : { protected: false, reason: 'the "pencils-down project branches" ruleset is disabled, not active' };
    },
    // init-repo's way of recording the default (B16), from this working tree's installer.
    async setRepositoryDefault(strategy) {
      const args = ["--target", cwd, "--skills-only", ...(strategy ? ["--branch-strategy", strategy] : [])];
      const r = spawnSync(process.execPath, [join(ROOT, "installer/scripts/init-files.mjs"), ...args], { encoding: "utf8" });
      return { code: r.status, out: `${r.stdout}${r.stderr}` };
    },
    async repositoryDefaultFile() {
      try {
        return readFileSync(join(cwd, ".pencils-down/lifecycle.json"), "utf8");
      } catch {
        return null;
      }
    },
    async installedText(path) {
      const map = { ".claude/skills/": "skills/", "scripts/": "scripts/", ".github/workflows/": "workflows/" };
      const prefix = Object.keys(map).find((p) => path.startsWith(p));
      return readFileSync(join(KIT, map[prefix] + path.slice(prefix.length)), "utf8");
    },
    workflowLog,
  };
}
