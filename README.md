# Psyche Monitoring

[![DEV deployment](https://github.com/leweex95/psyche-monitoring/actions/workflows/deploy-dev.yml/badge.svg?branch=master)](https://github.com/leweex95/psyche-monitoring/actions/workflows/deploy-dev.yml) [![PROD deployment](https://github.com/leweex95/psyche-monitoring/actions/workflows/deploy.yml/badge.svg?branch=master)](https://github.com/leweex95/psyche-monitoring/actions/workflows/deploy.yml)

[PROD](https://leweex95.github.io/psyche-monitoring/) · [DEV](https://leweex95.github.io/psyche-monitoring/dev/) · [Deployment guide](docs/DEPLOYMENT.md)

## Evidence and navigation

The four workspace sections use shareable paths. Operations incident history
and execution history use `?view=incidents` and `?view=history` respectively.
Reload and browser Back/Forward restore the selected view.

Counts and empty results require a current, connected monitor response.
Loading, unavailable, failed and stale evidence are shown separately. Use
Retry connection after checking the local monitoring service and the browser's
local network access. Connection settings remain available while disconnected.
Retrying a connection never launches a workflow or authorizes provider calls.

The pre-beta browser tests use intercepted synthetic responses. They do not
verify real n8n execution or provider billing.

## Monitoring workspace

The [development dashboard](https://leweex95.github.io/psyche-monitoring/dev/) connects to the authorized local monitor on the operator's computer. The same console is available at `http://127.0.0.1:8765/psyche-monitoring/`. The hosted page requires the running local service for operational evidence. Private telemetry is not uploaded to Pages.

The four sections are Product Overview, Model Evaluation, Unit Economics and Operations. Connection and installation controls are under the settings icon. See the [M1 verification report](docs/M1-COMPONENT-MAP.md) for the component mapping, screenshots and acceptance evidence.

## Local development

Develop on a feature branch and open one PR against `master`. After the deployment
migration is activated, select a trusted branch using the manual development
operation in the [deployment runbook](docs/DEPLOYMENT.md). The shared preview is
at `https://leweex95.github.io/psyche-monitoring/dev/`. PRs produce offline
preview artifacts in CI. Private operations use the exact local monitor origin
described below.

Daily provider checks are installed locally from Connection & settings after the
matching Psyche monitor is updated. The n8n host requires live, TextGenHub,
unattended TextGenHub and daily-probe opt-ins. The dedicated DeepSeek status
check uses a fixed short prompt and an eight-token output limit. The daily probe
permits one short request per provider per UTC day. TextGenHub browser token
counts are local estimates. Missing measurements remain unavailable.

For a private development review using the running local monitor, run `npm run dev:local` on the Windows host. This builds the current branch and opens an isolated Chrome window that serves the development assets in that window only. API requests go directly to the existing `127.0.0.1:8765` service. Close the window to end the preview. The normal dashboard and its deployed assets remain unchanged.

Run `npm run verify:local` for a read-only browser check of the displayed inventory, filters and inspector against the local service. These commands require Chrome and the running monitor. They do not launch any workflows automatically. Console dispatch remains subject to the existing authorization and browser admission checks.

Node 22.12+; run `npm install`, `npm test`, `npm run build`. Browser tests: `npx playwright install chromium`, then `npm run test:browser`. Authored synthetic fixture data is restricted to tests; browser CI does not establish real provider or local-machine acceptance.

## Owner dashboard

Use a local Psyche checkout with this repository checked out beside it. Start n8n and the monitoring service in separate PowerShell terminals:

```powershell
powershell -ExecutionPolicy Bypass -File .\integrations\n8n\start.ps1
powershell -ExecutionPolicy Bypass -File .\integrations\n8n\start-monitoring.ps1
```

Open \`http://127.0.0.1:8765/psyche-monitoring/\` on the computer running the local monitor. Use the settings icon to connect the existing n8n API key. Windows protects the key with DPAPI. Use Connection & settings → Disconnect to remove the saved key. The hosted development dashboard requires the authorized local monitor for live evidence.

Install versioned managed workflows through the UI. The service creates separate copies and never overwrites unrelated workflows. The inventory includes provider reliability, degraded safety, live TextGenHub safety, local retrieval and nine model-evaluation workflows. The registered evaluation catalog distinguishes engine capabilities from available native adapters; an unavailable adapter is not executable.

Run eligible workflows independently in n8n or from the monitoring UI. Paid provider runs require both launchers' explicit `-AllowLive` host opt-in, per-run authorization, a valid tariff and monetary policy, and a permitted server-side reservation. TextGenHub requires `-AllowTextGenHub` on the n8n launcher; optional unattended execution additionally requires `-AllowTextGenHubUnattended`. TextGenHub output-length and format targets are advisory, not hard token caps. No paid schedules or automatic paid retries. Scheduled browser evaluations share an exclusive lease; waiting is not model progress, and uncertain claims are never silently retried. Actual throughput is unverified. Local retrieval and longitudinal R4 need a separately provisioned supported local embedding model.

## Workflow definitions

Double-click any discovered workflow card to open its n8n editor. The selected workflow also has an Open in n8n link. The editor uses the n8n port configured for the local monitor.

The monitor retains execution-relevant definition fingerprints and first/last observation times locally. A workflow keeps its n8n ID when edited. The inventory flags multiple observed definitions, and execution history identifies the saved definition where n8n supplies it. Historical comparisons require matching known fingerprints as well as compatible workload contracts. Older or unavailable snapshots remain unknown. Modified managed definitions remain visible, with execution controls and unverified outputs restricted until the trusted definition is restored.

## Evidence and FinOps

The console discovers real n8n workflows and executions, follows observed native node/case/request progress, and displays only validated outputs correlated to the exact execution. Missing, stale, interrupted and unobserved evidence stays explicit. Unrelated workflow payloads are not retrieved. The private history, alerts and compatible comparisons use validated observed evidence, not CI fixture reports.

FinOps exposes retained provider usage, estimated cost, pricing provenance and per-probe token subsets when reported, including cache and reasoning counts. Missing usage and actual charges remain unavailable, never zero. Flat USD tariff estimates are not invoices; cache-tiered pricing and invoice reconciliation are not implemented. Browser/subscription and local compute charges are not inferred from zero marginal API charge. Budget settings and preflight quotes use conservative durable reservations; a token cap alone is not a billing guarantee. The optional aggregate reservation ceiling includes retained reservations across UTC days. Do not reset the ledger or increase an acceptance ceiling to obtain a passing quote.

Refer to Psyche's [provider architecture](https://github.com/leweex95/psyche/blob/main/docs/PROVIDER_ARCHITECTURE.md) and [testing criteria](https://github.com/leweex95/psyche/blob/main/docs/TESTING.md) for the execution contract and acceptance procedure. Target Windows installation, actual inference and provider billing remain separate from fixture CI.

## Deployment

In repository Settings > Pages, select GitHub Actions as the source. See the
[deployment runbook](docs/DEPLOYMENT.md) for protection rules, initialization,
manual deployments and recovery. The public bundle contains no private reports or
credentials. A local Psyche monitor is required to populate it; the static site
alone cannot access n8n.

Historical local fixture bridge (PR #2) has been superseded by the native n8n monitor and owner-authored Pages dashboard. The old fixture dispatch UI and public report synchronization remain retired. Browser tests verify that untrusted origins cannot access local monitoring.

Historical controlled-evaluation UI (PR #11) is superseded by the read-only evaluation registry and native execution/result comparisons (notably #18 and #20). Registry capability is not execution permission; there is no separate subprocess launcher or fabricated historical comparison. Browser acceptance guards the registry and rejects use of retired direct evaluation routes.

Historical M5 dashboard panel (PR #12) is superseded by the native workflow launch dialogs and existing provider-budget controls. No separate M5 direct subprocess, implicit browser consent, or paid fallback is exposed. The browser regression checks revocable explicit TextGenHub launch consent and the exact native launch payload; the old four-sample smoke is not claimed complete.

### Workflow FinOps

The local FinOps page shows retained workflow and provider usage with cache hit, cache miss, output and reasoning token coverage. Open a priced probe to see the versioned per-million rates and estimated category costs. Billing remains unavailable without provider invoice evidence. Existing synthetic memory experiments are observed read-only when the monitor shares the configured local memory report directory. Workflows without reported usage remain unavailable.

