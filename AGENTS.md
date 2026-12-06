# Agent instructions

- Keep this public repository independent from Psyche's Python engine. Only the versioned report contract crosses the boundary.
- Never commit actual local reports, secrets, prompts, conversations, medical or personal data. Tests use authored synthetic fixtures only. Do not send imported data over the network or persist it without explicit design approval.
- Never label fixture output as live evidence. Null metrics stay null. Do not combine incompatible contracts or fixture/live runs in comparisons.
- Authenticated remote execution is limited to the fixed main fixture workflow. Never persist tokens; only send the operator token to api.github.com. Public history is fixture-only. Live remote execution is out of scope until a private execution boundary, explicit live authorization and server-side budgets exist.
- Use feature branches and PRs. Run npm test, npm run build and npm run test:browser before merging. Browser tests cover import, comparison and responsive layout.
- Pages deployment is from master only. Keep the Vite repository base path.
