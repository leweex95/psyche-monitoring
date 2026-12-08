# Agent instructions

- Keep this public repository independent from Psyche's Python engine. Only the versioned report contract crosses the boundary.
- Never commit actual local reports, secrets, prompts, conversations, medical or personal data. Tests use authored synthetic fixtures only. Do not send imported data over the network or persist it without explicit design approval.
- Never label fixture output as live evidence. Null metrics stay null. Do not combine incompatible contracts or fixture/live runs in comparisons.
- Authenticated remote execution is limited to the fixed main fixture workflow. Never persist tokens; only send the operator token to api.github.com. Public history is fixture-only. Live remote execution is out of scope until a private execution boundary, explicit live authorization and server-side budgets exist.
- Use feature branches and PRs. Run npm test, npm run build and npm run test:browser before merging. Browser tests cover import, comparison and responsive layout.
- Pages deployment is from master only. Keep the Vite repository base path.

- The local operator UI is enabled only on the exact loopback origin http://127.0.0.1:8765. No public API calls in local mode. Same-origin session capability is memory only; never send it to GitHub. Live control requires host and per-run opt-in and server-side plan bounds.

- Private native trace data crosses only the same-origin local metadata contract. Public native traces must be limited to the approved hosted fixture metadata, correlated to the GitHub run and attempt. Never infer node success or display simulated progress as actual; show unobserved, stale, and disconnected states explicitly.

- No production synthetic example reports. Test data belongs under tests. The workflow inventory lists only checked-in n8n workflows; latest trigger and matching output are separate and must not be fabricated or mismatched.

- Direct private console is the primary operator at the exact loopback origin. It communicates only with the same-origin private backend. Never persist the n8n API key or include it in public requests. All workflow/execution identities and output provenance come from the backend; unknown outputs remain unavailable. Arbitrary workflow payloads are not exposed.
