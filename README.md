# Psyche Monitoring

Browser-only provider benchmark observatory for Psyche. No agent conversations, API credentials, raw prompts or automatic uploads.

## Local development

Node 22.12+; run `npm install`, `npm run dev`, `npm test`, `npm run build`. Browser tests: `npx playwright install chromium`, then `npm run test:browser`.

## Import reports

Open the dashboard and import one or more JSON files from Psyche's ignored `evals/results/n8n-provider/<run-id>/report.json`, or paste the n8n Attention / Fixture Report output. The schema v1 projection is held in browser memory only. Reload clears imported data. The example uses fabricated fixture data; it is never combined with imported history. No report is sent to a server. Import synthetic benchmark reports only, not personal data.

Fixture and live results are distinct; missing metrics are unavailable, not zero. Historical comparison requires matching contract, groups and runner hash. No live dispatch or automatic report publication yet. The future execution control plane must authenticate and enforce budgets server-side.

## Deployment

In repository Settings > Pages, select GitHub Actions as the source once. The master workflow builds, tests and publishes the static dist directory. Never commit actual local reports or secrets. CI screenshots are available as workflow artifacts.
