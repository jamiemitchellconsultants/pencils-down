---
feature: 88
slug: integration-branches
phase: analyst
sources: [01-vision.md]
---

# Integration branches behaviours

A full-mode `Feature` can run on its own `ProjectBranch` instead of on the default branch. Its `BranchStrategy` is chosen when it starts, with the repository's default as the recommendation. Every phase pull request merges into the `ProjectBranch`, and each `Phase` counts as done when its pull request merges there. User acceptance also happens on the `ProjectBranch`. The feature then reaches the default branch through one `LandingPullRequest`, which cannot merge while anything is unfinished or has changed since acceptance. A `SyncPullRequest` brings the default branch into the `ProjectBranch`. A trunk feature works exactly as it does today.

In these scenarios, "the default branch" means the `TargetRepository`'s default branch on `GitHub` (usually `main`), "a project feature" means a `Feature` whose `BranchStrategy` is project, and "a trunk feature" means one whose `BranchStrategy` is trunk. The architect chooses the `ProjectBranch`'s name; it cannot be `feature/<slug>`.

## Behaviours

### Outcome 1: A feature can run on its own project branch, end to end

**B1 (P1): Start on a project branch.** Given a `TargetRepository` whose project branches can be protected (B34) When the feature owner starts a full-mode `Feature` with the project `BranchStrategy` Then `StartFeature` creates the parent issue and one sub-issue per `Phase`, as it does today And creates the feature's `ProjectBranch` from the head of the default branch and pushes it And records the `BranchStrategy` and the `ProjectBranch` on the parent issue And `feature.mjs status --feature <n>` shows both.

**B2 (P1): The branch already exists.** Given a `ProjectBranch` name that already exists on `GitHub` When the feature owner starts a project feature, or moves a trunk feature (B18), that would use it Then the command refuses, naming the branch And creates no issue and no branch.

**B3 (P1): Phase pull requests target the project branch.** Given a project feature When any `PersonaSkill` opens its phase pull request, an amendment pull request or a review-feedback commit Then its working branch is made from the `ProjectBranch` And the pull request's base is the `ProjectBranch` And its body starts with `Closes #<sub-issue>`, as it does today.

**B4 (P1): A phase is done when it merges into the project branch.** Given a phase or amendment pull request whose body closes a sub-issue of a project feature When it merges into that feature's `ProjectBranch` Then the sub-issue is closed (Q2) And the next `Phase`'s `Gate` opens if nothing else holds it shut And `feature.mjs status --feature <n>` names the next `Phase`.

**B5 (P1): Only a merge closes.** Given a pull request into a `ProjectBranch` that names a sub-issue to close When it is closed without merging Then the sub-issue stays open.

**B6 (P1): Only the branch's own feature.** Given a pull request merged into a `ProjectBranch` whose body names an issue to close that is not a sub-issue of that branch's `Feature` When the merge is recorded Then that issue stays open And a comment on the pull request says which reference was ignored and why.

**B7 (P1): The wrong base fails the gate.** Given a phase or amendment pull request whose base is not its feature's base (the `ProjectBranch` for a project feature, the default branch for a trunk feature) When the `feature-gate` check runs on it Then the check fails, naming the base it expected.

**B8 (P1): Earlier work is read from the project branch.** Given a project feature When a `PersonaSkill` or feature-analyze reads earlier `FeatureArtefact`s, `ArchitectureDecisionRecord`s, the ontology or the `SteeringFile` for it Then it reads them from the `ProjectBranch`, not from the default branch.

**B9 (P1): Pushback and amendments work on the project branch.** Given a project feature When `Pushback` reopens an earlier `Phase` Then the sub-issue is reopened and labelled as it is today And the amendment pull request goes from `feature/<slug>/<phase>-amend` into the `ProjectBranch` And its merge closes the sub-issue again (B4) And `clear-pushback` works as it does today.

**B39 (P1): Teammates' fixes merge as they do on trunk.** Given a pull request into a `ProjectBranch` that is not a phase, amendment or `SyncPullRequest`, or a `ProjectNarrative` proposal, such as a teammate's fix When its checks run Then the `feature-gate` check treats it as it treats an ordinary pull request into the default branch, not as a phase pull request And its merge closes no sub-issue and changes no `Gate` And once the user `Phase` is done, its merge blocks landing as B25 describes.

**B10 (P2): A missed close can be recovered.** Given a phase pull request merged into a `ProjectBranch` whose sub-issue is still open, because the merge was not recorded When the feature owner runs `feature.mjs status --feature <n>` Then status names the merged pull request and the open sub-issue And gives the command that records it And that command closes the sub-issue only when it finds the pull request merged into the feature's own `ProjectBranch`.

**B11 (P1): The checks run on pull requests into a project branch.** Given a pull request into a `ProjectBranch` When it is opened or updated Then the `feature-gate`, AI-fingerprint, ontology lint and build checks the `Baseline` installs run on it, as they do on pull requests into the default branch And the AI-fingerprint footer is checked against the pull request's own base.

**B12 (P1): The fingerprint is computed against the feature's base.** Given a project feature When a `PersonaSkill` computes the AI-fingerprint footer, following the `SteeringFile` Then it uses the merge base with the `ProjectBranch`, not with the default branch.

**B13 (P1): The decision history follows the branch.** Given a decision-bearing phase pull request merged into a `ProjectBranch` Then `ProjectNarrative` proposes its entry as it does today, as a pull request into that `ProjectBranch` And the narrative-required label and Narrative section rules apply as they do for pull requests into the default branch.

### Outcome 2: Each feature chooses

**B14 (P1): Trunk features do not change.** Given a trunk feature, whether chosen or taken from the repository's default When any feature command, `PersonaSkill`, `Gate` or check runs for it Then it behaves exactly as it did before this feature (Q1).

**B15 (P1): Choosing when a feature starts.** Given a feature owner starting a full-mode `Feature` When the feature skill asks where it runs Then it offers trunk and project branch, recommending the repository's default And `StartFeature` takes the choice as an option And with no option it uses the repository's default, and with no repository default it uses trunk.

**B16 (P1): The repository's default.** Given init-repo running on a `TargetRepository` When the user chooses project branches as the repository's default `BranchStrategy` Then init-repo records that default in the repository And when the user makes no choice, the default is trunk And an existing recorded default is kept when init-repo runs again without a choice.

**B17 (P1): Trunk and project features side by side.** Given a trunk feature and a project feature open in the same `TargetRepository` When a phase of either one merges Then only that feature's sub-issue closes, and only that feature's `Gate` changes And each feature's phase pull requests keep their own base.

**B18 (P1): Moving a trunk feature to a project branch.** Given a full-mode trunk feature with at least one `Phase` not done and no open phase or amendment pull request When the feature owner moves it to a project branch Then a `ProjectBranch` is created from the head of the default branch and pushed And the parent issue records the new `BranchStrategy` and the `ProjectBranch` And the phases already merged stay on the default branch And every later phase pull request targets the `ProjectBranch` (B3) And when phases that change the system, such as the build, are already done, the move goes ahead and says which of them are already on the default branch and will not pass through the `LandingPullRequest`.

**B19 (P1): Moving with a pull request open.** Given a trunk feature with an open phase or amendment pull request When the feature owner moves it to a project branch Then the move is refused, naming the open pull request.

**B20 (P1): No move back to trunk.** Given a project feature When the feature owner asks to move it to trunk Then the move is refused And the reply says that the feature can be landed (B23) or abandoned instead.

**B21 (P1): Lite features run on trunk.** Given a feature owner starting a lite-mode `Feature` with the project `BranchStrategy`, or moving a lite feature to a project branch When the command runs Then it is refused And the reply says that lite features run on trunk, and that a lite feature promoted to full mode can then be moved (B18) And a project feature cannot be demoted to lite mode.

### Outcome 3: Nothing lands until it is accepted

**B22 (P1): Acceptance on the project branch.** Given a project feature in its user `Phase` When the user persona runs acceptance Then it accepts the `ProjectBranch` as deployed by the repository's own means And `05-acceptance.md` names the `ProjectBranch` and the commit that was accepted.

**B23 (P1): Opening the landing pull request.** Given a project feature When the feature owner asks to land it through the feature skill Then one `LandingPullRequest` is opened from the `ProjectBranch` into the default branch And its body starts with `Closes #<parent>` and ends with the AI-fingerprint footer And it carries no narrative-required label, because each phase's decisions are already recorded And the skill opens it and stops: it never merges it. It may be opened at any time; B24 to B27 decide when it can merge.

**B24 (P1): Unfinished phases block landing.** Given a `LandingPullRequest` When its `feature-gate` check runs while any `Phase`, user acceptance included, is not done or is in `Pushback` Then the check fails, naming each such `Phase`.

**B25 (P1): Changes after acceptance block landing.** Given a project feature whose user `Phase` is done When a pull request that is neither a `SyncPullRequest` nor a `ProjectNarrative` proposal merges into the `ProjectBranch` after that Then the `LandingPullRequest`'s check fails, naming that pull request And it passes again only once a user-phase amendment has merged after it, so what lands is what was accepted.

**B26 (P1): A sync does not reopen acceptance.** Given a project feature whose user `Phase` is done When a `SyncPullRequest` or a `ProjectNarrative` proposal merges into the `ProjectBranch` Then the `LandingPullRequest`'s check is not affected by it.

**B27 (P1): The landing check is never stale.** Given an open `LandingPullRequest` whose check has passed When `Pushback` reopens a `Phase`, or a pull request covered by B25 merges into the `ProjectBranch` Then the landing check is run again and fails (Q4) And a code-owner approval given before that does not let it merge.

**B28 (P1): Landing finishes the feature.** Given a `LandingPullRequest` whose check passes and which has the default branch's required approval When it merges into the default branch Then the parent issue is closed by its closing reference And `feature.mjs status --feature <n>` reports the feature as landed and done And every commit on the `ProjectBranch` is reachable from the default branch (Q5).

**B29 (P2): A landed branch takes no more work.** Given a project feature that has landed When a pull request into its `ProjectBranch` is opened Then the `feature-gate` check fails it, saying the feature has landed and new work needs a new `Feature`.

**B30 (P2): The branch is left in place.** Given a project feature that has landed Then the lifecycle does not delete its `ProjectBranch`, which stays protected from deletion (B32) And an admin may remove it, as an admin may bypass the default branch's protection.

### Outcome 4: The project branch is as safe as the default branch

**B31 (P1): One rule protects every project branch.** Given init-repo applying its `GitHub` settings to a `TargetRepository` whose `GitHub` plan offers rulesets When `ApplyGitHubSettings` runs Then one rule covers every `ProjectBranch` name, requiring a pull request, one code-owner approval and the `ai-fingerprint` and `feature-gate` checks And the default branch's protection is unchanged.

**B32 (P1): No force-push or deletion.** Given a protected `ProjectBranch` When anyone without the bypass the default branch allows pushes to it directly, force-pushes or deletes it Then `GitHub` refuses.

**B33 (P1): Running init-repo again.** Given a `TargetRepository` whose project-branch rule already exists When `ApplyGitHubSettings` runs again Then it updates that one rule to match B31 and creates no second rule And `--dry-run` shows the rule it would create or update, and changes nothing.

**B34 (P1): No protection, no project branches.** Given a `TargetRepository` whose `GitHub` plan does not let init-repo protect project branches When `ApplyGitHubSettings` runs Then it says that project branches cannot be protected and why, and applies everything else And it refuses to record project branches as the repository's default, keeping trunk And when the feature owner starts a project feature or moves a feature to a project branch there, the command refuses, says why, and says the feature can run on trunk.

### Outcome 5: A project branch can be kept current

**B35 (P1): Syncing is described.** Given a project feature When the feature owner asks the feature skill to bring the default branch into the `ProjectBranch` Then it makes a working branch from the `ProjectBranch`, merges the default branch into it and opens a `SyncPullRequest` into the `ProjectBranch` And a merge conflict is left for the people resolving it, with the conflicting files named And the `SyncPullRequest` is reviewed and merged like any other pull request into the `ProjectBranch`.

**B36 (P1): The checks pass after a sync.** Given a `SyncPullRequest` that brings in other features' `FeatureArtefact`s and `ArchitectureDecisionRecord`s from the default branch When the `feature-gate` and AI-fingerprint checks run on it Then they pass when those files' frontmatter is valid, and the `feature-gate` check does not treat it as a phase pull request And after it merges, the next phase pull request's `Gate` and checks behave as they did before the sync.

**B37 (P1): Syncing is never forced.** Given a `ProjectBranch` that is behind the default branch When a phase pull request or the `LandingPullRequest` is checked Then being behind does not fail the check And the lifecycle never syncs on its own or on a schedule.

**B38 (P2): Status shows how far behind.** Given a project feature When the feature owner runs `feature.mjs status --feature <n>` Then status says how many commits the `ProjectBranch` is behind the default branch.

## Quality attributes

**Q1 (outcome 2): Trunk is untouched.** The existing lifecycle tests pass unchanged. For a trunk feature, a test shows that `StartFeature`, status, gate, tick, handoff and pushback produce the same output and make the same `GitHub` calls as before, and that the phase pull request bases the skills name are unchanged.

**Q2 (outcome 1): Completion is recorded promptly.** A phase pull request merged into a `ProjectBranch` has its sub-issue closed within 5 minutes under normal `GitHub` Actions conditions. Recording the same merge twice changes nothing.

**Q3 (outcome 1): Least privilege.** The automation that records a phase merge can write only to issues and pull request comments. It acts only on merged pull requests into a `ProjectBranch`, and only on sub-issues of that branch's own `Feature`, and nothing a pull request from a fork contains runs with that permission.

**Q4 (outcome 3): A fresh landing check.** After `Pushback` is recorded, or after a pull request covered by B25 merges, the open `LandingPullRequest`'s check reports failing within 5 minutes.

**Q5 (outcome 3): Evidence survives landing.** After a test feature lands, every commit that was on its `ProjectBranch`, including each merge commit a `ProjectNarrative` entry cites, is reachable from the default branch.

**Q6 (outcome 4): Parity with the default branch.** A test compares the settings init-repo applies to the default branch and to project branches, and finds the same pull request, approval, required checks, force-push and deletion rules.

**Q7 (all): Portable.** Everything runs with the Node version and `gh` CLI the `LifecycleKit` already needs, on macOS, Linux and Windows, under every coding agent the `LifecycleKit` supports.

## Uncertainties

| # | Question | Decision | Decided by |
| --- | --- | --- | --- |
| U1 | Can a feature change its `BranchStrategy` after it starts? | Only from trunk to project, between phases, while no phase pull request is open (B18, B19). Phases already merged stay on the default branch. A project feature never moves back: it lands or is abandoned (B20). | User |
| U2 | Must acceptance be redone if the `ProjectBranch` changes after it? | Yes, except for a `SyncPullRequest`, so what lands is what was accepted (B25, B26). | User |
| U3 | Can a lite feature run on a project branch? | No. Project branches are full mode only; a lite feature is promoted first, then moved (B21). | User |
| U4 | What happens where rulesets are not available? | Project features are refused there, and init-repo will not record project branches as the default (B34). | User |
| U5 | Should open `ProjectNarrative` proposals into the `ProjectBranch` block landing? | No. Proposals are the repository's business, not the lifecycle's. | User |
| U6 | Do `ProjectNarrative` proposals merged after acceptance count as changes (B25)? | No. They add decision-history fragments only, and every decision-bearing phase produces one, so counting them would block every landing (B26). | Analyst's call |
| U7 | What are a project feature's states? | Started (the branch exists), then each `Phase` as today, accepted when the user `Phase` is done, and landed when the `LandingPullRequest` merges and closes the parent issue (B1, B22, B28). After landing, the branch stays but takes no more work (B29, B30). | Analyst's call |
| U8 | Does the landing check require the `ProjectBranch` to be up to date with the default branch? | No (B37). `GitHub` shows conflicts, and the default branch's own checks run on the merge result. Syncing is described, not enforced or scheduled, as the PO's handoff assumed. | Analyst's call |
| U9 | Does the `LandingPullRequest` carry the narrative-required label? | No (B23). Each phase's decision is already recorded, and landing decides nothing new. | Analyst's call |
| U10 | What closes the parent issue of a project feature? | The `LandingPullRequest`'s closing reference, which `GitHub` honours because it merges into the default branch (B28). In trunk, the user persona closes it by hand. | Analyst's call |
| U11 | Can project branches be deleted? | No, as for the default branch (B32). After landing, the branch is left in place, and an admin removes it when the team wants (B30). `GitHub`'s delete-after-merge setting cannot remove it. | User |
| U12 | Can every phase, review, pushback and amendment run against the `ProjectBranch` without changing what the personas do? | Their decisions do not change; only the base they branch from, target and read from does (B3, B8, B9, B12). | Analyst's call |
| U13 | What if a merge is never recorded, for example because the workflow did not run? | Status finds it and gives the command that records it (B10). | Analyst's call |
| U14 | Can a pull request into one `ProjectBranch` close another feature's issues? | No (B6, Q3). | Analyst's call |
| U15 | What happens to work proposed for a landed feature? | Its branch refuses new phase work (B29). Changing a landed feature is a new `Feature`, as it is for a finished trunk feature. | Analyst's call |
| U16 | What happens to a project feature that is abandoned? | The lifecycle does not prescribe it: Pencils Down is supportive, not prescriptive. The team closes the parent issue, as for a trunk feature, and an admin removes the branch if they want to (B30). | User |
| U17 | Several features on one branch, release and hotfix branches, deploying a `ProjectBranch`, feature flags | Out of scope. | Vision (out of scope) |
| U18 | Branch name, ADR numbering across parallel branches, the landing merge method, how a merge into a `ProjectBranch` is recorded, and where the repository's default is stored | For the architect. B28 and Q5 rule out a landing merge that drops the branch's commits. | Deferred to architect |
| U19 | What else merges into a `ProjectBranch` during a feature? | Teammates' fixes, which merge as they would into the default branch on trunk (B39). Before acceptance they affect no phase; after it they block landing (B25). | User |
| U20 | Could a pull request presented as a `SyncPullRequest` also carry new changes after acceptance and so avoid B25? | Yes. Accepted as an edge case; the reviewer of the sync is the safeguard, and the lifecycle does not inspect a sync's contents. | User |
| U21 | Can a feature move to a project branch after its build is on the default branch? | Yes. The lifecycle supports rather than prescribes, so the move is allowed and says what is already on the default branch (B18). | User |

## Terms

New ontology terms this feature introduces:

- `BranchStrategy`: where a `Feature` runs, either trunk or project.
- `ProjectBranch`: the long-lived branch a project feature runs on, made from the default branch.
- `LandingPullRequest`: the one pull request that brings a project feature from its `ProjectBranch` into the default branch.
- `SyncPullRequest`: a pull request that brings the default branch into a `ProjectBranch`.
- `MoveToProjectBranch`, `RecordPhaseMerge`, `SyncProjectBranch` and `LandFeature`: the use cases.
