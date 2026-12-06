# Psyche Monitoring

Provider benchmark observatory for Psyche. Public Pages is a read-only browser report viewer. The optional native Windows loopback operator runs real n8n fixture workflows and synchronizes local benchmark reports. No personal data, credentials, raw prompts or automatic uploads.

## Local operator (Windows)

Keep the trusted `psyche` and `psyche-monitoring` checkouts as sibling folders. Update both repositories. Prerequisites: Psyche's existing `.venv`, Node 22.12+, npm, globally installed native n8n (tested target 2.8.4). From the monitoring checkout:

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

If the checkouts are not siblings, pass `-PsychePath C:\path\to\psyche` once at startup. The launcher builds the frontend and starts the private loopback console at **http://127.0.0.1:8765/psyche-monitoring/**. Open that URL and select **Run fixture benchmark**. No workflow reimport, API key or node edits required. It imports the trusted local workflow into an isolated temporary n8n profile, executes it through the n8n CLI and shows recorded probe outcomes as they appear. It never uses the existing n8n database or exposes a webhook. All calls are fixture-only and zero-cost. The fixed 18-probe experiment is the only allowed execution. No arbitrary commands, paths or model settings accepted from the browser.

The report history is synchronized from Psyche's ignored `evals/results/n8n-provider/<run-id>/report.json`. New operator runs retain the exact n8n classification envelope as `monitoring-report.json` beside the original report, so transport metrics survive refresh. A manual report file without transport fields displays unavailable transport evidence. The latest 200 directories and up to 8 MB of reports are read; nothing is uploaded. The process permits one benchmark at a time. Close the console terminal to stop it; in-flight fixture runs may finish first.

Security boundary: trusted local Windows account only; the server binds to 127.0.0.1, rejects nonlocal Host/API Origin, uses a per-process in-memory session token and accepts only a fixed fixture request. Do not proxy it to the internet or share the session token. Public Pages cannot dispatch local jobs. Authenticated access from other devices requires a separate private control plane. Both repositories are public; do not attach a credential-bearing self-hosted runner to them. Paid live provider calls remain disabled until explicit authorization and budget acceptance.

## Local development

Node 22.12+; run `npm install`, `npm run dev`, `npm test`, `npm run build`. Browser tests: `npx playwright install chromium`, then `npm run test:browser`. Bridge tests: `python -m unittest discover -s tests -p test_local_console.py`. The native Windows CI job installs n8n and exercises the actual workflow using a pinned public Psyche checkout and synthetic data.

## Import reports and deployment

The public site continues to support file or paste imports of report schema v1, held only in browser memory. Reload clears manually imported data; the local operator reloads persistent benchmark history from disk. Examples are authored synthetic data, not a local execution. Fixture and live results are distinct; missing metrics are unavailable, not zero. Historical comparison requires matching contract, groups and runner hash.

GitHub Pages deploys the static dist directory from master. Never commit actual local reports or secrets. CI screenshots are available as workflow artifacts.
