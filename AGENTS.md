# Agent instructions

- Keep this public repository independent from Psyche's Python engine. The local bridge consumes only the trusted versioned n8n workflow and benchmark report contract; never import the agent or personal database.
- Never commit actual local reports, secrets, prompts, conversations, medical or personal data. Tests use authored synthetic fixtures only. Do not send imported data over the network or persist it without explicit design approval.
- Never label fixture output as live evidence. Null metrics stay null. Do not combine incompatible contracts or fixture/live runs in comparisons.
- Public remote execution remains out of scope until a private authenticated control plane, explicit live authorization, server-side budgets and a threat model exist. The local operator is loopback-only, one fixed fixture experiment, no live calls. Never attach a credential-bearing self-hosted runner to a public repo.
- Use feature branches and PRs. Run npm test, npm run build and npm run test:browser before merging. Browser tests cover import, comparison, responsive layout and local operator state transitions. Run the bridge unit tests and native n8n smoke gate for local execution changes.
- Pages deployment is from master only. Keep the Vite repository base path.
