---
feature: 88
slug: integration-branches
phase: po
---

# Integration branches vision

## Problem

The feature lifecycle assumes every phase pull request merges straight into `main`. That suits one person or a small team, but a larger team keeps a piece of work off `main` until it is complete: it branches the work from `main`, merges each step into that branch, and merges the branch into `main` only at the end. The lifecycle cannot run that way. When a phase merges into any branch other than `main`, GitHub leaves its phase issue open, so the next phase's gate never opens. The skills open pull requests against `main`, read earlier work from `main`, and protect only `main`. A team that wants its feature work reviewed and accepted before any of it reaches `main` has to leave the lifecycle to get it.

## Users

- **Teams of several developers**, who need a feature's work kept off `main` until it is complete and accepted.
- **Leads and reviewers**, who review each phase into the feature's own branch, then review the whole feature once more as it lands on `main`.
- **Solo users and small teams**, who keep merging every phase straight into `main` and should notice no change.

## Outcomes and measures

1. **A feature can run on its own project branch, end to end.** Measure: a full-mode feature started on a project branch goes from the PO vision through user acceptance with every phase pull request merged into that branch, and each phase's gate opens as the phase before it merges.
2. **Each feature chooses.** Measure: a feature can be started on a project branch or straight on `main`, whatever the repository's default; a repository can have one of each open at once, and the trunk feature behaves exactly as features do today.
3. **Nothing lands until it is accepted.** Measure: acceptance runs against the project branch, and the feature reaches `main` through one reviewed landing pull request that fails its required check while any phase, user acceptance included, is unfinished or in pushback.
4. **The project branch is as safe as `main`.** Measure: where the repository's GitHub plan allows it, init-repo protects project branches as it protects `main` (pull request, code-owner approval, the required checks, no force-push), and a direct push to one is refused.
5. **A project branch can be kept current.** Measure: the lifecycle describes how to bring `main` into a project branch, and the lifecycle's checks still pass afterwards.

## Scope

- One feature per project branch: starting the feature creates its branch from `main`, and landing it on `main` finishes the feature.
- Choosing trunk or a project branch when a feature starts, with a repository default that init-repo sets.
- Phases counting as done when their pull request merges into the project branch.
- Every phase, review, pushback and amendment working against the project branch, and reading earlier work from it.
- Acceptance on the project branch before landing, and the single reviewed landing pull request.
- Bringing `main` into a project branch.
- Protection for project branches in init-repo's GitHub settings.
- The repository's checks and its decision history working for pull requests into a project branch.

## Out of scope

- Changing the trunk flow, or making project branches the default for new repositories.
- Several features sharing one project branch.
- Release branches, hotfix branches or any other branching model.
- How a repository deploys its project branch for acceptance: that belongs to the repository's own architecture, not to Pencils Down.
- Feature flags, or other ways of hiding unfinished work on `main`.

## Research

- **GitHub ignores closing references outside the default branch.** GitHub's docs say that when a pull request targets any other branch, closing keywords are ignored, no links are created, and merging has no effect on the issues. Manually linked pull requests close their issues only on merges into the default branch. So the lifecycle has to record a phase's completion itself when its pull request merges into a project branch. Source: [Linking a pull request to an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue).
- **One rule can protect every project branch.** A repository ruleset targets branches by pattern and can require a pull request, a number of approvals, code-owner review and named status checks, block force pushes, and restrict deletion. `*` does not cross `/`, so a pattern such as `project/**/*` is needed for nested names. Rulesets add to classic branch protection, and where both define a rule the stricter one applies. They can be created through the REST API, `POST /repos/{owner}/{repo}/rulesets`. The docs read do not settle which GitHub plans offer rulesets on private repositories; this public repository on a personal account answers the rulesets API. Sources: [About rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets), [Available rules for rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets), [Creating rulesets for a repository](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository), [REST API: rules](https://docs.github.com/en/rest/repos/rules).
- **The decision history already follows the branch.** The Project Narrative action proposes each entry against the branch the decision merged into, and refreshes open proposals against their own base. Entries for phases merged into a project branch would therefore reach `main` only when the feature lands, and their evidence cites merge commits on the project branch, which stay reachable from `main` only if landing keeps that branch's history rather than squashing it. Source: [`action/github-action.mjs`](https://github.com/jamiemitchellconsultants/Narrative/blob/main/action/github-action.mjs) and [`action/github-refresh.mjs`](https://github.com/jamiemitchellconsultants/Narrative/blob/main/action/github-refresh.mjs) in the Narrative repository.
- **This is the integration-branch idea from Gitflow, without the rest of Gitflow.** Gitflow keeps a develop branch as an integration branch for features and adds release and hotfix branches; Atlassian now describes Gitflow as a legacy workflow. Sources: [Atlassian, Gitflow workflow](https://www.atlassian.com/git/tutorials/comparing-workflows/gitflow-workflow), [GitLab, What is GitFlow](https://about.gitlab.com/blog/what-is-gitflow/).
- **Long-lived branches cost more the longer they live.** DORA and AWS guidance find that work kept on long-lived branches needs bigger, harder merges and hides integration problems until late, and the Accelerate research ties working off trunk to higher delivery performance. One feature per project branch, regular syncs from `main`, and trunk as the default keep that cost bounded; teams that choose a project branch accept it in exchange for keeping unaccepted work off `main`. Sources: [DORA, Trunk-based development](https://dora.dev/capabilities/trunk-based-development/), [AWS, Keep feature branches short-lived](https://docs.aws.amazon.com/wellarchitected/latest/devops-guidance/dl.scm.2-keep-feature-branches-short-lived.html), [AWS, Advantages and disadvantages of the trunk strategy](https://docs.aws.amazon.com/prescriptive-guidance/latest/choosing-git-branch-approach/advantages-and-disadvantages-of-the-trunk-strategy.html), [Infobip, Trunk-based development vs feature branching](https://www.infobip.com/developers/blog/trunk-based-development-vs-feature-branching).

## In the PO's own words

This records what was said, not what was decided; the sections above it are the vision.

> The feature skills all seem to presume merges to main. That works for a single user or small team, but in a larger team work happens on a project or feature branch from main. Work is then carried out on branches from the project branch, merging back to the project branch until complete, and only then merging to main.
