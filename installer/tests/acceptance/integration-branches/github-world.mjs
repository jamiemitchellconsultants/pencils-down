// The deployed world for the integration-branches acceptance scenario: a real GitHub repository set
// up by init-repo from the published installer, its clone, and the kit installed there. Feature
// commands run as `node scripts/feature.mjs` in the clone; branches are made in a second worktree
// and pushed; pull requests are opened and merged through gh api, as the skills say. The feature
// owner is the repository's only admin, so merges use the admin bypass for the code-owner review.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const seconds = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 1000);

export function githubWorld({ repo, clone, log = () => {} }) {
  const work = join(clone, "..", `${clone.split("/").pop()}-work`);
  // The network and GitHub's API fail now and then. Reads are retried on any failure but a 4xx;
  // anything is retried when the request never reached GitHub.
  const UNSENT = /TLS handshake timeout|dial tcp|no such host|Could not resolve host|Failed to connect/i;
  const TRANSIENT = /TLS handshake timeout|dial tcp|no such host|connection reset|i\/o timeout|EOF|unexpected end of JSON|HTTP 5\d\d|Could not resolve host|Failed to connect|timed out/i;
  const nap = (attempt) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5_000 * attempt);
  const ghRaw = (args, input) => {
    const read = args[0] === "api" && !args.some((a) => ["-X", "-f", "-F", "--input", "--field", "--raw-field"].includes(a));
    for (let attempt = 1; ; attempt++) {
      const r = spawnSync("gh", args, { encoding: "utf8", input, maxBuffer: 64 * 1024 * 1024 });
      if (r.status === 0) return r.stdout;
      const retry = UNSENT.test(r.stderr) || (read && !/HTTP 4\d\d/.test(r.stderr));
      if (!retry || attempt === 4) throw new Error(`gh ${args.slice(0, 4).join(" ")} failed: ${r.stderr.trim()}`);
      nap(attempt);
    }
  };
  const api = (path, ...args) => JSON.parse(ghRaw(["api", path, ...args]) || "null");
  const R = `repos/${repo}`;
  const git = (dir, ...args) => {
    for (let attempt = 1; ; attempt++) {
      const r = spawnSync("git", ["-C", dir, ...args], { encoding: "utf8" });
      if (r.status === 0) return r.stdout.trim();
      const remote = ["fetch", "push", "ls-remote"].includes(args[0]);
      if (!remote || !TRANSIENT.test(r.stderr) || attempt === 4) {
        const error = new Error(`git ${args.join(" ")} failed: ${r.stderr.trim()}`);
        error.stderr = r.stderr;
        throw error;
      }
      nap(attempt);
    }
  };
  const sh = (dir, script) => execFileSync("bash", ["-c", script], { cwd: dir, encoding: "utf8" }).trim();

  if (!existsSync(work)) git(clone, "worktree", "add", "--detach", work);
  const fetch = () => git(clone, "fetch", "-q", "--prune", "origin");
  const syncClone = () => {
    fetch();
    git(clone, "checkout", "-q", "main");
    git(clone, "reset", "-q", "--hard", "origin/main");
  };

  const fingerprint = (base) => sh(work, `MB=$(git merge-base origin/${base} HEAD) && git diff "$MB" HEAD | shasum -a 256 | cut -c1-12`);
  const scratch = (text) => {
    const file = join(tmpdir(), `ib-acceptance-${Date.now()}-${Math.random().toString(16).slice(2)}.md`);
    writeFileSync(file, text);
    return file;
  };

  const createPr = ({ head, base, title, body, labels }) => {
    const file = scratch(body);
    const pr = api(`${R}/pulls`, "-X", "POST", "-f", `title=${title}`, "-f", `head=${head}`, "-f", `base=${base}`, "-F", `body=@${file}`);
    rmSync(file);
    if (labels.length > 0) api(`${R}/issues/${pr.number}/labels`, "-X", "POST", ...labels.flatMap((l) => ["-f", `labels[]=${l}`]));
    log(`opened #${pr.number} ${head} -> ${base}`);
    return pr.number;
  };

  const checkRuns = (sha, name) => api(`${R}/commits/${sha}/check-runs?check_name=${encodeURIComponent(name)}&filter=all&per_page=100`).check_runs;
  const jobLog = (id) => {
    try {
      return ghRaw(["api", "--allow-escape-sequences", `${R}/actions/jobs/${id}/logs`])
        .replace(/\x1b\[[0-9;]*[A-Za-z]/g, "")
        .split("\n")
        .map((l) => l.replace(/^\S+Z /, ""))
        .join("\n");
    } catch (error) {
      return `(log not available: ${error.message})`;
    }
  };

  // The first feature-gate run on the pull request's current head that started after `since` and
  // has completed. Waits up to eight minutes.
  async function gateRun(n, since, { timeout = 480_000 } = {}) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      const sha = api(`${R}/pulls/${n}`).head.sha;
      const runs = checkRuns(sha, "feature-gate")
        .filter((r) => !since || r.started_at >= since.slice(0, 19))
        .sort((a, b) => a.started_at.localeCompare(b.started_at));
      const done = runs.filter((r) => r.status === "completed");
      if (done.length > 0 && done.length === runs.length) {
        const run = done.at(-1);
        const first = done[0];
        return {
          ok: run.conclusion === "success",
          conclusion: run.conclusion,
          text: jobLog(run.id),
          seconds: since ? seconds(since, first.completed_at) : null,
          firstConclusion: first.conclusion,
          sha,
        };
      }
      await sleep(10_000);
    }
    return { ok: false, conclusion: "timed out", text: "", seconds: null };
  }

  return {
    real: true,
    name: `deployed (${repo}, kit from the published installer)`,
    defaultBranch: "main",
    repo,

    async feature(argv) {
      syncClone();
      // Commands that change nothing when repeated are retried after a network failure.
      const idempotent = ["status", "gate", "gate-pr", "tick", "record-merge", "refresh-landing", "clear-pushback", "check-frontmatter"].includes(argv[0]);
      for (let attempt = 1; ; attempt++) {
        const r = spawnSync(process.execPath, ["scripts/feature.mjs", ...argv], { cwd: clone, encoding: "utf8" });
        const out = `${r.stdout}${r.stderr}`.trim();
        if (r.status === 0 || attempt === 4 || !TRANSIENT.test(out) || !(idempotent || UNSENT.test(out))) return { code: r.status, out };
        log(`retrying feature ${argv[0]} after: ${out.split("\n").pop()}`);
        await sleep(5_000 * attempt);
      }
    },

    async createIssue({ title, body = "", labels = [] }) {
      return api(`${R}/issues`, "-X", "POST", "-f", `title=${title}`, "-f", `body=${body}`, ...labels.flatMap((l) => ["-f", `labels[]=${l}`])).number;
    },
    async closeIssue(n) {
      api(`${R}/issues/${n}`, "-X", "PATCH", "-f", "state=closed");
    },
    async issue(n) {
      const i = api(`${R}/issues/${n}`);
      const comments = api(`${R}/issues/${n}/comments?per_page=100`).map((c) => c.body);
      return { state: i.state, labels: i.labels.map((l) => l.name), body: i.body ?? "", closedAt: i.closed_at, comments };
    },
    async subIssues(parent) {
      return api(`${R}/issues/${parent}/sub_issues?per_page=100`).map((i) => {
        const phase = (i.body ?? "").match(/feature-phase:\s*([a-z-]+)/)?.[1];
        return { phaseId: phase, number: i.number, state: i.state, labels: i.labels.map((l) => l.name), body: i.body ?? "" };
      });
    },
    async featureCount() {
      return JSON.parse(ghRaw(["api", `${R}/issues?labels=feature&state=all&per_page=100`, "--paginate", "--slurp"])).flat().length;
    },

    async branchExists(name) {
      return api(`${R}/git/matching-refs/heads/${name}`).some((r) => r.ref === `refs/heads/${name}`);
    },
    async createBranch(name, from = "main") {
      const sha = api(`${R}/git/ref/heads/${from}`).object.sha;
      api(`${R}/git/refs`, "-X", "POST", "-f", `ref=refs/heads/${name}`, "-f", `sha=${sha}`);
    },
    async fileOn(branch, path) {
      fetch();
      try {
        return git(clone, "show", `origin/${branch}:${path}`);
      } catch {
        return null;
      }
    },
    async tipOf(branch) {
      fetch();
      return git(clone, "rev-parse", `origin/${branch}`);
    },
    async compare(base, head) {
      const c = api(`${R}/compare/${base}...${head}`);
      return { ahead: c.ahead_by, behind: c.behind_by };
    },
    async isAncestor(sha, branch) {
      fetch();
      return spawnSync("git", ["-C", clone, "merge-base", "--is-ancestor", sha, `origin/${branch}`]).status === 0;
    },
    // A direct push to a protected branch, which the admin bypass lets through; GitHub reports
    // every rule it bypassed, and that report is what shows the rules apply.
    async directPush(branch) {
      fetch();
      git(work, "checkout", "-q", "--detach", `origin/${branch}`);
      git(work, "commit", "-q", "--allow-empty", "-m", `test: direct push to ${branch}`);
      const r = spawnSync("git", ["-C", work, "push", "origin", `HEAD:refs/heads/${branch}`], { encoding: "utf8" });
      return { code: r.status, out: `${r.stdout}${r.stderr}` };
    },
    async branchRules(branch) {
      return api(`${R}/rules/branches/${branch}`).map((r) => r.type);
    },
    async rulesets() {
      return api(`${R}/rulesets?per_page=100`);
    },
    async ruleset(id) {
      return api(`${R}/rulesets/${id}`);
    },
    async protection(branch = "main") {
      return api(`${R}/branches/${branch}/protection`);
    },

    async openPr({ head, base, files, body, title = head, labels = [] }) {
      fetch();
      git(work, "checkout", "-q", "-B", head, `origin/${base}`);
      for (const [p, content] of Object.entries(files)) {
        const full = join(work, p);
        if (content === null) rmSync(full, { force: true });
        else {
          mkdirSync(dirname(full), { recursive: true });
          writeFileSync(full, content);
        }
      }
      git(work, "add", "-A", "--", ...Object.keys(files));
      git(work, "commit", "-q", "-m", `test: ${head}`);
      git(work, "push", "-q", "-u", "origin", head);
      return createPr({ head, base, title, labels, body: `${body}\n\nAI-Fingerprint: sha256:${fingerprint(base)}\n` });
    },

    // As the feature skill describes: branch from the project branch, merge the default branch,
    // push, and open a sync pull request with the fingerprint against the project branch (B35).
    async openSyncPr({ slug, date, body }) {
      fetch();
      const base = `project/${slug}`;
      const head = `feature/${slug}/sync-${date}`;
      git(work, "checkout", "-q", "-B", head, `origin/${base}`);
      const merged = spawnSync("git", ["-C", work, "merge", "--no-edit", "-q", "origin/main"], { encoding: "utf8" });
      if (merged.status !== 0) {
        const conflicts = git(work, "diff", "--name-only", "--diff-filter=U").split("\n").filter(Boolean);
        git(work, "merge", "--abort");
        return { number: null, conflicts };
      }
      git(work, "push", "-q", "-u", "origin", head);
      return { number: createPr({ head, base, title: `Sync ${base} with main`, labels: [], body: `${body}\n\nAI-Fingerprint: sha256:${fingerprint(base)}\n` }), conflicts: [] };
    },

    // Recomputes the fingerprint of an open pull request whose head moved, as AGENTS.md requires.
    async refreshFingerprint(n) {
      fetch();
      const pr = api(`${R}/pulls/${n}`);
      const mb = git(clone, "merge-base", `origin/${pr.base.ref}`, `origin/${pr.head.ref}`);
      const hash = sh(clone, `git diff ${mb} origin/${pr.head.ref} | shasum -a 256 | cut -c1-12`);
      const body = pr.body.replace(/AI-Fingerprint: sha256:[0-9a-f]{12}/, `AI-Fingerprint: sha256:${hash}`);
      const file = scratch(body);
      api(`${R}/pulls/${n}`, "-X", "PATCH", "-F", `body=@${file}`);
      rmSync(file);
    },
    async openLanding({ slug, body, title }) {
      fetch();
      const mb = git(clone, "merge-base", "origin/main", `origin/project/${slug}`);
      const hash = sh(clone, `git diff ${mb} origin/project/${slug} | shasum -a 256 | cut -c1-12`);
      return createPr({ head: `project/${slug}`, base: "main", title, labels: [], body: `${body}\n\nAI-Fingerprint: sha256:${hash}\n` });
    },
    async allowsMergeCommit() {
      return api(R).allow_merge_commit;
    },
    async pr(n) {
      const pr = api(`${R}/pulls/${n}`);
      const comments = api(`${R}/issues/${n}/comments?per_page=100`).map((c) => c.body);
      return {
        number: n,
        head: pr.head.ref,
        base: pr.base.ref,
        body: pr.body ?? "",
        labels: pr.labels.map((l) => l.name),
        state: pr.state,
        merged: Boolean(pr.merged_at),
        mergedAt: pr.merged_at,
        headSha: pr.head.sha,
        mergeableState: pr.mergeable_state,
        mergeCommit: pr.merge_commit_sha,
        comments,
      };
    },
    async checkNames(n) {
      const sha = api(`${R}/pulls/${n}`).head.sha;
      for (let i = 0; i < 30; i++) {
        const runs = api(`${R}/commits/${sha}/check-runs?per_page=100`).check_runs;
        if (runs.length >= 3 && runs.every((r) => r.status === "completed")) return runs.map((r) => ({ name: r.name, conclusion: r.conclusion }));
        await sleep(10_000);
      }
      return api(`${R}/commits/${sha}/check-runs?per_page=100`).check_runs.map((r) => ({ name: r.name, conclusion: r.conclusion ?? r.status }));
    },
    // The conclusion of the first run of a check that started on the pull request's head after `since`.
    async checkAfter(n, name, since, { timeout = 300_000 } = {}) {
      const started = Date.now();
      while (Date.now() - started < timeout) {
        const sha = api(`${R}/pulls/${n}`).head.sha;
        const run = checkRuns(sha, name).filter((r) => r.started_at >= since.slice(0, 19)).sort((a, b) => a.started_at.localeCompare(b.started_at))[0];
        if (run?.status === "completed") return run.conclusion;
        await sleep(10_000);
      }
      return "timed out";
    },
    async closePr(n) {
      api(`${R}/pulls/${n}`, "-X", "PATCH", "-f", "state=closed");
    },
    async merge(n) {
      // Project Narrative opens its proposals as drafts; a reviewer marks them ready before merging.
      if (api(`${R}/pulls/${n}`).draft) ghRaw(["pr", "ready", String(n), "-R", repo]);
      try {
        api(`${R}/pulls/${n}/merge`, "-X", "PUT", "-f", "merge_method=merge");
      } catch {
        ghRaw(["pr", "merge", String(n), "--merge", "--admin", "-R", repo]);
      }
      const pr = api(`${R}/pulls/${n}`);
      log(`merged #${n} into ${pr.base.ref} at ${pr.merged_at}`);
      return { mergedAt: pr.merged_at, sha: pr.merge_commit_sha };
    },

    async now() {
      return new Date().toISOString();
    },
    async gate(n) {
      return gateRun(n, null);
    },
    async gateAfter(n, since) {
      return gateRun(n, since);
    },
    // Re-runs the newest feature-gate run on the pull request's head, as the runbook says to after
    // clear-pushback, and waits for it.
    async rerunGate(n) {
      const sha = api(`${R}/pulls/${n}`).head.sha;
      // A run already in progress cannot be re-run, so wait for it to finish first.
      let run = api(`${R}/actions/workflows/feature-gate.yml/runs?head_sha=${sha}&per_page=1`).workflow_runs[0];
      for (let i = 0; i < 30 && run.status !== "completed"; i++) {
        await sleep(10_000);
        run = api(`${R}/actions/runs/${run.id}`);
      }
      const since = new Date().toISOString();
      api(`${R}/actions/runs/${run.id}/rerun`, "-X", "POST");
      return gateRun(n, since);
    },
    async waitClosed(n, since, { timeout = 420_000 } = {}) {
      const started = Date.now();
      while (Date.now() - started < timeout) {
        const i = api(`${R}/issues/${n}`);
        if (i.state === "closed") return { closed: true, seconds: since ? seconds(since, i.closed_at) : null };
        await sleep(10_000);
      }
      return { closed: false, seconds: null };
    },
    async pause(ms) {
      await sleep(ms);
    },
    async waitPrComment(n, pattern, { timeout = 300_000 } = {}) {
      const started = Date.now();
      while (Date.now() - started < timeout) {
        const found = api(`${R}/issues/${n}/comments?per_page=100`).map((c) => c.body).find((b) => pattern.test(b));
        if (found) return found;
        await sleep(10_000);
      }
      return null;
    },
    async staysOpen(n, ms = 90_000) {
      await sleep(ms);
      return api(`${R}/issues/${n}`).state === "open";
    },
    async narrativeProposal(n, { timeout = 300_000 } = {}) {
      const owner = repo.split("/")[0];
      const started = Date.now();
      while (Date.now() - started < timeout) {
        const found = api(`${R}/pulls?state=open&head=${owner}:automation/narrative-pr-${n}`);
        if (found.length > 0) return { number: found[0].number, base: found[0].base.ref, head: found[0].head.ref };
        await sleep(10_000);
      }
      return null;
    },
    async disableRecorder() {
      api(`${R}/actions/workflows/feature-project.yml/disable`, "-X", "PUT");
    },
    async enableRecorder() {
      api(`${R}/actions/workflows/feature-project.yml/enable`, "-X", "PUT");
    },
    async setRuleset(active) {
      const id = api(`${R}/rulesets?per_page=100`).find((r) => r.name === "pencils-down project branches").id;
      ghRaw(["api", "-X", "PUT", `${R}/rulesets/${id}`, "--input", "-"], JSON.stringify({ enforcement: active ? "active" : "disabled" }));
    },
    // init-repo's way of recording the default (B16), from the published installer, committed
    // through a pull request because main is protected.
    async setRepositoryDefault(strategy, installer) {
      fetch();
      git(work, "checkout", "-q", "-B", "chore/branch-strategy", "origin/main");
      const args = ["--target", work, "--skills-only", ...(strategy ? ["--branch-strategy", strategy] : [])];
      const r = spawnSync(installer[0], [...installer.slice(1), ...args], { encoding: "utf8" });
      return { code: r.status, out: `${r.stdout}${r.stderr}` };
    },
    async commitRepositoryDefault() {
      git(work, "add", "-A", "--", ".pencils-down/lifecycle.json");
      git(work, "commit", "-q", "-m", "chore: record project branches as the repository default");
      git(work, "push", "-q", "-u", "origin", "chore/branch-strategy");
      return createPr({ head: "chore/branch-strategy", base: "main", title: "Record project branches as the default", labels: [], body: `Records the repository's default branch strategy.\n\nAI-Fingerprint: sha256:${fingerprint("main")}\n` });
    },
    async repositoryDefaultFile() {
      const file = join(work, ".pencils-down/lifecycle.json");
      return existsSync(file) ? readFileSync(file, "utf8") : null;
    },
    async installedText(path) {
      return readFileSync(join(clone, path), "utf8");
    },
  };
}
