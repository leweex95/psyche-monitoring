# Agent instructions

- Keep this public repository independent from Psyche's Python engine. Only the versioned report contract crosses the boundary.
- Never commit actual local reports, secrets, prompts, conversations, medical or personal data. Tests use authored synthetic fixtures only. Do not send imported data over the network or persist it without explicit design approval.
- Synthetic fixture data is CI/test-only. Never dispatch or import fixtures in the operational console; never include them in operational KPIs, history or comparisons. Null metrics stay null.
- Public Pages is an access notice only; no remote execution, fixture history, or private imports. Operational data and cost evidence stay on the private same-origin local service.
- Use feature branches and PRs. Run npm test, npm run build and npm run test:browser before merging. Browser tests cover import, comparison and responsive layout.
- Pages deployment is from master only. Keep the Vite repository base path.

- The local operator UI is enabled only on the exact loopback origin http://127.0.0.1:8765. No public API calls in local mode. Same-origin session capability is memory only; never send it to GitHub. Live control requires host and per-run opt-in and server-side plan bounds.

- Private native trace data crosses only the same-origin local metadata contract. Public native traces are not exposed. Never infer node success or display simulated progress as actual; show unobserved, stale, and disconnected states explicitly.

- No production synthetic example reports. Test data belongs under tests. The workflow inventory lists only checked-in n8n workflows; latest trigger and matching output are separate and must not be fabricated or mismatched.

- Direct private console is the primary operator at the exact loopback origin. It communicates only with the same-origin private backend. Never persist the n8n API key or include it in public requests. All workflow/execution identities and output provenance come from the backend; unknown outputs remain unavailable. Arbitrary workflow payloads are not exposed.
