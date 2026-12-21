# M1 information architecture and evidence boundaries

## Audit and disposition

The current dev entry has an access notice on the public site, a separate benchmark route, and a private console with seven navigation destinations plus settings. The console reads the local monitor through the versioned contracts in `direct.ts`. The benchmark preview reads the existing published CI demonstration assets. Production deployment remains tied to master.

| Current surface | Target | Disposition |
| --- | --- | --- |
| OperationsOverview | Product Overview | Redesign around release evidence and separate infrastructure, execution and output quality. Retain the time filter and actionable execution links in Operations. |
| EvaluationCatalog, ModelEvaluationOutput, safety and human review | Model Evaluation | Merge under evaluation evidence; retain suite registry, review tools and execution drill-downs. |
| BenchmarkDevPreview, BenchmarkPortfolio | Model Evaluation | Retain the existing benchmark as a contextual case study and workflow resource. Its CI demonstration is explicitly synthetic. |
| FinOpsPage, RunCost, BudgetSettings | Unit Economics | Retain cost history, estimates, coverage and budget controls. Add cost per successful task only where matched evidence supports it. |
| WorkflowControlPanel, inspector, batch dialog | Operations | Retain inventory, launch authorization and inspection as contextual controls. |
| GlobalOperations, execution history, WorkflowTrace | Operations | Merge execution search and diagnostics under a disclosure. Retain exact execution and definition provenance. |
| Alerts | Product Overview and Operations | Surface actionable findings on overview; retain lifecycle controls in Operations. |
| Connection, installation, theme | Settings | Move connection and installation behind the settings icon. Keep theme as a utility. |
| Public access notice | Public product view | Replace with an offline, read-only product decision framework. No local API requests or operational data on public Pages. |

## Source and limitations

Infrastructure connectivity comes from the monitor snapshot. Execution outcomes come from retained n8n history. Output quality requires validated evaluation metrics and their coverage. These are independent signals. Stale or missing data cannot pass a release gate. Private reports, prompts, credentials and conversations remain on the local service. Public content describes proposed decision criteria and links to existing public demonstration resources. CI fixtures are never imported into operational views.

The public view provides a decision walkthrough without a local service. Private views expose observed evidence when the monitor is available. Model identities and billing are only shown when supported by the source contract. A browser invocation does not establish a served model identity.

## Verification

The public screenshots show the before and after overview and the new evaluation view.

- [Before overview](screenshots/before-overview.png)
- [After overview](screenshots/after-overview.png)
- [After evaluation](screenshots/after-evaluation.png)

Run `npm test`, `npm run build` and `npm run test:browser` with the repository's existing dependencies. The browser suite covers the four sections, public network isolation, the decision worksheet, responsive layout, workflow inspection, authorization, cost evidence and the existing benchmark preview. The screenshot script uses the installed Chrome browser. Playwright can also use its installed Chromium or the `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` override.

The public worksheet explains the proposed policy. Its selections remain in browser memory and do not approve a release. The private comparison requires matching evaluation contracts and complete metric coverage. Browser model identity and charges can remain unavailable. A release remains on hold when evidence cannot be linked across suites.
