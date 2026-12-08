import {test,expect} from "@playwright/test";
import {fixture} from "../fixture";
test("direct console discovers independent n8n executions, distinguishes evidence, and gates live dispatch",async({page},info)=>{
 test.setTimeout(90000);
 let connected=false,external=false,finished=false,offline=false,posted:unknown=null,installed:unknown=null;
 const start=Date.now()-4000;
 const row={id:"42",workflow_id:"provider-id",status:"running",trigger:"manual",started_ms:start,stopped_ms:null,data_kind:null,decision:null,output_available:false};
 const sample=fixture("n8n-42-1760000002000");
 const ledger={schema_version:1,currency:"USD",pricing_version:"a".repeat(64),pricing_effective_at:"2026-01-01T00:00:00Z",estimated_cost_usd:0.004,actual_cost_usd:null,priced_attempts:1,unpriced_or_indeterminate_attempts:0,coverage:"complete",entries:[{index:0,provider:"deepseek",requested_model:"deepseek-flash",served_model:"deepseek-flash",probe:"generation",status:"passed",logical_calls:1,input_tokens:1000,output_tokens:500,usage_source:"reported",retry_count:0,estimated_cost_usd:0.004,actual_cost_usd:null}]};
 const report={...sample,mode:"live",fixture_only:false,contract:{...sample.contract,mode:"live"},logical_calls_observed:1,groups:sample.groups.map((g,i)=>({...g,provider:"deepseek",requested_model:"deepseek-flash",logical_calls_observed:i===0?1:0})),finops:ledger};
 const complete=()=>({...row,status:finished?"success":"running",stopped_ms:finished?Date.now():null,data_kind:finished?"live":null,decision:finished?report.decision:null,output_available:finished});
 const snapshot=()=>({connected:connected&&!offline,endpoint:"http://127.0.0.1:5678",last_sync_ms:connected&&!offline?Date.now():null,error:!connected?"Connect using an n8n API key":offline?"n8n synchronization failed":null,limited:false,live_enabled:true,workflows:connected?[{id:"provider-id",name:"Provider reliability",active:true,kind:"provider",managed:true,schedule:true,latest:external?complete():null},{id:"other-id",name:"Independent workflow",active:false,kind:null,managed:false,schedule:false,latest:null}]:[],alerts:[],launches:[]});
 await page.route("https://api.github.com/**",()=>{throw Error("Private console must not contact GitHub")});
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname.startsWith("/api/")){
   if(url.pathname==="/api/session"){await route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});return}
   expect(req.headers().authorization).toBe("Bearer synthetic-session-token-12345678901234567890");
   if(url.pathname==="/api/direct/connect"){expect(req.postDataJSON()).toEqual({api_key:"synthetic-n8n-api-key"});connected=true;await route.fulfill({json:snapshot()});return}
   if(url.pathname==="/api/direct/state"){await route.fulfill({json:snapshot()});return}
   if(url.pathname==="/api/direct/operations"){await route.fulfill({json:{schema_version:1,connected:connected&&!offline,last_sync_ms:Date.now(),discovery_limited:false,history_limit:1000,history_at_capacity:false,executions:external?[complete()]:[]}});return}
   if(url.pathname==="/api/direct/finops"){await route.fulfill({json:{schema_version:1,currency:"USD",connected:connected&&!offline,last_sync_ms:Date.now(),limited:false,runs:finished?[{...complete(),estimated_cost_usd:0.004,actual_cost_usd:null,priced_attempts:1,unpriced_or_indeterminate_attempts:0,coverage:"complete",pricing_version:"a".repeat(64)}]:[]}});return}
   if(url.pathname==="/api/direct/evaluations"){await route.fulfill({json:{schema_version:1,suites:[{id:"retrieval-local",operation:"retrieval",evaluator_version:"synthetic-v1",engine_live_supported:false,monitor_dispatch_supported:false}]}});return}
   if(url.pathname==="/api/direct/history/provider-id"){await route.fulfill({json:external?[complete()]:[]});return}
   if(url.pathname==="/api/direct/history/other-id"){await route.fulfill({json:[]});return}
   if(url.pathname==="/api/direct/execution/42"){await route.fulfill({json:{...complete(),alert:null,detail:{source:"n8n_event_bus_and_saved_execution",observed_ms:Date.now(),output_state:finished?"validated":"not_available",nodes:[{id:"start",name:"Manual Benchmark",type:"manualTrigger",status:"finished",started_ms:start,finished_ms:start+5},{id:"probe",name:"Execute Individual Probes",type:"executeCommand",status:finished?"finished":"running",started_ms:start+5,finished_ms:finished?Date.now():null}],edges:[{from:"start",to:"probe",output:0}],probes:[],output:finished?report:null}}});return}
   if(url.pathname==="/api/direct/launch"){posted=req.postDataJSON();await route.fulfill({status:202,json:{status:"accepted"}});return}
   if(url.pathname==="/api/direct/install"){installed=req.postDataJSON();await route.fulfill({status:201,json:{workflow_id:"safety-id"}});return}
   await route.fulfill({status:404});return;
  }
  const response=await route.fetch({url:"http://127.0.0.1:4173"+url.pathname});await route.fulfill({response});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 await expect(page.getByRole("heading",{name:"Connect your existing n8n instance"})).toBeVisible();
 await expect(page.getByText("No placeholder records.",{exact:false})).toBeVisible();
 await page.getByLabel("n8n API key").fill("synthetic-n8n-api-key");
 await page.getByRole("button",{name:"Connect to n8n"}).click();
 await expect(page.getByRole("button",{name:/Provider reliability/})).toBeVisible();
 await expect(page.getByRole("button",{name:/Independent workflow/})).toBeVisible();
 external=true; // independent manual editor execution, not a dashboard dispatch
 await expect(page.getByRole("button",{name:"Inspect execution 42"})).toBeVisible({timeout:15000});
 await expect(page.getByRole("button",{name:"Execute Individual Probes · Running"})).toBeVisible();
 expect(posted).toBeNull();
 await page.getByRole("button",{name:"Overview",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Operations overview"})).toBeVisible();
 await expect(page.getByRole("table",{name:"Pipeline activity"})).toBeVisible();
 await expect(page.getByText("Active:",{exact:false})).toBeVisible();
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:info.outputPath("llmops-overview-dark.png"),fullPage:true});
 await page.getByRole("button",{name:"Switch to light theme"}).click();
 await expect(page.locator(".direct-shell")).toHaveAttribute("data-theme","light");
 await page.screenshot({path:info.outputPath("llmops-overview-light.png"),fullPage:true});
 await page.getByRole("button",{name:"Switch to dark theme"}).click();
 await page.getByRole("table",{name:"Pipeline activity"}).getByRole("button",{name:"Provider reliability"}).click();
 await page.getByLabel("Search executions").fill("not-an-execution");
 await expect(page.getByText("No matching observed executions.")).toBeVisible();
 await page.getByLabel("Search executions").fill("#42");
 await expect(page.getByRole("button",{name:"Inspect execution 42"})).toBeVisible();
 await page.getByLabel("Time range").selectOption("1");
 await expect(page.getByRole("button",{name:"Inspect execution 42"})).toBeVisible();
 await page.getByRole("button",{name:"Follow latest"}).click();
 await page.getByRole("button",{name:"Executions",exact:true}).click();
 await expect(page.getByRole("table",{name:"All execution history"})).toBeVisible();
 await expect(page.getByRole("list",{name:"Observed execution trends"})).toBeVisible();
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:info.outputPath("llmops-executions.png"),fullPage:true});
 await page.getByLabel("Status / provenance").selectOption("success");
 await expect(page.getByText("No matching retained executions.")).toBeVisible();
 await page.getByLabel("Status / provenance").selectOption("all");
 await page.getByRole("table",{name:"All execution history"}).getByRole("button",{name:"#42"}).click();
 await expect(page.getByRole("heading",{name:"Execution #42"})).toBeVisible();
 await page.getByRole("button",{name:"Evaluations",exact:true}).click();
 await expect(page.getByRole("table",{name:"Evaluation suite catalog"})).toBeVisible();
 await expect(page.getByText("Adapter not available",{exact:true})).toBeVisible();
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:info.outputPath("llmops-evaluation-registry.png"),fullPage:true});
 await page.getByRole("button",{name:"Workflows",exact:true}).click();
 await page.getByRole("button",{name:"Follow latest"}).click();
 finished=true;
 await expect(page.getByRole("heading",{name:"Validated benchmark output"})).toBeVisible({timeout:15000});
 await expect(page.getByText("Live · actual provider calls",{exact:true}).first()).toBeVisible();
 await expect(page.getByRole("table",{name:"Per-probe costs"})).toBeVisible();
 await page.getByRole("button",{name:"FinOps",exact:true}).click();
 await expect(page.getByRole("table",{name:"FinOps run history"})).toBeVisible();
 await expect(page.getByRole("table",{name:"FinOps run history"}).getByText("$0.004",{exact:true})).toBeVisible();
 await expect(page.getByRole("table",{name:"Daily FinOps evidence"})).toBeVisible();
 await page.screenshot({path:info.outputPath("finops-dark.png"),fullPage:true});
 await page.getByRole("button",{name:"Switch to light theme"}).click();
 await page.screenshot({path:info.outputPath("finops-light.png"),fullPage:true});
 await page.getByRole("button",{name:"Switch to dark theme"}).click();
 await page.getByRole("table",{name:"FinOps run history"}).getByRole("button",{name:"#42"}).click();
 await expect(page.getByRole("table",{name:"Per-probe costs"})).toBeVisible();
 await page.screenshot({path:info.outputPath("finops-per-run.png"),fullPage:true});
 await page.getByRole("button",{name:"Run workflow",exact:true}).click();
 await expect(page.getByRole("button",{name:"Trigger workflow"})).toBeDisabled();
 await expect(page.getByText("Fixture — simulated provider responses",{exact:true})).toHaveCount(0);
 await page.getByLabel("I authorize this live benchmark").check();
 await page.getByRole("button",{name:"Trigger workflow"}).click();
 expect(posted).toEqual({workflow_id:"provider-id",plan:{mode:"live",authorized:true,profiles:["deepseek-flash","deepseek-pro"],openai_model:"",repetitions:3,max_output_tokens:128}});
 await expect(page.getByText("Dispatch accepted.",{exact:false})).toBeVisible();
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:info.outputPath("direct-n8n-console.png"),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.getByRole("button",{name:"Overview",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Operations overview"})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:info.outputPath("llmops-overview-mobile.png"),fullPage:true});
 await page.setViewportSize({width:1280,height:720});
 await page.getByRole("button",{name:"Workflows",exact:true}).click();
 offline=true;
 await expect(page.getByText("Disconnected / stale",{exact:true})).toBeVisible({timeout:15000});
 await expect(page.getByRole("button",{name:"Run workflow",exact:true})).toBeDisabled();
 offline=false;
 await expect(page.getByText("Connected",{exact:true})).toBeVisible({timeout:15000});
 await page.getByRole("button",{name:"Alerts",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Observed alerts"})).toBeVisible();
 await page.screenshot({path:info.outputPath("llmops-alerts.png"),fullPage:true});
 await page.getByRole("button",{name:"Connection & settings"}).click();
 await expect(page.getByRole("heading",{name:"Instance settings"})).toBeVisible();
 await page.screenshot({path:info.outputPath("llmops-settings.png"),fullPage:true});
 await page.getByLabel("Managed workflow type",{exact:true}).selectOption("safety");
 await page.getByLabel("Schedule daily offline evaluation").check();
 await expect(page.getByRole("button",{name:"Install managed workflow"})).toBeDisabled();
 await page.getByLabel("Create and publish this separate managed workflow").check();
 await page.getByRole("button",{name:"Install managed workflow"}).click();
 expect(installed).toEqual({kind:"safety",schedule:true,authorized:true});
});
