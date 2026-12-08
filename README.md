# Psyche Monitoring

Browser-only provider benchmark observatory for Psyche. No agent conversations, API credentials, raw prompts or automatic uploads.

## Local development

Node 22.12+; run `npm install`, `npm run dev`, `npm test`, `npm run build`. Browser tests: `npx playwright install chromium`, then `npm run test:browser`.

## Import reports

Open the dashboard and import one or more JSON files from Psyche's ignored `evals/results/n8n-provider/<run-id>/report.json`, or paste the n8n Attention / Fixture Report output. The schema v1 projection is held in browser memory only. Reload clears imported data. The example uses fabricated fixture data; it is never combined with imported history. No report is sent to a server. Import synthetic benchmark reports only, not personal data.

Fixture and live results are distinct; missing metrics are unavailable, not zero. Historical comparison requires matching contract, groups and runner hash. Live dispatch remains disabled. The fixture control plane uses authenticated GitHub Actions dispatch and a fixed fixture contract.

## Deployment

In repository Settings > Pages, select GitHub Actions as the source once. The master workflow builds, tests and publishes the static dist directory. Never commit actual local reports or secrets. CI screenshots are available as workflow artifacts.

## Connected fixture execution

Create a fine-grained token restricted to `leweex95/psyche` with Actions read/write and Contents read (metadata read automatically included). Enter it into Experiment execution; it remains in tab memory only, never persisted or included in public history requests. Approve the public synthetic fixture publication and click Run n8n fixture. The dashboard dispatches only the fixed main workflow and tracks the correlated run and job steps, then fetches the matching published report from Psyche's monitoring-results branch. It does not expose a local machine or accept arbitrary commands. The first public history load is automatic; refresh can be triggered manually. Clearing local history does not delete published reports. Hosted runner progress is step-level, not individual probe telemetry. Actual private/live reports are imported locally until a private execution boundary is available. Tests mock all GitHub requests; no real token or dispatch in frontend CI.

## Private local operator

For live runs use the local checkout of Psyche and a sibling checkout of this repository, then run Psyche's `integrations/n8n/start-monitoring.ps1`. Its `-AllowLive` option enables the host live gate; the UI still requires explicit per-run authorization and validates profiles and request/token budgets. Open http://127.0.0.1:8765/psyche-monitoring/. The same frontend switches to the loopback-only operator, loads private benchmark history and tracks actual probe records. It makes no GitHub API calls in this mode. TextGenHub stays excluded under mandatory output-token enforcement. Public Pages cannot access or execute private live runs.

## Native workflow monitoring

The private operator polls actual n8n lifecycle metadata and durable probe records every two seconds. Select nodes to inspect observed timestamps, follow the active node, filter individual probes, and inspect connection freshness. A node finish does not imply provider success. Unobserved and stale states are explicit. Only the dashboard-owned isolated benchmark instance is monitored; existing independent n8n editor sessions are not accessed. Public Pages tracks GitHub job/step progress and native node/probe metadata from explicitly dispatched hosted synthetic fixtures. The isolated main-only publisher updates a dedicated metadata branch approximately every 10 seconds; the browser polls every 6 seconds and rejects snapshots belonging to other runs or attempts. The user's token stays in tab memory; local private events are never uploaded.

## Workflow-first monitoring

The production dashboard has no example runs or fabricated metrics. The inventory lists the two versioned n8n exports (provider reliability and safety degraded-mode). Each selected workflow shows its latest recorded trigger and matching validated output; a failed/latest run without an output never reuses an older report. Public catalog refresh is five minutes without a token to respect GitHub API limits, twelve seconds with a scoped token, and manual on demand. Hosted safety dispatch publishes only aggregate offline controlled-fault results and allowlisted native node/probe metadata; private local safety execution exposes the same native observations locally. Switching between workflow tabs preserves in-session tracking. Test fixtures live exclusively under tests. Actual fixture runs remain explicitly labeled as simulated provider outcomes.


## Primary private operations console (M8)

The public Pages site is a portfolio/hosted offline demonstration, not a connection to your machine. The private console at http://127.0.0.1:8765/psyche-monitoring/ uses the existing n8n instance through Psyche's updated direct monitoring launcher. Start n8n with Psyche's start.ps1 and the monitoring launcher separately. Connect once with an n8n API key (memory only). Discover actual workflows, follow independent executions and native node evidence, inspect exact matching outputs, compare compatible reports and review local persisted alerts. Unrelated workflow payloads are not retrieved. Managed copies are created/published only after explicit approval; optional native daily schedules run offline. Live mode requires both host opt-ins and per-run budget authorization. No production examples or fabricated metrics.
