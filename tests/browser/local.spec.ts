import {test,expect} from "@playwright/test";
import {fixture} from "../fixture";
test("private local live UI requires authorization and reads actual run progress contract",async({page},info)=>{
 let body:unknown=null;let started=false;let reads=0;
 const runId="n8n-local-123456abcdef-1760000002000";
 let disconnect=false;
 const trace=()=>({schema_version:1,run_id:runId,source:"n8n_event_bus",available:true,execution_id:"42",state:reads>=3?"completed":"running",observed_ms:Date.now(),last_event_ms:Date.now(),nodes:[{id:"start",name:"Manual Benchmark",type:"webhook",status:"finished",started_ms:1760000002000,finished_ms:1760000003000},{id:"execute",name:"Execute Individual Probes",type:"executeCommand",status:reads>=3?"finished":"running",started_ms:1760000003000,finished_ms:reads>=3?1760000004000:null}],edges:[{from:"start",to:"execute",output:0}],probes:Array.from({length:18},(_,index)=>({index,profile:"deepseek-flash",probe:"generation",repetition:index+1,status:index<(reads>=3?18:6)?"passed":index===6?"running":"unobserved"}))});
 // Authored synthetic live-shaped response; not an observed provider measurement.
 const report=fixture(runId);
 const live={...report,mode:"live",fixture_only:false,contract:{...report.contract,mode:"live"},
   logical_calls_observed:15,
   groups:report.groups.map(g=>{
    const model=g.profile_id==="fixture-ok"?"deepseek-flash":"deepseek-v4-pro";
    const profile_id=g.profile_id==="fixture-ok"?"deepseek-flash":"deepseek-pro";
    const calls=g.eligible_observed;
    const passed=g.statuses.passed??0;
    return {...g,profile_id,provider:"deepseek",requested_model:model,logical_calls_observed:calls,
      latency_samples:passed,latency_p50_ms:passed?500:null,latency_p95_ms:passed?800:null,
      model_identity:calls?{match:calls}:{},input_tokens:{reported_sum:calls?calls*11:null,observed_count:calls,attempted_count:calls},
      output_tokens:{reported_sum:calls?calls*3:null,observed_count:calls,attempted_count:calls}}
   }),
 };
 await page.route("https://api.github.com/**",()=>{throw Error("Local operator must not contact GitHub")});
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.pathname.startsWith("/api/")){
   if(url.pathname==="/api/session"){await route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});return}
   expect(request.headers().authorization).toBe("Bearer synthetic-session-token-12345678901234567890");
   if(url.pathname==="/api/reports"){await route.fulfill({json:started&&reads>=3?[live]:[]});return}
   if(url.pathname==="/api/state"){
    if(disconnect){await route.fulfill({status:503});return}
    if(started)reads++;
    await route.fulfill({json:{live_enabled:true,current:started?{run_id:runId,mode:"live",status:reads>=3?"completed":"running",planned:18,finished:reads>=3?18:6,counts:{passed:reads>=3?12:6,failed:reads>=3?3:0,unsupported:reads>=3?3:0},error:null,telemetry:trace()}:null}});return;
   }
   if(url.pathname==="/api/run"){
    body=request.postDataJSON();started=true;
    await route.fulfill({status:202,json:{run_id:runId,mode:"live",status:"running",planned:18,error:null}});return;
   }
   await route.fulfill({status:404});return;
  }
  const response=await route.fetch({url:"http://127.0.0.1:4173"+url.pathname});await route.fulfill({response});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 await expect(page.getByRole("heading",{name:"Private experiment execution"})).toBeVisible();
 await expect(page.getByText("Live execution enabled on this host")).toBeVisible();
 await page.getByLabel("Local execution mode").selectOption("live");
 await expect(page.getByRole("button",{name:"Run authorized live benchmark"})).toBeDisabled();
 await page.getByLabel("I authorize this bounded live provider run").check();
 await page.getByRole("button",{name:"Run authorized live benchmark"}).click();
 expect(body).toEqual({mode:"live",authorized:true,profiles:["deepseek-flash","deepseek-pro"],openai_model:"",repetitions:3,max_output_tokens:128});
 await expect(page.getByRole("button",{name:"Execute Individual Probes · Running"})).toBeVisible({timeout:15000});
 await page.getByRole("button",{name:"Follow active node"}).click();
 await expect(page.locator(".trace-detail")).toContainText("Execute Individual Probes");
 await page.getByLabel("Filter probe status").selectOption("running");
 await expect(page.locator(".probe-tile")).toHaveCount(1);
 await page.getByLabel("Filter probe status").selectOption("all");
 await expect(page.getByText("18 / 18 probe records finalized")).toBeVisible({timeout:15000});
 await expect(page.getByRole("button",{name:"Execute Individual Probes · Finished"})).toBeVisible();
 await expect(page.getByLabel("Selected run")).toHaveValue(runId);
 await expect(page.locator("#performance .recharts-wrapper")).toBeVisible();
 await expect(page.getByText("deepseek-v4-pro",{exact:false}).first()).toBeVisible();
 await page.screenshot({path:info.outputPath("private-operator.png"),fullPage:true});
 disconnect=true;
 await expect(page.getByText("Disconnected / reconnecting",{exact:true})).toBeVisible({timeout:10000});
 await expect(page.getByText("Stale connection",{exact:true})).toBeVisible();
 disconnect=false;
 await expect(page.getByText("Connected · polling every 2 s",{exact:true})).toBeVisible({timeout:10000});
});
