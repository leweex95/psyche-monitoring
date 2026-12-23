# M1 corrective verification

## Scope

The monitoring console is restored at the authorized Pages and loopback origins. The development benchmark preview remains available at its existing route. No new release policy or evaluation contract is introduced.

## Component mapping

| Section | Retained and consolidated |
| --- | --- |
| Product Overview | Existing validated execution projections supply quality, safety and latency. FinOps supplies estimated spend. Each metric links to its source execution. Recorded workflow outcomes and unresolved alerts provide supporting context. |
| Model Evaluation | One results table combines observed model, retrieval, safety and provider evidence. Existing compatibility checks support contextual model comparison. Execution inspection retains case metrics, baseline comparisons, provenance, native traces and cost details. Evaluation tools retain the registry and human reviews. Benchmark resources retain the existing workflow links. |
| Unit Economics | Existing FinOps history supplies estimated spend, coverage and provider breakdown. Daily estimates have a visual summary and accessible values. Complete provider-probe evidence supports cost per successful probe. Task-level cost remains unavailable without matching evidence. Cost data is informational and does not gate workflow execution. |
| Operations | Workflow inventory, authorized run and batch dialogs, inspector and provider reliability remain in Workflows. Execution history and the existing daily audit are in Execution history. Alert acknowledgement and resolution are in Incidents. |
| Settings | Existing connection, refresh, disconnect, installation, host opt-ins and browser admission information remain behind the settings icon. |

The rejected public educational workspace, manual worksheet and new release decision logic were removed. The duplicate workflow cost column was removed in favor of the existing inspector and FinOps views.

## Screenshot evidence

The following screenshots use authored, intercepted browser-test responses. They demonstrate connected and disconnected presentation without exposing private data or making provider calls. The before state is the functional pre-M1 source at commit bebcc14, mapped from Overview, Evaluations, FinOps and Workflows. The after state is the corrective console. Screenshots use the same desktop viewport.

| Section | Before connected | After connected | Before disconnected | After disconnected |
| --- | --- | --- | --- | --- |
| Product Overview | [Before](screenshots/m1/before-connected-overview.png) | [After](screenshots/m1/after-connected-overview.png) | [Before](screenshots/m1/before-disconnected-overview.png) | [After](screenshots/m1/after-disconnected-overview.png) |
| Model Evaluation | [Before](screenshots/m1/before-connected-evaluation.png) | [After](screenshots/m1/after-connected-evaluation.png) | [Before](screenshots/m1/before-disconnected-evaluation.png) | [After](screenshots/m1/after-disconnected-evaluation.png) |
| Unit Economics | [Before](screenshots/m1/before-connected-economics.png) | [After](screenshots/m1/after-connected-economics.png) | [Before](screenshots/m1/before-disconnected-economics.png) | [After](screenshots/m1/after-disconnected-economics.png) |
| Operations | [Before](screenshots/m1/before-connected-operations.png) | [After](screenshots/m1/after-connected-operations.png) | [Before](screenshots/m1/before-disconnected-operations.png) | [After](screenshots/m1/after-disconnected-operations.png) |

The manual screenshot test requires the pre-M1 snapshot served on port 4174 and the current preview on port 4173. Set `M1_CAPTURE=1` when running `npm run test:browser -- m1Screenshots.spec.ts --workers=1`. Normal CI skips capture.

## M1 acceptance assessment

| Requirement | Assessment and evidence |
| --- | --- |
| 1. Hosted monitoring and authorized connectivity | Implemented through existing origin selection and DirectClient. Hosted browser regression checks the authorized route and unauthorized denial. |
| 2. Four primary sections | Implemented in DirectConsole. Browser tests check navigation and responsive layout. |
| 3. Remove educational and premature governance UI | Removed the rejected workspace, worksheet and decision module. |
| 4. Actual data and controls | Existing validated outputs, FinOps and workflow controls supply the screens. Browser tests cover inspection and controls. |
| 5. Component consolidation | Single evaluation results table, one financial summary, reduced workflow columns and contextual Operations views. |
| 6. Visual hierarchy | Quality, safety, latency and spend lead the overview. Supporting trends and findings link to evidence. |
| 7. Existing capabilities | Existing benchmark, evaluation, review, FinOps, launch, provider chart and trace paths remain accessible. Regression tests exercise these paths. |
| 8. Deferred scope | No M2 contract, M3 release decision logic or M5 public portfolio introduced. |

## Verification

Run `npm test`, `npm run build` and `npm run test:browser`. Browser tests use authored test-only responses. They do not establish live provider quality or production acceptance. The hosted development page must also be checked with the authorized local monitor after deployment.

The local verification completed with 38 unit tests and 14 browser tests passing, including the manual screenshot capture. The production build passed. Browser checks cover authorized hosted access, unauthorized origins, disconnected and mobile views, contextual comparison, cost evidence, workflow authorization, incidents and provider reliability.

Development deployment is restricted to the existing development branch. Master and production content remain unchanged.
