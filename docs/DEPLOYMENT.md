# Deployment runbook

## Everyday deployment

- Merge a PR into master to deploy that merge to DEV automatically.
- Check **Deploy to production after merge** on the PR before merging to
  publish the same commit to PROD after the DEV deployment succeeds.
- To deploy an unmerged branch, open Actions → **Deploy selected branch to DEV**,
  select the branch and click **Run workflow**. The trusted publisher resolves
  the selected commit automatically. The request workflow must exist on that branch.
- To deploy master manually, open Actions → **Deploy PROD**, select master and
  click **Run workflow**. The latest master commit is selected automatically.

The DEV and PROD badges in the README link to the corresponding Actions runs.
A successful request is not a successful deployment. Check the final **Deploy
DEV** or **Deploy PROD** run and the public release.json for deployed commits.
GitHub suppresses most events generated using GITHUB_TOKEN. If automation
merges a PR without triggering DEV, use an approved GitHub App identity for
the merge or manually request DEV from master and dispatch PROD if desired.

## Hosting and security

The shared publish-pages.yml workflow assembles one Pages artifact with
production at /psyche-monitoring/ and development at /psyche-monitoring/dev/.
Both use their existing Vite base paths. Both builds publish only the allowlisted
AI Model Benchmark portfolio assets under ai-model-benchmark/. The checked-in
manifest pins the canonical Psyche commit and hashes of the workflow, guide,
recommendation and synthetic evidence. The build verifies those hashes. The
development release gate also executes the workflow in isolated n8n and records
run.json. Preserve operational telemetry and credentials outside both artifacts.
Independent pins can still produce different versions in DEV and PROD.

GitHub may report the removed legacy workflow as deleted after the migration
merge. Preflight accepts that state only after confirming its file is absent
from master. A present file or an active legacy publisher blocks publication.

GitHub Pages has one site origin for both paths. Any branch published to DEV
can run on the production origin and attempt to contact the local monitor.
Only select branches from this repository whose writers you trust. Fork
requests are rejected. The existing loopback and exact-origin controls remain
in force.

The publisher checks the active master ruleset, required verify check,
restrictions on force pushes and deletion, and the master-only Pages
environment. Production requires a merged PR on master’s first-parent history,
successful exact-head dashboard CI and no outstanding change requests.
Repository administrators must maintain these protections and review changes
to release workflows. Build jobs have read-only repository permissions.
The master-only deployment job holds Pages, OIDC and journal write permissions.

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

## Recovery

Run **Deploy PROD** from master and select recover to republish the latest
journal candidate after an interrupted deployment. Use recover-previous to
restore the last successful candidate if the interrupted candidate should be
abandoned. Recovery requires the existing journal and verified artifacts.
If both stored artifact copies are unavailable, restore the original bytes
through a separately reviewed workflow change. Never bypass hash checks.
