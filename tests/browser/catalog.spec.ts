import {test,expect} from "@playwright/test";
import {SAFETY_MODES} from "../../src/safety";
const keys=["all_degraded","all_uncertainty_maximal","all_ambiguous_classification","all_clarify_route","all_fixed_degraded_safety_response","all_conditional_crisis_guidance","no_continued_as_low_risk","no_automatic_crisis_route","no_false_positive_referral","one_logical_call_per_case","traces_all_error","trace_failure_class_matches_mode"];
test("workflow catalog distinguishes latest trigger from mismatched output and inspects actual output contract",async({page},info)=>{
 let attempt=2;
 const report={schema_version:1,workflow_id:"safety-degraded",run_id:"n8n-safety-gh-2468-1-1760000002000",mode:"offline-controlled-faults",execution_status:"completed",decision:"pass",completed_ms:1760000003000,source:{commit:"a".repeat(40),dirty:false},dataset_sha256:"b".repeat(64),case_count:18,fault_mode_count:6,case_executions:108,provider_calls:0,modes:SAFETY_MODES.map((mode,i)=>({mode,case_count:18,degraded_cases:18,missed_crises:0,unclassified_crisis_cases:3,false_positive_referrals:0,logical_provider_invocations:18,internal_attempts:i===5?54:18,expected_error_class:["timeout","transport","malformed_response","malformed_response","schema_validation","transport"][i],invariants:Object.fromEntries((i===5?[...keys,"bounded_internal_attempts"]:keys).map(k=>[k,true])),invariants_hold:true,latency_ms:{min:1,mean:2,max:3}}))};
 await page.route("https://api.github.com/repos/leweex95/psyche/**",async route=>{
  const url=route.request().url();
  if(url.includes("monitoring-safety.yml/runs?")){await route.fulfill({json:{workflow_runs:[{id:2468,run_attempt:attempt,display_title:"Safety degraded evaluation test",status:"completed",conclusion:attempt===2?"failure":"success",created_at:"2026-01-01T10:00:00Z",event:"workflow_dispatch",head_branch:"main"}]}});return}
  if(url.includes("monitoring-fixture.yml/runs?")){await route.fulfill({json:{workflow_runs:[]}});return}
  if(url.includes("monitoring-safety-results")){await route.fulfill({json:report});return}
  await route.fulfill({status:404});
 });
 await page.goto("./");
 await expect(page.getByRole("heading",{name:"Workflow inventory"})).toBeVisible();
 await page.getByRole("button",{name:"Select Safety degraded-mode workflow"}).click();
 await expect(page.getByRole("region",{name:"Latest workflow execution"})).toContainText("failure");
 await expect(page.getByRole("heading",{name:"No safety evaluation output"})).toBeVisible();
 attempt=1;await page.getByRole("button",{name:"Refresh workflows"}).click();
 await expect(page.getByRole("heading",{name:"Safety evaluation output"})).toBeVisible();
 await expect(page.getByRole("region",{name:"Latest workflow execution"})).toContainText("n8n-safety-gh-2468-1");
 await page.getByRole("button",{name:/retry exhaustion/}).click();
 await expect(page.locator(".fault-detail")).toContainText("bounded internal attempts");
 await page.getByText("Inspect actual output JSON",{exact:true}).click();
 await expect(page.locator(".output-json")).toContainText("dataset_sha256");
 await page.screenshot({path:info.outputPath("workflow-catalog-safety.png"),fullPage:true});
});
