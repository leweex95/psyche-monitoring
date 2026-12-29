# Deployment and migration runbook

## Branching

Each feature starts from master and has one pull request targeting master. CI runs
unit tests, the TypeScript/Vite build and Playwright. A PR also gets a downloadable
offline preview artifact. Every merged master PR automatically selects its
merge SHA for DEV. PROD remains independently pinned unless explicitly
authorized. Trusted feature branches can still be selected for DEV before merge.
A delayed merge event cannot move a master-based DEV pin backwards.

## Owner approval and production opt-in

For automatic production release, before merging, the repository owner (`leweex95`, GitHub account ID 74991597)
comments `/approve-release <full PR head SHA>` after reviewing changes and CI.
Repeat after new commits; `/revoke-release <full PR head SHA>` cancels approval.
Only an unedited owner comment created strictly before merging counts. This
is not an independent review; agents using the owner account act on the owner's
authority. Outstanding requests for changes still block publication. A PR lacking
owner approval may merge under GitHub rules but cannot publish to production.
The approval is separate from automatic production release authorization.
An owner-initiated manual production dispatch supplies release authorization
for its exact selected master SHA. It still requires a merged PR, successful
exact-head CI, no outstanding change requests, and all publisher checks.

The PR template leaves **Deploy to production after merge** unchecked. To opt in,
check it and have a repository maintainer or administrator comment
`/authorize-production <full PR head SHA>` on the PR before merging. Repeat the
command after any new commit. The command must precede the merge timestamp.
To revoke it before merge, comment
`/cancel-production <full PR head SHA>`. Commands must be unedited. The latest
authorized command for that head wins. Checkbox edits alone grant no authority.
The publisher rechecks authorization, merged PR identity, review and CI before
publishing. A failed eligibility check stops the release. Automatic releases
must advance the production pin on master’s first-parent history. The publisher
checks this during planning and again before publication. A changed journal
invalidates the plan. Explicit manual rollback remains available.

Approved automation may use the same commands from a bot account explicitly
listed in the repository Actions variable RELEASE_AUTOMATION_LOGINS, a JSON
array of exact GitHub bot logins. Repository administrators control this list.
Leave it unset if no bot is approved. The automatic event uses trusted base
workflow code and never checks out a PR head for authorization. The existing
manual production operation remains available for an eligible master SHA.
GitHub suppresses most workflow events created with GITHUB_TOKEN. If automation
merges a PR with that token, use an approved GitHub App identity that produces
the merge event, or use the manual production operation after verifying the
eligible SHA. Do not grant the publisher a personal access token.

The development page shows the published pins from release.json and reads
public GitHub repository metadata for current master, commit comparisons and
the latest 20 completed publisher runs. The comparison uses master as the base
and the development pin as the head. It reports commits unique to development
and commits missing from development, including when histories diverge.
The production-to-master comparison reports merged, unreleased commits and
flags divergent production history. Unavailable comparisons remain unknown.
The latest completed release attempt determines health. Successful no-op
merge events are ignored, and a later successful deployment clears earlier
failures. Results link to Actions. GitHub API
limits or outages can make comparisons and run history unavailable. The page
refreshes every ten minutes and supports manual refresh. No monitor data or
credentials are sent to GitHub.

PR #51 contains the executive overview changes and this migration after reconciling
with master. PR #48 remains an independent, unmerged feature PR targeting master.
The legacy feature/workflow-control-dev branch remains available until the
migration and rollback have been verified end to end. Review its remaining changes
before retiring it. Its pinned bootstrap commit is bff21143b5f4d607beb2d2b75446889469d43f55.

## Hosting and security

One workflow, .github/workflows/deploy.yml, assembles one Pages artifact with
production at /psyche-monitoring/ and development at /psyche-monitoring/dev/.
Both use their existing Vite base paths. Synthetic benchmark assets are excluded
from production. Development retains verified n8n synthetic evidence and its
original Actions run link. No private telemetry or credentials belong in either
artifact.

GitHub may report the removed legacy workflow as deleted after the migration
merge. Preflight accepts that state only after confirming its file is absent
from master. A present file or an active legacy publisher blocks publication.

GitHub Pages has one site origin for these paths. A path is not a security
boundary. Only explicitly trusted repository branches may be selected for shared
development. That code has the same browser origin as production and can attempt
to contact the local monitor. Do not allow arbitrary PR refs or fork branches.
The CI preview is an offline artifact and is never published to Pages. An
isolated hosted preview requires a separately approved origin with no monitor
CORS authorization or production credentials. Keep the existing exact origin
and loopback checks unchanged. Do not add preview origins to the monitor.

The publisher checks active master rules requiring a PR (zero independent approvals is supported),
strict up-to-date `verify` status checks, and restrictions on force pushes and
deletion. It requires the SHA to be on master’s first-parent history and to
match GitHub’s merged PR tip. GitHub reports that tip for merge, squash and
rebase merges. The publisher also checks for SHA-bound pre-merge owner approval of the
PR head, no outstanding requests for changes, and successful pull-request CI from
`.github/workflows/ci.yml`. These checks run during planning and again before
publishing. Direct pushes and unreviewed historical PRs cannot be selected.
Repository administrators must configure and review the ruleset, including
bypass permissions, and restrict the github-pages environment to master.
The workflow check cannot establish whether an administrator has bypass rights
or inspect the environment’s deployment restrictions. Review those settings
in GitHub before activation. Require owner review of workflow changes and disable
unneeded bypasses. The rules endpoint only returns active rulesets, so legacy
branch protection alone does not satisfy this preflight.

At the corrective review, master had no active ruleset, PR #52 had no
recorded owner approval, and the Pages environment permitted the legacy branch.
Initialization against that exact master therefore fails closed. A reviewed,
CI-passing PR #51 merged under the configured rules provides the first eligible
production tip. A squash merge is supported. Keep the owner approval check intact.
Use protected branches and require the latest CI result before merging.

## State and release operations

The GitHub deployment environment psyche-pages-release-journal holds release
records with both source SHAs, file hashes, benchmark evidence and immutable
artifact IDs and run IDs. Each operation has a unique run-and-attempt release ID.
A record is created before Pages deployment and marked successful only
after the public manifest and files on both paths match. The Pages artifact
contains release.json with public pin metadata. Do not delete the journal or
manually publish Pages. Workflow-wide concurrency serializes planning through
verification. A changed journal or unfinished release stops a normal publication.

A production change builds the new approved master commit and restores the
selected development bytes. A development change restores the exact production
bytes. Restoration verifies every file against the journal, first from Pages and
then from the recorded Actions artifact ID if Pages is unavailable. Each
successful publication uploads fresh artifacts. If both copies are unavailable
or fail hash checks, publication stops. Actions artifacts expire. Operators
should retain verified copies and journal metadata before extended inactivity.
There is no automatic backup import. If both copies are lost, recovery requires
an operator-reviewed restoration of the original bytes with the recorded hashes
through a separately reviewed workflow change. Do not bypass hash checks.

Run Publish monitoring environments from Actions with the workflow ref set to
master. The operations are

- development defaults to refs/heads/master when dev_ref is blank. The ref must
  be explicitly trusted. Optional dev_sha must
  be a full SHA reachable from that branch in this repository. Select the previous
  trusted SHA to roll back development.
- production is the default. Run the workflow from master and leave prod_sha
  blank to release the selected master commit. The owner dispatch authorizes
  that SHA. Optionally enter a full eligible master SHA to select another
  commit. Other actors still need pre-merge owner approval. CI and merged-PR
  checks remain mandatory.
- rollback-production requires prod_sha, a previously eligible master commit on
  first-parent history. The same authorization and CI checks apply.
- initialize requires prod_sha for the first production pin and uses the pinned
  legacy development SHA. It is accepted only when no journal exists.
- recover republishes the latest candidate as a new journal entry and verifies
  both paths. Use it after an interrupted deployment or if the hosted site drifted.
  The prior record remains available for audit.
- recover-previous restores the last successful entry if the latest release is
  unfinished and the candidate should be abandoned. It requires a prior success.

By default the trusted ref allowlist contains only
refs/heads/feature/workflow-control-dev. Set the repository Actions variable
TRUSTED_DEV_REFS to a JSON array of exact trusted branch refs, for example
["refs/heads/feature/workflow-control-dev","refs/heads/feature/my-reviewed-work"].
Only repository administrators should manage this variable. Include the legacy
ref during initialization. A branch ref is resolved to a SHA through the
repository API before any code is checked out. Branch writers must be trusted
with the shared Pages origin.

Build jobs have read-only repository permissions and do not receive production
environment secrets. The deployment job runs only from master and executes
trusted publisher code. It receives Pages, OIDC and deployment-journal write
permissions. The separate build jobs do not share a filesystem. Workflow
permissions and environment restrictions must also be enforced in GitHub
settings.

## Activation checklist

1. Review PR #51 and its required CI, including the release tests and browser
   tests. Review PR #48 separately and leave it open.
2. Configure an active master branch ruleset requiring a PR, the strict
   up-to-date verify check, no force pushes and no deletion. Disable bypasses
   as appropriate. Confirm Pages uses GitHub Actions.
3. Before merging, freeze legacy deployments and wait for in-flight Pages
   deployments to finish. Disable the legacy Deploy workflow development preview
   workflow in Actions. Remove the legacy branch policy from github-pages,
   leaving only the master branch policy. Do not delete the branch.
4. After design review and successful CI, record owner approval of the exact PR head and merge PR #51 without release opt-in.
   Set the trusted ref variable if needed. Automatic releases require an
   initialized journal and the workflow already installed on master.
5. Manually run initialize from master with the eligible production SHA. Check the release manifest, both URLs,
   the development benchmark evidence and authorized local connectivity. Verify
   the production and development SHAs match the intended commits.
6. Run a trusted development selection and confirm production file hashes stay
   unchanged. Run a production deployment and confirm development hashes and
   evidence stay unchanged. Exercise rollback of each environment and recovery
   with a controlled interrupted release. Check Actions and the journal.
7. Only after successful end-to-end verification and rollback, review remaining
   legacy branch differences and decide when to retire the branch.

The CI release tests exercise pin transitions, stale overlapping plans, failed
journal entries, recovery, rollback, artifact integrity and path assembly using
synthetic data. Live Pages deployment, GitHub protection settings and private
monitor connectivity require the activation checks above.
