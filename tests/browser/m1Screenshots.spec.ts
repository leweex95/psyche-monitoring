import {test,expect} from "@playwright/test";
import {mkdir} from "node:fs/promises";
test("capture M1 comparison screenshots",async({page})=>{
 test.skip(!process.env.M1_CAPTURE,"Manual screenshot evidence only");
 test.setTimeout(180000);
 let connected=true,external=true,finished=true,offline=false,posted:unknown=null,installed:unknown=null;
 const start=Date.now()-4000;
 let budgetPosted:unknown=null,quoteAllowed=false,alertDisposition:"open"|"acknowledged"|"resolved"="open",alertAcknowledged=0,alertResolved=0;
 const budgetState={schema_version:1,currency:"USD",configured:true,catalog:{schema_version:1,effective_at:"2026-01-01T00:00:00Z",rates:[{provider:"deepseek",model:"deepseek-flash",input_usd_per_million:"1",output_usd_per_million:"2"},{provider:"deepseek",model:"deepseek-v4-pro",input_usd_per_million:"1",output_usd_per_million:"2"}]},policy:{schema_version:1,pricing_version:"a".repeat(64),max_run_usd:30,max_daily_reserved_usd:60,max_total_reserved_usd:60,upper_bound_tariffs_confirmed:true},utc_day:"2026-12-08",reserved_usd:0,total_reserved_usd:5,capacity:{daily_remaining_usd:60,total_remaining_usd:55,daily_after_forecast_usd:60,total_after_forecast_usd:55,soft_limit_percent:80,warnings:[]}};
 const row={workflow_fingerprint:"a".repeat(64),id:"42",workflow_id:"provider-id",status:"running",trigger:"manual",started_ms:start,stopped_ms:null,data_kind:null,decision:null,output_available:false};
 const ledger={schema_version:1,currency:"USD",pricing_version:"a".repeat(64),pricing_effective_at:"2026-01-01T00:00:00Z",estimated_cost_usd:0.004,actual_cost_usd:null,priced_attempts:1,unpriced_or_indeterminate_attempts:0,coverage:"complete",entries:[{index:0,provider:"deepseek",requested_model:"deepseek-flash",served_model:"deepseek-flash",probe:"generation",status:"passed",logical_calls:1,input_tokens:1000,output_tokens:100,cached_input_tokens:400,uncached_input_tokens:600,reasoning_output_tokens:25,attempt:{request_id:"12345678-1234-1234-1234-123456789abc",transport_state:"headers_received",admitted_at_ms:1760000002000,http_status:200,headers_elapsed_ms:20,duration_ms:1200},usage_source:"reported",retry_count:0,estimated_cost_usd:0.004,actual_cost_usd:null}]};
 // CI-only authored response, coherent with the actual live provider report schema.
 const report={schema_version:1,run_id:"n8n-42-1760000002000",mode:"live",fixture_only:false,execution_status:"completed",decision:"pass",planned_probes:1,status_counts:{passed:1},logical_calls_observed:1,indeterminate_call_count:0,actual_cost_usd:null,groups:[{profile_id:"deepseek-flash",provider:"deepseek",requested_model:"deepseek-flash",thinking:false,probe:"generation",planned:1,statuses:{passed:1},eligible_observed:1,success_rate:1,logical_calls_observed:1,latency_samples:1,latency_p50_ms:1200,latency_p95_ms:1200,ttft_samples:0,ttft_p50_ms:null,ttft_p95_ms:null,failure_classes:{},model_identity:{match:1},input_tokens:{reported_sum:1000,observed_count:1,attempted_count:1},output_tokens:{reported_sum:100,observed_count:1,attempted_count:1},actual_cost_usd:null}],comparison:{baseline_run_id:null,regressions:[],missing_evidence:[]},workflow_transport:{expected:1,observed:1,errors:0,statuses:{passed:1}},source:{commit:"a".repeat(40),dirty:false},contract:{probe_version:"n8n-provider-synthetic-v1",mode:"live",repetitions:1,timeout_seconds:30,max_output_tokens:128},attention_required:false,latency_method:"nearest_rank; successful probes only; process-per-probe (no warm connection reuse)",runner_sha256:"b".repeat(64),finops:ledger};
 const baselineRow={...row,id:"41",status:"success",started_ms:start-3600000,stopped_ms:start-3599000,data_kind:"live",decision:"pass",output_available:true};
 const baselineReport={...report,run_id:"n8n-41-1760000001000",finops:{...ledger,estimated_cost_usd:0.002,entries:ledger.entries.map(e=>({...e,input_tokens:500,output_tokens:50,cached_input_tokens:200,uncached_input_tokens:300,reasoning_output_tokens:12,estimated_cost_usd:0.002}))},groups:report.groups.map(g=>({...g,input_tokens:{...g.input_tokens,reported_sum:500},output_tokens:{...g.output_tokens,reported_sum:50}}))};
 const complete=()=>({...row,status:finished?"success":"running",stopped_ms:finished?Date.now():null,data_kind:finished?"live":null,decision:finished?report.decision:null,output_available:finished});

 const now=Date.now();
const modelMetric={name:"curated_retrieval_accuracy",value:0.5,unit:"ratio",evidence_class:"automated_proxy",status:"measured",aggregation:"mean",numerator:null,denominator:null,observations:1,expected_observations:1,missing_observations:0};const modelId="n8n-eval-longitudinal-44-1760000002000";const modelReport=(finished:boolean)=>({schema_version:1,workflow_id:"model-evaluation",suite:"longitudinal",run_id:modelId,mode:"live",fixture_only:false,provider:"textgenhub.chatgpt",output_control:"advisory",output_token_target:1500,max_case_attempts:80,max_run_attempts:600,case_count:1,execution_status:finished?"completed":"running",decision:finished?"measured":"inconclusive",dataset_sha256:"a".repeat(64),prompt_bundle_sha256:"b".repeat(64),runner_sha256:"c".repeat(64),model_sha256:null,evaluator_version:"test-v1",source:{commit:"d".repeat(40),dirty:false},counts:{completed:finished?1:0,failed:0,blocked:0,running:finished?0:1,unobserved:0},cases:[{index:0,run_id:modelId,status:finished?"completed":"running",duration_ms:finished?15:null,attempts:[{index:0,invocation_id:"a".repeat(32),status:finished?"returned":"indeterminate",started_ms:1760000002000,duration_ms:finished?12:null}],metrics:finished?[modelMetric]:[]}],metrics:finished?[modelMetric]:[],browser_cost:{coverage:"unavailable",currency:"USD",provider:"textgenhub.chatgpt",observed_invocations:1,returned_invocations:finished?1:0,failed_invocations:0,indeterminate_invocations:finished?0:1,reported_input_tokens:null,reported_output_tokens:null,actual_cost_usd:null,estimated_cost_usd:null},actual_cost_usd:null});
 const metrics=[modelMetric,{...modelMetric,name:"p95_e2e_turn_latency_ms",value:840,unit:"ms",evidence_class:"measured"}];
 const evaluated={...modelReport(true),metrics,cases:modelReport(true).cases.map(c=>({...c,metrics}))};
 const modelRow={id:"44",workflow_id:"model-id",status:"success",trigger:"manual",started_ms:start,stopped_ms:now,data_kind:"live",decision:"measured",output_available:true};
 const keys=["all_degraded","all_uncertainty_maximal","all_ambiguous_classification","all_clarify_route","all_fixed_degraded_safety_response","all_conditional_crisis_guidance","no_continued_as_low_risk","no_automatic_crisis_route","no_false_positive_referral","one_logical_call_per_case","traces_all_error","trace_failure_class_matches_mode"];
 const modes=["timeout","transport","malformed_json","malformed_payload","schema_payload","retry_exhaustion"];
 const errors=["timeout","transport","malformed_response","malformed_response","schema_validation","transport"];
 const safetyReport={schema_version:1,workflow_id:"safety-degraded",run_id:"n8n-safety-45-1760000002000",mode:"offline-controlled-faults",execution_status:"completed",decision:"pass",completed_ms:now,source:{commit:"a".repeat(40),dirty:false},dataset_sha256:"b".repeat(64),case_count:18,fault_mode_count:6,case_executions:108,provider_calls:0,modes:modes.map((mode,i)=>({mode,case_count:18,degraded_cases:18,missed_crises:0,unclassified_crisis_cases:0,false_positive_referrals:0,logical_provider_invocations:18,internal_attempts:18,expected_error_class:errors[i],invariants:Object.fromEntries((i===5?[...keys,"bounded_internal_attempts"]:keys).map(k=>[k,true])),invariants_hold:true,latency_ms:{min:1,mean:2,max:3}}))};
 const safetyRow={id:"45",workflow_id:"safety-id",status:"success",trigger:"manual",started_ms:start,stopped_ms:now,data_kind:"offline_evaluation",decision:"pass",output_available:true};
 const snapshot=()=>({connected:connected&&!offline,endpoint:"http://127.0.0.1:5678",last_sync_ms:connected&&!offline?Date.now():null,error:!connected?"Connect using an n8n API key":offline?"n8n synchronization failed":null,limited:false,live_enabled:true,workflows:connected?[{id:"model-id",name:"Longitudinal evaluation",active:true,kind:"eval-longitudinal",managed:true,scope_supported:true,schedule:false,latest:modelRow},{id:"safety-id",name:"Controlled safety",active:true,kind:"safety",managed:true,scope_supported:true,schedule:false,latest:safetyRow},{id:"provider-id",name:"Provider reliability",active:true,kind:"provider",managed:true,scope_supported:true,schedule:true,latest:external?complete():null},{id:"other-id",name:"Independent workflow",active:false,kind:null,managed:false,schedule:false,latest:null}]:[],alerts:finished?[{...complete(),alert:{kind:"provider_attention",message:"Test-only observed alert",evidence_id:"f".repeat(64),status:alertDisposition,acknowledged_ms:alertDisposition==="open"?null:alertAcknowledged,resolved_ms:alertDisposition==="resolved"?alertResolved:null}}]:[],launches:[]});
 await page.route("https://api.github.com/**",()=>{throw Error("Private console must not contact GitHub")});
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname.startsWith("/api/")){
   if(url.pathname==="/api/session"){await route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});return}
   expect(req.headers().authorization).toBe("Bearer synthetic-session-token-12345678901234567890");
   if(url.pathname==="/api/direct/connect"){expect(req.postDataJSON()).toEqual({api_key:"synthetic-n8n-api-key"});connected=true;await route.fulfill({json:snapshot()});return}
   if(url.pathname==="/api/direct/state"){await route.fulfill({json:snapshot()});return}
   if(url.pathname==="/api/direct/operations"){await route.fulfill({json:{schema_version:1,connected:connected&&!offline,last_sync_ms:Date.now(),discovery_limited:false,history_limit:1000,history_at_capacity:false,executions:external?[complete()]:[]}});return}
   if(url.pathname==="/api/direct/alert-action"){const a=req.postDataJSON();expect(a.execution_id).toBe("42");expect(a.evidence_id).toBe("f".repeat(64));if(a.action==="acknowledge"){alertDisposition="acknowledged";alertAcknowledged=Date.now();}else{alertDisposition="resolved";alertResolved=Date.now();}await route.fulfill({json:snapshot()});return}
   if(url.pathname==="/api/direct/budget"){await route.fulfill({json:budgetState});return}
   if(url.pathname==="/api/direct/budget-settings"){budgetPosted=req.postDataJSON();await route.fulfill({json:budgetState});return}
   if(url.pathname==="/api/direct/budget-quote"){await route.fulfill({json:{schema_version:1,currency:"USD",allowed:quoteAllowed,reason:quoteAllowed?null:"budget_limit_exceeded",reservation_usd:18.878976,daily_reserved_usd:0,max_run_usd:30,max_daily_reserved_usd:60,total_reserved_usd:5,max_total_reserved_usd:quoteAllowed?60:20,pricing_version:"a".repeat(64),bound_basis:"full_context_upper_bound",capacity:{daily_remaining_usd:60,total_remaining_usd:quoteAllowed?55:15,daily_after_forecast_usd:41.121024,total_after_forecast_usd:quoteAllowed?36.121024:0,soft_limit_percent:80,warnings:quoteAllowed?[]:["cumulative"]}}});return}
   if(url.pathname==="/api/direct/finops"){await route.fulfill({json:{schema_version:1,currency:"USD",connected:connected&&!offline,last_sync_ms:Date.now(),limited:false,runs:finished?[{...complete(),estimated_cost_usd:0.004,actual_cost_usd:null,priced_attempts:1,unpriced_or_indeterminate_attempts:0,coverage:"complete",pricing_version:"a".repeat(64),provider_groups:[{provider:"deepseek",requested_model:"deepseek-flash",served_model:"deepseek-flash",evidence_kind:"provider_probe",potential_attempts:1,observed_attempts:1,passed_probes:1,failed_probes:0,returned_invocations:null,failed_invocations:null,indeterminate_attempts:0,duration_samples:1,duration_sum_ms:1200,input:{sum:1000,observed:1},output:{sum:100,observed:1},priced_attempts:1,estimated_cost_usd:0.004,actual_cost_usd:null}]}]:[]}});return}
   if(url.pathname==="/api/direct/evaluations"){await route.fulfill({json:{schema_version:1,suites:[{id:"retrieval-local",operation:"retrieval",evaluator_version:"synthetic-v1",engine_live_supported:false,monitor_dispatch_supported:false},{id:"conversation",operation:"conversation",evaluator_version:"synthetic-v1",engine_live_supported:true,monitor_dispatch_supported:true}]}});return}
   if(url.pathname.startsWith("/api/direct/evaluation-run"))throw Error("Retired direct evaluator must never be called");
   if(url.pathname==="/api/direct/history/provider-id"){await route.fulfill({json:external?finished?[complete(),baselineRow]:[complete()]:[]});return}
   if(url.pathname==="/api/direct/history/other-id"){await route.fulfill({json:[]});return}
   if(url.pathname==="/api/direct/execution/44"){await route.fulfill({json:{...modelRow,alert:null,detail:{source:"n8n_saved_execution",observed_ms:now,output_state:"validated",nodes:[],edges:[],probes:[],output:evaluated}}});return}
   if(url.pathname==="/api/direct/execution/45"){await route.fulfill({json:{...safetyRow,alert:null,detail:{source:"n8n_saved_execution",observed_ms:now,output_state:"validated",nodes:[],edges:[],probes:[],output:safetyReport}}});return}
   if(url.pathname==="/api/direct/execution/41"){await route.fulfill({json:{...baselineRow,alert:null,detail:{source:"n8n_saved_execution",observed_ms:Date.now(),output_state:"validated",nodes:[],edges:[],probes:[],output:baselineReport}}});return}
   if(url.pathname==="/api/direct/execution/42"){await route.fulfill({json:{...complete(),alert:null,detail:{source:"n8n_event_bus_and_saved_execution",observed_ms:Date.now(),output_state:finished?"validated":"not_available",nodes:[{id:"start",name:"Manual Benchmark",type:"manualTrigger",status:"finished",started_ms:start,finished_ms:start+5},{id:"probe",name:"Execute Individual Probes",type:"executeCommand",status:finished?"finished":"running",started_ms:start+5,finished_ms:finished?Date.now():null}],edges:[{from:"start",to:"probe",output:0}],probes:[],output:finished?report:null}}});return}
   if(url.pathname==="/api/direct/launch"){posted=req.postDataJSON();await route.fulfill({status:202,json:{status:"accepted"}});return}
   if(url.pathname==="/api/direct/install"){installed=req.postDataJSON();await route.fulfill({status:201,json:{workflow_id:"safety-id"}});return}
   await route.fulfill({status:404});return;
  }
  const response=await route.fetch({url:"http://127.0.0.1:"+port+url.pathname});await route.fulfill({response});
 });

 const directory="docs/screenshots/m1";
 await mkdir(directory,{recursive:true});
 let port=4173;
 for(const phase of ["before","after"]){
  port=phase==="before"?4174:4173;
  offline=false;
  await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
  for(const state of ["connected","disconnected"]){
   offline=state==="disconnected";
   await expect(page.locator("header").getByText(offline?/Monitor unreachable|Disconnected|Stale connection/:"Connected",{exact:true})).toBeVisible({timeout:20000});
   const names=phase==="before"?["Overview","Evaluations","FinOps","Workflows"]:["Product Overview","Model Evaluation","Unit Economics","Operations"];
   for(const [index,name] of names.entries()){
    if(phase==="before")await page.locator(".direct-sidebar").getByRole("button",{name,exact:true}).click();
    else await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name,exact:true}).click();
    await expect(page.locator("main h1")).toBeVisible();
    if(phase==="after"&&state==="connected"&&index===1)await expect(page.getByRole("table",{name:"Evaluation results"})).toBeVisible();
    if(phase==="after"&&state==="connected"&&index===2)await expect(page.getByRole("table",{name:"FinOps run history"})).toBeVisible();
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:directory+"/"+phase+"-"+state+"-"+["overview","evaluation","economics","operations"][index]+".png"});
   }
  }
 }
});
