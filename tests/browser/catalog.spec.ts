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

test("hosted safety tracks actual node events across workflow selection",async({page},info)=>{
 let requestId="",dispatched=false,polls=0;
 const runId="n8n-safety-gh-7755-1-1760000002000";
 await page.route("https://api.github.com/repos/leweex95/psyche/**",async route=>{
  const req=route.request(),url=req.url();
  const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":"authorization, content-type, x-github-api-version, accept"};
  if(req.method()==="OPTIONS"){await route.fulfill({status:204,headers});return}
  if(url.endsWith("/monitoring-safety.yml/dispatches")){requestId=req.postDataJSON().inputs.request_id;dispatched=true;await route.fulfill({headers,json:{workflow_run_id:7755}});return}
  if(url.endsWith("/actions/runs/7755")){polls++;await route.fulfill({headers,json:{id:7755,run_attempt:1,display_title:"Safety degraded evaluation "+requestId,status:"in_progress",conclusion:null}});return}
  if(url.includes("/jobs?")){await route.fulfill({headers,json:{jobs:[{id:5,name:"execute_public",status:"in_progress",conclusion:null,steps:[]}]}});return}
  if(url.includes("monitoring-safety-progress")){
   const now=Date.now();
   await route.fulfill({headers,json:{schema_version:1,run_id:runId,source:"n8n_event_bus",available:true,execution_id:"1",state:"running",observed_ms:now,last_event_ms:now,nodes:[{id:"start",name:"Manual Safety Evaluation",type:"webhook",status:"finished",started_ms:now-1000,finished_ms:now-900},{id:"eval",name:"Evaluate Production Safety Routing",type:"executeCommand",status:"running",started_ms:now-800,finished_ms:null}],edges:[{from:"start",to:"eval",output:0}],probes:SAFETY_MODES.map((probe,index)=>({index,profile:"safety-degraded",probe,repetition:1,status:index===0?"passed":index===1?"running":"unobserved"}))}});return}
  if(url.includes("/runs?")){await route.fulfill({headers,json:{workflow_runs:dispatched&&url.includes("monitoring-safety.yml")?[{id:7755,run_attempt:1,display_title:"Safety degraded evaluation "+requestId,status:"in_progress",conclusion:null,created_at:"2026-01-01T10:00:00Z",event:"workflow_dispatch",head_branch:"main"}]:[]}});return}
  await route.fulfill({status:404,headers});
 });
 await page.goto("./");
 await page.getByRole("button",{name:"Select Safety degraded-mode workflow"}).click();
 await page.locator("#safety-token").fill("fake-test-token");
 await page.getByLabel("Publish the actual aggregate safety evaluation output publicly.").check();
 await page.getByRole("button",{name:"Run safety workflow",exact:true}).click();
 await expect(page.getByRole("button",{name:"Evaluate Production Safety Routing · Running"})).toBeVisible();
 await page.getByRole("button",{name:"Select Provider reliability workflow"}).click();
 await page.getByRole("button",{name:"Select Safety degraded-mode workflow"}).click();
 await expect(page.getByRole("button",{name:"Evaluate Production Safety Routing · Running"})).toBeVisible();
 await expect(page.getByRole("button",{name:"Run safety workflow",exact:true})).toBeDisabled();
 expect(polls).toBeGreaterThan(0);
 await page.screenshot({path:info.outputPath("safety-native-progress.png"),fullPage:true});
});
