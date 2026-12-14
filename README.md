# Psyche Monitoring

Private, same-origin native n8n operations console for Psyche. Public Pages is an access notice only: it never loads reports, fixture history, remote execution controls or private data. No prompts, conversations, API credentials or operational reports are published.

## Local development

Node 22.12+; run `npm install`, `npm test`, `npm run build`. Browser tests: `npx playwright install chromium`, then `npm run test:browser`. Authored synthetic fixture data is restricted to tests; browser CI does not establish real provider or local-machine acceptance.

## Private local console

Use a local Psyche checkout with this repository checked out beside it. From Psyche, start the n8n instance and monitoring service in separate PowerShell terminals:

```powershell
powershell -ExecutionPolicy Bypass -File .\integrations\n8n\start.ps1
powershell -ExecutionPolicy Bypass -File .\integrations\n8n\start-monitoring.ps1
```

Open [the exact loopback console](http://127.0.0.1:8765/psyche-monitoring/). In n8n Settings > n8n API, create a key with workflow/execution read access and workflow create/activate access only if installing managed copies. Enter the key in Connection & settings; it remains in backend memory. No public API calls are made in private mode.

Install versioned managed workflows through the UI. The service creates separate copies and never overwrites unrelated workflows. The inventory includes provider reliability, degraded safety, live TextGenHub safety, local retrieval and nine model-evaluation workflows. The registered evaluation catalog distinguishes engine capabilities from available native adapters; an unavailable adapter is not executable.

Run eligible workflows independently in n8n or from the monitoring UI. Paid provider runs require both launchers' explicit `-AllowLive` host opt-in, per-run authorization, a valid tariff and monetary policy, and a permitted server-side reservation. TextGenHub requires `-AllowTextGenHub` on the n8n launcher; optional unattended execution additionally requires `-AllowTextGenHubUnattended`. TextGenHub output-length and format targets are advisory, not hard token caps. No paid schedules or automatic paid retries. Scheduled browser evaluations share an exclusive lease; waiting is not model progress, and uncertain claims are never silently retried. Actual throughput is unverified. Local retrieval and longitudinal R4 need a separately provisioned supported local embedding model.

## Evidence and FinOps

The console discovers real n8n workflows and executions, follows observed native node/case/request progress, and displays only validated outputs correlated to the exact execution. Missing, stale, interrupted and unobserved evidence stays explicit. Unrelated workflow payloads are not retrieved. The private history, alerts and compatible comparisons use validated observed evidence, not CI fixture reports.

FinOps exposes retained provider usage, estimated cost, pricing provenance and per-probe token subsets when reported, including cache and reasoning counts. Missing usage and actual charges remain unavailable, never zero. Flat USD tariff estimates are not invoices; cache-tiered pricing and invoice reconciliation are not implemented. Browser/subscription and local compute charges are not inferred from zero marginal API charge. Budget settings and preflight quotes use conservative durable reservations; a token cap alone is not a billing guarantee. The optional aggregate reservation ceiling includes retained reservations across UTC days. Do not reset the ledger or increase an acceptance ceiling to obtain a passing quote.

Refer to Psyche's [provider architecture](https://github.com/leweex95/psyche/blob/main/docs/PROVIDER_ARCHITECTURE.md) and [testing criteria](https://github.com/leweex95/psyche/blob/main/docs/TESTING.md) for the execution contract and acceptance procedure. Target Windows installation, actual inference and provider billing remain separate from fixture CI.

## Deployment

In repository Settings > Pages, select GitHub Actions as the source. The master workflow builds, tests and publishes the static dist directory. CI screenshots are available as workflow artifacts. Public deployment does not expose the private operator or its reports.

Historical local fixture bridge (PR #2) has been superseded by the native same-origin console and the backend-owned launchers. The old bridge, fixed fixture dispatch UI and separate public report synchronization are intentionally not restored. The public access-notice regression now checks for any API or WebSocket traffic and browser storage, not merely GitHub requests.

Historical controlled-evaluation UI (PR #11) is superseded by the read-only evaluation registry and native execution/result comparisons (notably #18 and #20). Registry capability is not execution permission; there is no separate subprocess launcher or fabricated historical comparison. Browser acceptance guards the registry and rejects use of retired direct evaluation routes.

Historical M5 dashboard panel (PR #12) is superseded by the native workflow launch dialogs and existing provider-budget controls. No separate M5 direct subprocess, implicit browser consent, or paid fallback is exposed. The browser regression checks revocable explicit TextGenHub launch consent and the exact native launch payload; the old four-sample smoke is not claimed complete.
