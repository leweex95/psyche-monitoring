# Deployment and migration runbook

## Branching

Each feature starts from master and has one pull request targeting master. CI runs
unit tests, the TypeScript/Vite build and Playwright. A PR also gets a downloadable
offline preview artifact. Merging a reviewed PR advances production through the
publisher. A development deployment is an independent selection and needs no PR.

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

GitHub Pages has one site origin for these paths. A path is not a security
boundary. Only explicitly trusted repository branches may be selected for shared
development. That code has the same browser origin as production and can attempt
to contact the local monitor. Do not allow arbitrary PR refs or fork branches.
The CI preview is an offline artifact and is never published to Pages. An
isolated hosted preview requires a separately approved origin with no monitor
CORS authorization or production credentials. Keep the existing exact origin
and loopback checks unchanged. Do not add preview origins to the monitor.

The publisher checks the active master ruleset for at least one PR approval,
the verify status check, and restrictions on force pushes and deletion. It
requires production commits to be merge commits of merged PRs targeting master
and on its first-parent history. Historical direct pushes cannot be selected
for rollback.
Repository administrators must configure and review the ruleset, including
bypass permissions, and restrict the github-pages environment to master.
The workflow check cannot establish whether an administrator has bypass rights.
Use protected branches and require the latest CI result before merging.

## State and release operations

The GitHub deployment environment psyche-pages-release-journal holds release
records with both source SHAs, file hashes, benchmark evidence and artifact run
IDs. A record is created before Pages deployment and marked successful only
after the public manifest and files on both paths match. The Pages artifact
contains release.json with public pin metadata. Do not delete the journal or
manually publish Pages. Workflow-wide concurrency serializes planning through
verification. A changed journal or unfinished release stops a normal publication.

A production change builds the new approved master commit and restores the
selected development bytes. A development change restores the exact production
bytes. Restoration verifies every file against the journal, first from Pages and
then from the original Actions artifact if Pages is unavailable. Each successful
publication refreshes artifact retention. If both copies are unavailable or fail
hash checks, publication stops. Restore the original verified artifact from an
operator-controlled backup before retrying. Actions artifacts expire, so retain
a backup before extended periods of inactivity.

Run Publish monitoring environments from Actions with the workflow ref set to
master. The operations are

- development selects dev_ref, an exact refs/heads/... name. Optional dev_sha must
  be a full SHA reachable from that branch in this repository. Select the previous
  trusted SHA to roll back development.
- production selects the latest master commit. Pushes to master also select it.
- rollback-production takes prod_sha, a full SHA on first-parent master history.
- initialize creates the first journal entry using master and the pinned legacy
  development SHA. It is accepted only when no journal exists.
- recover republishes the latest journal entry and verifies both paths. Use it
  after an interrupted deployment or if the hosted site drifted.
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
2. Configure an active master branch ruleset requiring PR review, the verify
   check, no force pushes and no deletion. Disable bypasses as appropriate.
   Restrict github-pages to master. Confirm Pages uses GitHub Actions.
3. Before merging, freeze legacy deployments and disable the legacy Deploy
   workflow development preview workflow in Actions. Disabling it prevents
   pushes to the retained legacy branch from publishing its old workflow.
   Wait for any in-flight Pages deployment to finish. Do not delete the branch.
4. After the design review and successful CI, merge PR #51. The first push
   skips publication until initialization. Set the trusted ref variable if needed.
5. Manually run initialize from master. Check the release manifest, both URLs,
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
