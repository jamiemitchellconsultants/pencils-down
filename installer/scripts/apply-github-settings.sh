#!/usr/bin/env bash
# Applies the repository settings that live on GitHub rather than in files:
#   - labels: narrative-required (and no-build-check for a .NET stack), plus the feature lifecycle
#     labels: feature, side-issue, pushback, gate-override and phase:<persona>
#   - Actions workflow permissions (Project Narrative opens proposal PRs)
#   - branch protection on the default branch: PR required, one code-owner approval,
#     `feature-gate` required (it runs the AI-fingerprint and ontology checks too), no
#     force-push/deletion
#   - one ruleset, "pencils-down project branches", giving every project/* branch the same rules.
#     It is found by name, so a second run updates it. Where GitHub offers no rulesets the script says so and why, and everything else is still applied.
#     The last line it prints for it is "project-branch ruleset: applied", "... : dry run" or
#     "... : not available: <why>"; init-repo reads that line.
#
# --admin-bypass says whether repository admins can merge past those rules, on the default branch and
# on project branches. It has no default: on weakens the protection, and off stops an only code owner
# from merging their own pull requests, so the owner chooses.
#
# Usage: apply-github-settings.sh --repo <owner/name> --admin-bypass on|off [--branch main] [--stack dotnet|none] [--dry-run]
#
# The branch must already exist on the remote. This changes shared state, so run it only after the
# user has agreed to it.
set -euo pipefail

repo=""; branch="main"; stack="dotnet"; bypass=""; dry=0
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) repo="${2:?--repo needs a value}"; shift 2 ;;
    --branch) branch="${2:?--branch needs a value}"; shift 2 ;;
    --stack) stack="${2:?--stack needs a value}"; shift 2 ;;
    --admin-bypass) bypass="${2:-}"; shift; [ $# -eq 0 ] || shift ;;
    --dry-run) dry=1; shift ;;
    *) echo "apply-github-settings: unknown option $1" >&2; exit 1 ;;
  esac
done
[ -n "$repo" ] || { echo "apply-github-settings: --repo is required" >&2; exit 1; }
# actor_id 5 is the repository admin role.
case "$bypass" in
  on) enforce_admins=false; bypass_actors='[{"actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "always"}]' ;;
  off) enforce_admins=true; bypass_actors='[]' ;;
  *) echo "apply-github-settings: --admin-bypass must be on or off: can repository admins merge without a code owner's approval or with a failing check?" >&2; exit 1 ;;
esac

do_gh() {
  echo "  gh $*"
  if [ "$dry" -eq 0 ]; then gh "$@"; fi
}

echo "Labels"
do_gh label create narrative-required -R "$repo" --force \
  --description "Decision-bearing PR: captured by Project Narrative on merge" --color 5319e7
if [ "$stack" = "dotnet" ]; then
  do_gh label create no-build-check -R "$repo" --force \
    --description "Skip the build/test job for a PR that touches build paths but needs no build" --color cfd3d7
fi

lifecycle_label() {
  do_gh label create "$1" -R "$repo" --force --description "$2" --color "$3"
}
lifecycle_label feature "Parent issue of a feature in the persona workflow" 0e8a16
lifecycle_label side-issue "Noticed during a feature and parked instead of worked on" fbca04
lifecycle_label pushback "An earlier feature phase reopened by a later role" d93f0b
lifecycle_label gate-override "Bypasses the feature-gate check; give the reason in the Narrative sections" b60205
for persona in po analyst architect dev user; do
  lifecycle_label "phase:$persona" "Feature phase owned by the $persona" 1d76db
done

echo "Actions workflow permissions"
do_gh api -X PUT "repos/$repo/actions/permissions/workflow" \
  -f default_workflow_permissions=write -F can_approve_pull_request_reviews=true

echo "Branch protection on $branch"
protection=$(cat <<JSON
{
  "required_status_checks": {"strict": false, "contexts": ["feature-gate"]},
  "enforce_admins": $enforce_admins,
  "required_pull_request_reviews": {
    "required_approving_review_count": 1,
    "require_code_owner_reviews": true,
    "dismiss_stale_reviews": false
  },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
)
echo "  gh api -X PUT repos/$repo/branches/$branch/protection --input - <<< (protection JSON)"
if [ "$dry" -eq 1 ]; then printf '%s\n' "$protection"; fi
if [ "$dry" -eq 0 ]; then
  printf '%s' "$protection" | gh api -X PUT "repos/$repo/branches/$branch/protection" --input - \
    --jq '{checks: .required_status_checks.checks, enforce_admins: .enforce_admins.enabled, codeowners: .required_pull_request_reviews.require_code_owner_reviews}'
fi
echo "Ruleset for project branches"
ruleset=$(cat <<JSON
{
  "name": "pencils-down project branches",
  "target": "branch",
  "enforcement": "active",
  "conditions": {"ref_name": {"include": ["refs/heads/project/*"], "exclude": []}},
  "bypass_actors": $bypass_actors,
  "rules": [
    {"type": "pull_request", "parameters": {
      "required_approving_review_count": 1,
      "require_code_owner_review": true,
      "dismiss_stale_reviews_on_push": false,
      "require_last_push_approval": false,
      "required_review_thread_resolution": false
    }},
    {"type": "required_status_checks", "parameters": {
      "strict_required_status_checks_policy": false,
      "required_status_checks": [{"context": "feature-gate"}]
    }},
    {"type": "non_fast_forward"},
    {"type": "deletion"}
  ]
}
JSON
)
echo "  gh api repos/$repo/rulesets (create, or update the one named \"pencils-down project branches\") --input - <<< (ruleset JSON)"
if [ "$dry" -eq 1 ]; then
  printf '%s\n' "$ruleset"
  echo "project-branch ruleset: dry run"
elif existing=$(gh api "repos/$repo/rulesets?per_page=100" --jq '.[] | select(.name == "pencils-down project branches") | .id' 2>&1); then
  if [ -n "$existing" ]; then
    method=PUT; endpoint="repos/$repo/rulesets/$existing"
  else
    method=POST; endpoint="repos/$repo/rulesets"
  fi
  if result=$(printf '%s' "$ruleset" | gh api -X "$method" "$endpoint" --input - 2>&1 >/dev/null); then
    echo "project-branch ruleset: applied"
  else
    echo "project-branch ruleset: not available: $result"
    echo "  Project branches cannot be protected here, so project features will be refused and features run on trunk."
  fi
else
  echo "project-branch ruleset: not available: $existing"
  echo "  Project branches cannot be protected here, so project features will be refused and features run on trunk."
fi
echo "Done."
