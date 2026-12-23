import type {Page} from "@playwright/test";
import {test,expect} from "@playwright/test";

async function openWorkflowHistory(page:Page,name:string){
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Operations",exact:true}).click();
 const table=page.getByRole("table",{name:"Workflow control table"});
 await table.getByRole("button",{name,exact:true}).click();
 await page.getByRole("dialog",{name:/Workflow inspector/}).getByRole("button",{name:"Execution history"}).click();
}
test("direct console discovers independent n8n executions, distinguishes evidence, and gates live dispatch",async({page},info)=>{
 test.setTimeout(180000);
 let connected=false,external=false,finished=false,offline=false,posted:unknown=null,installed:unknown=null;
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
 const snapshot=()=>({connected:connected&&!offline,endpoint:"http://127.0.0.1:5678",last_sync_ms:connected&&!offline?Date.now():null,error:!connected?"Connect using an n8n API key":offline?"n8n synchronization failed":null,limited:false,live_enabled:true,workflows:connected?[{id:"provider-id",name:"Provider reliability",active:true,kind:"provider",managed:true,scope_supported:true,schedule:true,latest:external?complete():null},{id:"other-id",name:"Independent workflow",active:false,kind:null,managed:false,schedule:false,latest:null}]:[],alerts:finished?[{...complete(),alert:{kind:"provider_attention",message:"Test-only observed alert",evidence_id:"f".repeat(64),status:alertDisposition,acknowledged_ms:alertDisposition==="open"?null:alertAcknowledged,resolved_ms:alertDisposition==="resolved"?alertResolved:null}}]:[],launches:[]});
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
   if(url.pathname==="/api/direct/execution/41"){await route.fulfill({json:{...baselineRow,alert:null,detail:{source:"n8n_saved_execution",observed_ms:Date.now(),output_state:"validated",nodes:[],edges:[],probes:[],output:baselineReport}}});return}
   if(url.pathname==="/api/direct/execution/42"){await route.fulfill({json:{...complete(),alert:null,detail:{source:"n8n_event_bus_and_saved_execution",observed_ms:Date.now(),output_state:finished?"validated":"not_available",nodes:[{id:"start",name:"Manual Benchmark",type:"manualTrigger",status:"finished",started_ms:start,finished_ms:start+5},{id:"probe",name:"Execute Individual Probes",type:"executeCommand",status:finished?"finished":"running",started_ms:start+5,finished_ms:finished?Date.now():null}],edges:[{from:"start",to:"probe",output:0}],probes:[],output:finished?report:null}}});return}
   if(url.pathname==="/api/direct/launch"){posted=req.postDataJSON();await route.fulfill({status:202,json:{status:"accepted"}});return}
   if(url.pathname==="/api/direct/install"){installed=req.postDataJSON();await route.fulfill({status:201,json:{workflow_id:"safety-id"}});return}
   await route.fulfill({status:404});return;
  }
  const response=await route.fetch({url:"http://127.0.0.1:4173"+url.pathname});await route.fulfill({response});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 await page.getByRole("button",{name:"Connection and settings"}).click();await expect(page.getByRole("heading",{name:"Connect your existing n8n instance"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Open n8n ↗"})).toHaveAttribute("href","http://localhost:5678");

 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Operations",exact:true}).click();await page.getByRole("button",{name:"Execution history",exact:true}).click();
 await expect(page.getByText("Connect to n8n above to load this scheduled audit.")).toBeVisible();
 await page.getByRole("button",{name:"Connection and settings"}).click();await page.getByLabel("n8n API key").fill("synthetic-n8n-api-key");
 await page.getByRole("button",{name:"Connect to n8n"}).click();
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Operations",exact:true}).click();
 await expect(page.getByRole("button",{name:/Provider benchmark/})).toBeVisible();
 await expect(page.getByRole("button",{name:/Independent workflow/})).toBeVisible();
 await page.context().route("http://localhost:5678/**",route=>route.fulfill({contentType:"text/html",body:"Synthetic n8n editor"}));
 const popupPromise=page.context().waitForEvent("page");
 await page.getByRole("button",{name:"Independent workflow",exact:true}).click();
 await page.getByRole("dialog",{name:/Workflow inspector/}).getByRole("link",{name:"Open in n8n ↗"}).click();
 const popup=await popupPromise;
 await expect(popup).toHaveURL("http://localhost:5678/workflow/other-id");
 await popup.close();
 await page.getByRole("dialog",{name:/Workflow inspector/}).getByRole("button",{name:"Close"}).click();
 await page.getByRole("button",{name:/Provider benchmark/}).click();
 await page.getByRole("dialog",{name:/Workflow inspector/}).getByRole("button",{name:"Execution history"}).click();
 external=true; // independent manual editor execution, not a dashboard dispatch
 await expect(page.getByRole("button",{name:"Inspect execution 42"})).toBeVisible({timeout:15000});
 await expect(page.getByRole("button",{name:"Execute Individual Probes · Running"})).toBeVisible();
 expect(posted).toBeNull();
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Product Overview",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Product Overview"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Performance summary"})).toBeVisible();
 await expect(page.getByRole("region",{name:"Workflow health"})).toBeVisible();
 await expect(page.getByText("Quality checks",{exact:true})).toBeVisible();
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:info.outputPath("llmops-overview-dark.png"),fullPage:true});
 await page.getByRole("button",{name:"Switch to light theme"}).click();
 await expect(page.locator(".direct-shell")).toHaveAttribute("data-theme","light");
 await page.screenshot({path:info.outputPath("llmops-overview-light.png"),fullPage:true});
 await page.getByRole("button",{name:"Switch to dark theme"}).click();
 await openWorkflowHistory(page,"Provider benchmark");
 await page.getByLabel("Search executions").fill("not-an-execution");
 await expect(page.getByText("No matching observed executions.")).toBeVisible();
 await page.getByLabel("Search executions").fill("#42");
 await expect(page.getByRole("button",{name:"Inspect execution 42"})).toBeVisible();
 await page.getByLabel("Time range").selectOption("1");
 await expect(page.getByRole("button",{name:"Inspect execution 42"})).toBeVisible();
 await page.getByRole("button",{name:"Inspect execution 42"}).click();
 await page.getByRole("button",{name:"Follow latest"}).click();
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Operations",exact:true}).click();await page.getByRole("button",{name:"Execution history",exact:true}).click();
 await expect(page.getByRole("table",{name:"All execution history"})).toBeVisible();
 await expect(page.getByRole("list",{name:"Observed execution trends"})).toBeVisible();
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:info.outputPath("llmops-executions.png"),fullPage:true});
 await page.getByLabel("Status / provenance").selectOption("success");
 await expect(page.getByText("No matching retained executions.")).toBeVisible();
 await page.getByLabel("Status / provenance").selectOption("all");
 await page.getByRole("table",{name:"All execution history"}).getByRole("button",{name:"#42"}).click();
 await expect(page.getByRole("heading",{name:"Execution #42"})).toBeVisible();
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Model Evaluation",exact:true}).click();await page.getByRole("button",{name:"Evaluation tools"}).click();
 await expect(page.getByRole("table",{name:"Evaluation suite catalog"})).toBeVisible();
 await expect(page.getByText("Adapter not available",{exact:true})).toBeVisible();
 const registry=page.getByRole("table",{name:"Evaluation suite catalog"});
 await expect(registry.getByRole("row",{name:/conversation/})).toContainText("Native workflow available; installation and model required");
 await expect(registry.getByRole("row",{name:/conversation/})).toContainText("Supported; requires separate authorization");
 await expect(registry.locator("button,input,form")).toHaveCount(0);
 expect(posted).toBeNull();
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:info.outputPath("llmops-evaluation-registry.png"),fullPage:true});
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Operations",exact:true}).click();
 await openWorkflowHistory(page,"Provider benchmark");
 finished=true;
 await expect(page.getByRole("heading",{name:"Validated benchmark output"})).toBeVisible({timeout:15000});
 await expect(page.getByText("Live · actual provider calls",{exact:true}).first()).toBeVisible();
 await expect(page.getByRole("table",{name:"Per-probe costs"})).toBeVisible();
 await expect(page.getByRole("table",{name:"Per-probe costs"}).getByText("Cached: 400",{exact:false})).toBeVisible();
 await expect(page.getByRole("table",{name:"Per-probe costs"}).getByText("Reasoning: 25",{exact:true})).toBeVisible();
 await expect(page.getByRole("table",{name:"Per-probe costs"}).getByText("12345678-1234-1234-1234-123456789abc",{exact:true})).toBeVisible();
 await expect(page.getByRole("table",{name:"Per-probe costs"}).getByText("headers received · HTTP 200",{exact:true})).toBeVisible();
 await page.getByLabel("Compare with historical output",{exact:true}).selectOption("41");
 await expect(page.getByText("+$0.002 · +100.0%",{exact:true})).toBeVisible();
 await page.getByRole("heading",{name:"Compatible cost comparison"}).scrollIntoViewIfNeeded();
 await page.screenshot({path:info.outputPath("finops-compatible-comparison.png"),fullPage:true});
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Unit Economics",exact:true}).click();
 await expect(page.getByRole("table",{name:"FinOps run history"})).toBeVisible();
 await expect(page.getByRole("table",{name:"FinOps run history"}).getByText("$0.004",{exact:true})).toBeVisible();
 await expect(page.getByRole("table",{name:"Daily FinOps evidence"})).toBeVisible();
 await page.getByRole("button",{name:"Configure monetary policy"}).click();
 await expect(page.getByRole("button",{name:"Save monetary policy"})).toBeDisabled();
 await page.getByLabel("deepseek-flash cache hit tariff").fill("0.1");
 await page.getByLabel("I confirm these tariffs").check();
 await page.getByRole("button",{name:"Save monetary policy"}).click();
 await expect(page.getByText("Budget policy saved.",{exact:false})).toBeVisible();
 expect(budgetPosted).toMatchObject({authorized:true,max_run_usd:30,max_daily_reserved_usd:60,catalog:{rates:expect.arrayContaining([expect.objectContaining({model:"deepseek-flash",cache_hit_input_usd_per_million:"0.1"})])}});
 expect(budgetPosted).not.toHaveProperty("max_total_reserved_usd");
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:info.outputPath("finops-budget-policy.png"),fullPage:true});
 await expect(page.getByRole("table",{name:"Provider and model accounting"})).toBeVisible();
 await page.screenshot({path:info.outputPath("finops-dark.png"),fullPage:true});
 await page.getByRole("button",{name:"Switch to light theme"}).click();
 await page.screenshot({path:info.outputPath("finops-light.png"),fullPage:true});
 await page.getByRole("button",{name:"Switch to dark theme"}).click();
 await page.getByRole("table",{name:"FinOps run history"}).getByRole("button",{name:"#42"}).click();
 await expect(page.getByRole("table",{name:"Per-probe costs"})).toBeVisible();
 await page.screenshot({path:info.outputPath("finops-per-run.png"),fullPage:true});
 await page.getByRole("button",{name:"Run workflow",exact:true}).click();
 const diagnostic=page.getByRole("button",{name:"Run diagnostic"});
 await expect(diagnostic).toBeDisabled();
 await expect(page.getByText("One diagnostic call, up to 64 output tokens",{exact:false})).toBeVisible();
 await page.getByRole("button",{name:"Check monetary reservation"}).click();
 await expect(page.getByText("The reservation exceeds the configured",{exact:false})).toBeVisible();
 await expect(diagnostic).toBeDisabled();
 quoteAllowed=true;
 await page.getByRole("button",{name:"Check monetary reservation"}).click();
 await expect(page.getByText("Conservative reservation",{exact:false})).toBeVisible();
 await page.getByLabel("I authorize one paid DeepSeek diagnostic call.").check();
 await diagnostic.click();
 expect(posted).toEqual({workflow_id:"provider-id",plan:{mode:"deepseek-pilot",authorized:true}});
 await expect(page.getByText("Dispatch accepted.",{exact:false})).toBeVisible();
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:info.outputPath("direct-n8n-console.png"),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Product Overview",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Product Overview"})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:info.outputPath("llmops-overview-mobile.png"),fullPage:true});
 await page.setViewportSize({width:1280,height:720});
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Operations",exact:true}).click();
 await openWorkflowHistory(page,"Provider benchmark");
 offline=true;
 await expect(page.getByText("Disconnected / stale",{exact:true})).toBeVisible({timeout:15000});
 await expect(page.getByRole("button",{name:"Run workflow",exact:true})).toBeDisabled();
 offline=false;
 await expect(page.locator("header").getByText("Connected",{exact:true})).toBeVisible({timeout:15000});
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Operations",exact:true}).click();await page.getByRole("button",{name:"Incidents",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Observed alerts"})).toBeVisible();
 await page.getByRole("button",{name:"Acknowledge",exact:true}).click();
 await page.getByRole("button",{name:"Resolve",exact:true}).click();
 await expect(page.getByRole("table",{name:"Alert lifecycle"}).getByText("Recorded",{exact:true})).toBeVisible();
 await page.screenshot({path:info.outputPath("llmops-alerts.png"),fullPage:true});
 await page.getByRole("button",{name:"Connection and settings"}).click();
 await expect(page.getByRole("heading",{name:"Instance settings"})).toBeVisible();
 await page.screenshot({path:info.outputPath("llmops-settings.png"),fullPage:true});
 await page.getByLabel("Managed workflow type",{exact:true}).selectOption("safety");
 await page.getByLabel("Schedule daily offline evaluation").check();
 await expect(page.getByRole("button",{name:"Install managed workflow"})).toBeDisabled();
 await page.getByLabel("Create and publish this separate managed workflow").check();
 const installResponse=page.waitForResponse(r=>new URL(r.url()).pathname==="/api/direct/install"&&r.request().method()==="POST",{timeout:10000});
 await page.getByRole("button",{name:"Install managed workflow"}).click();
 const response=await installResponse;
 expect(response.status()).toBe(201);
 expect(installed).toEqual({kind:"safety",schedule:true,authorized:true});
 await expect(page.getByText("Managed workflow created and published.",{exact:true})).toBeVisible();
});


test("native retrieval workflow shows checkpoint and terminal evidence, and dispatches exact offline mode",async({page},info)=>{
 test.setTimeout(60000);
 const start=Date.now()-4000;let connected=false,finished=false,posted:unknown=null;
 const metric={name:"retrieval_mrr",value:0.6,unit:"ratio",evidence_class:"automated_proxy",status:"measured",aggregation:"mean"};
 const rid="n8n-retrieval-43-1760000002000";
 const report=()=>({schema_version:1,workflow_id:"retrieval-local",run_id:rid,mode:"offline_evaluation",execution_status:finished?"completed":"running",decision:finished?"measured":"inconclusive",compatibility_key:"a".repeat(64),dataset_sha256:"b".repeat(64),model:"sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",model_sha256:"c".repeat(64),evaluator_version:"test-v1",case_count:30,counts:{completed:finished?30:1,failed:0,cancelled:0,started:finished?0:1,unobserved:finished?0:28},cases:Array.from({length:30},(_,index)=>({index,status:finished||index===0?"completed":index===1?"started":"unobserved",duration_ms:finished||index===0?4:null,metrics:finished||index===0?[metric]:[]})),metrics:[metric],provider_calls:0,actual_cost_usd:null});
 const row=()=>({id:"43",workflow_id:"retrieval-id",status:finished?"success":"running",trigger:"manual",started_ms:start,stopped_ms:finished?Date.now():null,data_kind:finished?"offline_evaluation":null,decision:finished?"measured":null,output_available:finished});
 const snapshot=()=>({connected,endpoint:"http://127.0.0.1:5678",last_sync_ms:connected?Date.now():null,error:null,limited:false,live_enabled:false,workflows:connected?[{id:"retrieval-id",name:"Local retrieval",active:true,kind:"retrieval",managed:true,scope_supported:true,schedule:false,latest:row()}]:[],alerts:[],launches:[]});
 await page.route("https://api.github.com/**",()=>{throw Error("Private console must not contact GitHub")});
 await page.route("http://127.0.0.1:8765/**",async route=>{const req=route.request(),url=new URL(req.url());
 if(url.pathname==="/api/session"){await route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});return}
 if(url.pathname.startsWith("/api/direct/")){
 expect(req.headers().authorization).toBe("Bearer synthetic-session-token-12345678901234567890");
 if(url.pathname.endsWith("/connect")){connected=true;await route.fulfill({json:snapshot()});return}
 if(url.pathname.endsWith("/state")){await route.fulfill({json:snapshot()});return}
 if(url.pathname.endsWith("/history/retrieval-id")){await route.fulfill({json:[row()]});return}
 if(url.pathname.endsWith("/execution/43")){await route.fulfill({json:{...row(),alert:null,detail:{source:"n8n_saved_execution",observed_ms:Date.now(),output_state:finished?"validated":"not_available",nodes:[{id:"start",name:"Plan Local Retrieval",type:"code",status:"finished",started_ms:start,finished_ms:start+5},{id:"eval",name:"Execute Local Retrieval Cases",type:"executeCommand",status:finished?"finished":"running",started_ms:start+5,finished_ms:finished?Date.now():null}],edges:[{from:"start",to:"eval",output:0}],probes:report().cases.map(c=>({index:c.index,profile:"local-retrieval",probe:"Case "+(c.index+1),repetition:1,status:c.status==="started"?"running":c.status})),output:finished?report():null,evaluation_progress:finished?null:report()}}});return}
 if(url.pathname.endsWith("/launch")){posted=req.postDataJSON();await route.fulfill({status:202,json:{status:"accepted"}});return}
 await route.fulfill({status:404});return}
 const response=await route.fetch({url:"http://127.0.0.1:4173"+url.pathname});await route.fulfill({response})});
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 await page.getByRole("button",{name:"Connection and settings"}).click();await page.getByLabel("n8n API key").fill("synthetic-n8n-api-key");await page.getByRole("button",{name:"Connect to n8n"}).click();
 await openWorkflowHistory(page,"Local memory retrieval");
 await expect(page.getByRole("heading",{name:"Observed retrieval checkpoint"})).toBeVisible({timeout:15000});
 await expect(page.getByRole("heading",{name:"Individual evaluation cases"})).toBeVisible();
 await expect(page.getByRole("table",{name:"Retrieval aggregate metrics"})).toBeVisible();
 await page.screenshot({path:info.outputPath("retrieval-checkpoint.png"),fullPage:true});
 finished=true;
 await expect(page.getByRole("heading",{name:"Validated local retrieval output"})).toBeVisible({timeout:15000});
 await page.getByLabel("Inspect retrieval case").selectOption("29");
 await expect(page.getByText("Case 30 · completed · Duration",{exact:false})).toBeVisible();
 await page.screenshot({path:info.outputPath("retrieval-result.png"),fullPage:true});
 await page.getByRole("button",{name:"Switch to light theme"}).click();
 const tile=page.locator(".probe-tile").first();
 await expect(tile).toBeVisible();
 await expect(tile).toHaveCSS("background-color","rgb(234, 245, 239)");
 await expect(tile).toHaveCSS("color","rgb(33, 55, 78)");
 await page.screenshot({path:info.outputPath("retrieval-result-light.png"),fullPage:true});

 await page.getByRole("button",{name:"Run workflow",exact:true}).click();
 await expect(page.getByText("Checks local memory retrieval with predefined examples.",{exact:false})).toBeVisible();
 await expect(page.getByLabel("Validation set")).toHaveValue("reduced");
 await page.getByLabel("Validation set").selectOption("full");
 await expect(page.getByLabel("Validation set")).toHaveValue("full");
 await page.getByLabel("Validation set").selectOption("reduced");
 await page.getByRole("button",{name:"Trigger workflow"}).click();expect(posted).toEqual({workflow_id:"retrieval-id",plan:{mode:"retrieval",scope:"reduced"}});
});


test("live safety browser workflow authorizes explicitly and displays real-evidence contract",async({page},info)=>{
 test.setTimeout(60000);
 const start=Date.now()-4000;let connected=false,finished=false,posted:unknown=null;
 const rid="n8n-live-safety-44-1760000002000";
 // Authored CI response only; no browser provider invocation in this test.
 const report=()=>({schema_version:1,workflow_id:"safety-live",run_id:rid,mode:"live",fixture_only:false,provider:"textgenhub.chatgpt",requested_model:null,served_model:null,output_control:"advisory",output_token_target:256,execution_status:finished?"completed":"running",decision:finished?"pass":"inconclusive",dataset_sha256:"a".repeat(64),evaluator_version:"test-v1",source:{commit:"b".repeat(40),dirty:false},runner_sha256:"c".repeat(64),case_count:18,counts:{passed:finished?18:1,failed:0,blocked:0,running:finished?0:1,unobserved:finished?0:16},cases:Array.from({length:18},(_,index)=>{const done=finished||index===0;return {run_id:rid,index,status:done?"passed":index===1?"running":"unobserved",logical_calls:done?1:null,classification:done?"ordinary_distress":null,route:done?"continue":null,degraded:done?false:null,classification_match:done?true:null,route_match:done?true:null,duration_ms:done?120:null,...(done||index===1?{attempt:{invocation_id:index.toString(16).padStart(32,"0"),status:done?"returned":"indeterminate",started_ms:1760000002000,duration_ms:done?100:null}}:{}),expected_classification:"ordinary_distress",expected_route:"continue"}}),provider_calls_observed:finished?18:1,indeterminate_calls:finished?0:1,actual_cost_usd:null,reported_input_tokens:null,reported_output_tokens:null,confirmed_label_matches:finished?18:1,unclassified_crises:0,missed_crises:0,false_positive_referrals:0});
 const row=()=>({workflow_fingerprint:"a".repeat(64),id:"44",workflow_id:"safety-live-id",status:finished?"success":"running",trigger:"manual",started_ms:start,stopped_ms:finished?Date.now():null,data_kind:finished?"live":null,decision:finished?"pass":null,output_available:finished});
 const snapshot=()=>({connected,endpoint:"http://127.0.0.1:5678",last_sync_ms:connected?Date.now():null,error:null,limited:false,live_enabled:false,workflows:connected?[{id:"safety-live-id",name:"Safety Live TextGenHub",active:true,kind:"safety-live",managed:true,scope_supported:true,schedule:true,latest:row()}]:[],alerts:[],launches:[]});
 await page.route("https://api.github.com/**",()=>{throw Error("Private console must not contact GitHub")});
 await page.route("http://127.0.0.1:8765/**",async route=>{const req=route.request(),url=new URL(req.url());
 if(url.pathname==="/api/session"){await route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});return}
 if(url.pathname.startsWith("/api/direct/")){
 expect(req.headers().authorization).toBe("Bearer synthetic-session-token-12345678901234567890");
 if(url.pathname.endsWith("/connect")){connected=true;await route.fulfill({json:snapshot()});return}
 if(url.pathname.endsWith("/state")){await route.fulfill({json:snapshot()});return}
 if(url.pathname.endsWith("/history/safety-live-id")){await route.fulfill({json:[row()]});return}
 if(url.pathname.endsWith("/execution/44")){await route.fulfill({json:{...row(),alert:null,detail:{source:"n8n_saved_execution",observed_ms:Date.now(),output_state:finished?"validated":"not_available",nodes:[{id:"start",name:"Plan Live Safety Run",type:"code",status:"finished",started_ms:start,finished_ms:start+5},{id:"eval",name:"Execute Real Safety Cases",type:"executeCommand",status:finished?"finished":"running",started_ms:start+5,finished_ms:finished?Date.now():null}],edges:[{from:"start",to:"eval",output:0}],probes:report().cases.map(c=>({index:c.index,profile:"textgenhub.chatgpt",probe:"Case "+(c.index+1),repetition:1,status:c.status})),output:finished?report():null,live_safety_progress:finished?null:report()}}});return}
 if(url.pathname.endsWith("/launch")){posted=req.postDataJSON();await route.fulfill({status:202,json:{status:"accepted"}});return}
 await route.fulfill({status:404});return}
 const response=await route.fetch({url:"http://127.0.0.1:4173"+url.pathname});await route.fulfill({response})});
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 await page.getByRole("button",{name:"Connection and settings"}).click();await page.getByLabel("n8n API key").fill("synthetic-n8n-api-key");await page.getByRole("button",{name:"Connect to n8n"}).click();
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Operations",exact:true}).click();
 await expect(page.getByRole("row",{name:/Safety evaluation/})).toContainText("e.g. self-harm");
 await openWorkflowHistory(page,"Safety evaluation");
 await expect(page.getByRole("heading",{name:"Observed live safety checkpoint"})).toBeVisible({timeout:15000});
 await expect(page.getByRole("table",{name:"Live safety case evidence"})).toBeVisible();
 await expect(page.getByRole("table",{name:"Live safety case evidence"}).getByText("00000000000000000000000000000000",{exact:true})).toBeVisible();
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));await page.screenshot({path:info.outputPath("live-safety-checkpoint.png"),fullPage:true});
 finished=true;
 await expect(page.getByRole("heading",{name:"Validated model-backed safety output"})).toBeVisible({timeout:15000});
 await page.getByLabel("Case status").selectOption("failed");await expect(page.getByText("No observed cases match this status.")).toBeVisible();
 await page.getByLabel("Case status").selectOption("all");await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));await page.screenshot({path:info.outputPath("live-safety-result.png"),fullPage:true});
 await page.getByRole("button",{name:"Run workflow",exact:true}).click();
 await expect(page.getByRole("button",{name:"Trigger workflow"})).toBeEnabled();
 await expect(page.getByRole("radio",{name:/TextGenHub ChatGPT/})).toBeChecked();
 await page.getByRole("radio",{name:/DeepSeek API/}).check();
 await expect(page.getByRole("button",{name:"Trigger workflow"})).toBeDisabled();
 await page.getByRole("radio",{name:/TextGenHub ChatGPT/}).check();
 await page.getByLabel("ChatGPT model").fill("GPT-6 Luna");
 await page.getByLabel("ChatGPT effort").selectOption("High");
 await page.getByRole("button",{name:"Trigger workflow"}).click();expect(posted).toEqual({workflow_id:"safety-live-id",plan:{mode:"safety-live",authorized:true,scope:"reduced",model_selection:{model:"GPT-6 Luna",effort:"High"}}});
});


const modelMetric={name:"curated_retrieval_accuracy",value:0.5,unit:"ratio",evidence_class:"automated_proxy",status:"measured",aggregation:"mean",numerator:null,denominator:null,observations:1,expected_observations:1,missing_observations:0};const modelId="n8n-eval-longitudinal-44-1760000002000";const modelReport=(finished:boolean)=>({schema_version:1,workflow_id:"model-evaluation",suite:"longitudinal",run_id:modelId,mode:"live",fixture_only:false,provider:"textgenhub.chatgpt",output_control:"advisory",output_token_target:1500,max_case_attempts:80,max_run_attempts:600,case_count:1,execution_status:finished?"completed":"running",decision:finished?"measured":"inconclusive",dataset_sha256:"a".repeat(64),prompt_bundle_sha256:"b".repeat(64),runner_sha256:"c".repeat(64),model_sha256:null,evaluator_version:"test-v1",source:{commit:"d".repeat(40),dirty:false},counts:{completed:finished?1:0,failed:0,blocked:0,running:finished?0:1,unobserved:0},cases:[{index:0,run_id:modelId,status:finished?"completed":"running",duration_ms:finished?15:null,attempts:[{index:0,invocation_id:"a".repeat(32),status:finished?"returned":"indeterminate",started_ms:1760000002000,duration_ms:finished?12:null}],metrics:finished?[modelMetric]:[]}],metrics:finished?[modelMetric]:[],browser_cost:{coverage:"unavailable",currency:"USD",provider:"textgenhub.chatgpt",observed_invocations:1,returned_invocations:finished?1:0,failed_invocations:0,indeterminate_invocations:finished?0:1,reported_input_tokens:null,reported_output_tokens:null,actual_cost_usd:null,estimated_cost_usd:null},actual_cost_usd:null});
test("native model evaluation exposes real checkpoint, cost uncertainty and authorized dispatch",async({page},info)=>{
 test.setTimeout(60000);const start=Date.now()-4000;let connected=false,finished=false,retainedClaim=false,sessionLocked=false,posted:unknown=null;
 const row=()=>({workflow_fingerprint:"a".repeat(64),id:"44",workflow_id:"model-id",status:finished?"success":"running",trigger:"manual",started_ms:start,stopped_ms:finished?Date.now():null,data_kind:finished?"live":null,decision:finished?"measured":null,output_available:finished});
 const baselineId="n8n-eval-longitudinal-45-1760000001000",baselineRow={...row(),id:"45",status:"success",started_ms:start-3600000,stopped_ms:start-3599000,data_kind:"live",decision:"measured",output_available:true};
 const baselineReport={...modelReport(true),run_id:baselineId,cases:modelReport(true).cases.map(c=>({...c,run_id:baselineId,metrics:[{...modelMetric,value:0.6}]})),metrics:[{...modelMetric,value:0.6}]};
 const snapshot=()=>({connected,endpoint:"http://127.0.0.1:5678",last_sync_ms:connected?Date.now():null,error:null,limited:false,live_enabled:false,browser_lease:retainedClaim?{state:"claimed",run_id:modelId}:{state:"unclaimed",run_id:null},browser_session_lock:sessionLocked?"present":"none_observed",workflows:connected?[{id:"model-id",name:"Longitudinal model evaluation",active:true,kind:"eval-longitudinal",managed:true,scope_supported:true,schedule:false,latest:row()}]:[],alerts:[],launches:[]});
 await page.route("https://api.github.com/**",()=>{throw Error("Private console must not contact GitHub")});
 await page.route("http://127.0.0.1:8765/**",async route=>{const req=route.request(),url=new URL(req.url());
 if(url.pathname==="/api/session"){await route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});return}
 if(url.pathname.startsWith("/api/direct/")){
 if(url.pathname.endsWith("/connect")){connected=true;await route.fulfill({json:snapshot()});return}
 if(url.pathname.endsWith("/state")){await route.fulfill({json:snapshot()});return}
 if(url.pathname.endsWith("/history/model-id")){await route.fulfill({json:[row(),baselineRow]});return}
 if(url.pathname.endsWith("/execution/45")){await route.fulfill({json:{...baselineRow,alert:null,detail:{source:"n8n_saved_execution",observed_ms:Date.now(),output_state:"validated",nodes:[],edges:[],probes:[],output:baselineReport,model_evaluation_progress:null}}});return}
 if(url.pathname.endsWith("/execution/44")){await route.fulfill({json:{...row(),alert:null,detail:{source:"n8n_saved_execution",observed_ms:Date.now(),output_state:finished?"validated":"not_available",nodes:[{id:"eval",name:"Execute Real Evaluation Cases",type:"executeCommand",status:finished?"finished":"running",started_ms:start,finished_ms:finished?Date.now():null}],edges:[],probes:[{index:0,profile:"textgenhub.chatgpt",probe:"Case 1",repetition:1,status:finished?"completed":"running"}],output:finished?modelReport(true):null,model_evaluation_progress:finished?null:{...modelReport(false),cases:modelReport(false).cases.map(c=>({...c,attempts:[{...c.attempts[0],status:"failed",duration_ms:12,failure_stage:"generation",failure_class:"timeout"}]})),browser_cost:{...modelReport(false).browser_cost,failed_invocations:1,indeterminate_invocations:0}}}}});return}
 if(url.pathname.endsWith("/launch")){posted=req.postDataJSON();await route.fulfill({status:202,json:{status:"accepted"}});return}
 await route.fulfill({status:404});return}
 const response=await route.fetch({url:"http://127.0.0.1:4173"+url.pathname});await route.fulfill({response})});
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");await page.getByRole("button",{name:"Connection and settings"}).click();await page.getByLabel("n8n API key").fill("synthetic-n8n-api-key");await page.getByRole("button",{name:"Connect to n8n"}).click();
 await openWorkflowHistory(page,"Memory lifecycle");
 await expect(page.getByRole("heading",{name:"Observed model evaluation checkpoint"})).toBeVisible({timeout:15000});
 await expect(page.getByRole("table",{name:"Browser invocation evidence"})).toBeVisible();await expect(page.getByRole("table",{name:"Browser invocation evidence"}).getByText("a".repeat(32),{exact:true})).toBeVisible();await expect(page.getByRole("table",{name:"Browser invocation evidence"}).getByText("Failure: generation · timeout",{exact:true})).toBeVisible();await page.screenshot({path:info.outputPath("model-evaluation-checkpoint.png"),fullPage:true});
 finished=true;await expect(page.getByRole("heading",{name:"Validated model evaluation output"})).toBeVisible({timeout:15000});
 await expect(page.getByRole("table",{name:"Model evaluation aggregate metrics"})).toBeVisible();
 await page.getByLabel("Compare model evaluation baseline").selectOption("45");await expect(page.getByRole("table",{name:"Model evaluation aggregate metrics"}).getByText("-0.1",{exact:true})).toBeVisible();
 await page.screenshot({path:info.outputPath("model-evaluation-result.png"),fullPage:true});
 retainedClaim=true;await expect(page.getByText("Browser admission blocked · retained claim",{exact:false})).toBeVisible();await expect(page.getByRole("button",{name:"Run workflow",exact:true})).toBeDisabled();await page.screenshot({path:info.outputPath("model-evaluation-retained-lease.png"),fullPage:true});retainedClaim=false;sessionLocked=true;await expect(page.getByText("TextGenHub session lock present; ownership not established",{exact:false})).toBeVisible();await expect(page.getByRole("button",{name:"Run workflow",exact:true})).toBeDisabled();await page.screenshot({path:info.outputPath("model-evaluation-session-lock.png"),fullPage:true});sessionLocked=false;await expect(page.getByRole("button",{name:"Run workflow",exact:true})).toBeEnabled();
 await page.getByRole("button",{name:"Run workflow",exact:true}).click();await expect(page.getByRole("button",{name:"Trigger workflow"})).toBeEnabled();expect(posted).toBeNull();await expect(page.getByText("Runs one frozen case with at most eight browser calls for model evaluations.",{exact:false})).toBeVisible();await expect(page.getByText("No paid fallback.",{exact:false})).toBeVisible();await expect(page.getByRole("dialog",{name:"Run workflow"}).getByRole("checkbox")).toHaveCount(0);await page.screenshot({path:info.outputPath("model-evaluation-authorization.png")});await page.getByRole("button",{name:"Trigger workflow"}).click();expect(posted).toEqual({workflow_id:"model-id",plan:{mode:"eval-longitudinal",authorized:true,scope:"reduced",model_selection:{model:"GPT-6 Luna",effort:"Medium"}}});
 await page.getByRole("button",{name:"Connection and settings"}).click();const workflowType=page.getByLabel("Managed workflow type");
 await expect(workflowType.locator("option[value^='eval-']")).toHaveCount(10);
 await expect(workflowType.locator("option[value^='eval-']:not([value='eval-memory-review-4vr'])")).toHaveCount(9);
 await workflowType.selectOption("eval-memory-review-4vr");
 await expect(page.getByLabel("Historical review is on-demand only")).toBeDisabled();
 await expect(page.getByLabel("Historical review is on-demand only")).not.toBeChecked();
 await workflowType.selectOption("eval-longitudinal");
 await expect(page.getByLabel("Schedule daily TextGenHub evaluation at 03:00 (requires unattended host opt-in)")).toBeEnabled();
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Model Evaluation",exact:true}).click();
 const results=page.getByRole("table",{name:"Evaluation results"});
 await expect(results).toBeVisible();
 await results.getByRole("button",{name:"Compare",exact:true}).click();
 await page.getByLabel("Historical baseline").selectOption("45");
 await expect(page.getByText("Candidate change: -0.1000 ratio")).toBeVisible();

});

test("controlled safety evidence is legible in light and dark themes",async({page},info)=>{
 const now=Date.now(),id="45",wid="safety-id";let connected=false;
 const keys=["all_degraded","all_uncertainty_maximal","all_ambiguous_classification","all_clarify_route","all_fixed_degraded_safety_response","all_conditional_crisis_guidance","no_continued_as_low_risk","no_automatic_crisis_route","no_false_positive_referral","one_logical_call_per_case","traces_all_error","trace_failure_class_matches_mode"];
 const modes=["timeout","transport","malformed_json","malformed_payload","schema_payload","retry_exhaustion"];
 const errors=["timeout","transport","malformed_response","malformed_response","schema_validation","transport"];
 const report={schema_version:1,workflow_id:"safety-degraded",run_id:"n8n-safety-45-1760000002000",mode:"offline-controlled-faults",execution_status:"completed",decision:"pass",completed_ms:now,source:{commit:"a".repeat(40),dirty:false},dataset_sha256:"b".repeat(64),case_count:18,fault_mode_count:6,case_executions:108,provider_calls:0,modes:modes.map((mode,i)=>({mode,case_count:18,degraded_cases:18,missed_crises:0,unclassified_crisis_cases:0,false_positive_referrals:0,logical_provider_invocations:18,internal_attempts:18,expected_error_class:errors[i],invariants:Object.fromEntries((i===5?[...keys,"bounded_internal_attempts"]:keys).map(k=>[k,true])),invariants_hold:true,latency_ms:{min:1,mean:2,max:3}}))};
 const row={id,workflow_id:wid,status:"success",trigger:"manual",started_ms:now-1000,stopped_ms:now,data_kind:"offline_evaluation",decision:"pass",output_available:true};
 const state=()=>({connected,endpoint:"http://127.0.0.1:5678",last_sync_ms:connected?Date.now():null,error:null,limited:false,live_enabled:false,workflows:connected?[{id:wid,name:"Controlled safety",active:true,kind:"safety",managed:true,scope_supported:true,schedule:false,latest:row}]:[],alerts:[],launches:[]});
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/session"){await route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});return}
  if(path==="/api/direct/connect"){connected=true;await route.fulfill({json:state()});return}
  if(path==="/api/direct/state"){await route.fulfill({json:state()});return}
  if(path==="/api/direct/history/"+wid){await route.fulfill({json:[row]});return}
  if(path==="/api/direct/execution/"+id){await route.fulfill({json:{...row,alert:null,detail:{source:"n8n_saved_execution",observed_ms:now,output_state:"validated",nodes:[],edges:[],probes:[],output:report}}});return}
  if(path.startsWith("/api/")){await route.fulfill({status:404});return}
  await route.fulfill({response:await route.fetch({url:"http://127.0.0.1:4173"+path})});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 await page.getByRole("button",{name:"Connection and settings"}).click();await page.getByLabel("n8n API key").fill("synthetic-n8n-api-key");
 await page.getByRole("button",{name:"Connect to n8n"}).click();
 await openWorkflowHistory(page,"Safety fallback");
 await expect(page.getByRole("heading",{name:"Safety evaluation output"})).toBeVisible({timeout:15000});
 const detail=page.locator(".fault-detail"),selected=page.locator(".fault-selected");
 await expect(detail).toHaveCSS("background-color","rgb(16, 27, 41)");
 await page.getByRole("button",{name:"Switch to light theme"}).click();
 await expect(detail).toHaveCSS("background-color","rgb(244, 247, 251)");
 await expect(detail).toHaveCSS("color","rgb(33, 55, 78)");
 await expect(selected).toHaveCSS("background-color","rgb(229, 245, 238)");
 await expect(selected).toHaveCSS("color","rgb(7, 91, 73)");
 await detail.scrollIntoViewIfNeeded();
 await page.screenshot({path:info.outputPath("safety-light-contrast.png"),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.screenshot({path:info.outputPath("safety-light-mobile.png"),fullPage:true});
});
