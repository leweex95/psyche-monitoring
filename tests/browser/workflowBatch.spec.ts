import {test,expect} from "@playwright/test";

test("select all queues available workflows and exposes provider limitations",async({page})=>{
 test.setTimeout(90000);
 const launches:{workflow_id:string;mode:string;created_ms:number;status:string;execution_id:string}[]=[];
 const plans:unknown[]=[];
 const workflows=[
  {id:"a",name:"Safety · Managed",kind:"safety",active:true,managed:true,scope_supported:true,schedule:false,latest:null},
  {id:"b",name:"Retrieval · Managed",kind:"retrieval",active:true,managed:true,scope_supported:true,schedule:false,latest:null},
  {id:"c",name:"Conversation · Managed",kind:"eval-conversation",active:true,managed:true,scope_supported:true,schedule:false,latest:null},
  {id:"d",name:"My workflow",kind:null,active:false,managed:false,schedule:false,latest:null}
 ];
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/session")return route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});
  if(path==="/api/direct/state")return route.fulfill({json:{connected:true,endpoint:"http://127.0.0.1:5678",last_sync_ms:Date.now(),error:null,limited:false,live_enabled:true,deepseek_evaluation:{ready:true,reason:null},workflows,alerts:[],launches,browser_lease:{state:"unclaimed",run_id:null},browser_session_lock:"none_observed"}});
  if(path==="/api/direct/operations")return route.fulfill({json:{schema_version:1,connected:true,last_sync_ms:Date.now(),discovery_limited:false,history_limit:1000,history_at_capacity:false,executions:[]}});
  if(path==="/api/direct/finops")return route.fulfill({json:{schema_version:1,currency:"USD",connected:true,last_sync_ms:Date.now(),limited:false,runs:[]}});
  if(path==="/api/direct/launch"){
   const body=route.request().postDataJSON();
   plans.push(body.plan);
   launches.push({workflow_id:body.workflow_id,mode:body.plan.mode,created_ms:Date.now(),status:"observed",execution_id:String(launches.length+1)});
   return route.fulfill({status:202,json:{status:"accepted"}});
  }
  if(path.startsWith("/api/direct/history/")){
   const l=launches.find(x=>x.workflow_id===path.split("/").at(-1));
   return route.fulfill({json:l?[{id:l.execution_id,workflow_id:l.workflow_id,status:"success",trigger:"manual",started_ms:l.created_ms,stopped_ms:l.created_ms+1,data_kind:null,decision:null,output_available:false}]:[]});
  }
  if(path.startsWith("/api/"))return route.fulfill({status:404});
  return route.fulfill({response:await route.fetch({url:"http://127.0.0.1:"+(process.env.PLAYWRIGHT_PREVIEW_PORT??"4173")+path})});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Operations",exact:true}).click();
 const table=page.getByRole("table",{name:"Workflow control table"});
 await table.getByRole("row",{name:/Conversation quality/}).getByRole("button",{name:"Run",exact:true}).click();
 const config=page.getByRole("dialog",{name:"Run workflow"});
 await expect(config.getByLabel("LLM input")).toHaveValue("chatgpt");
 await expect(config.getByLabel("ChatGPT model")).toHaveValue("GPT-6 Luna");
 await expect(config.getByLabel("ChatGPT effort")).toHaveValue("Medium");
 await expect(config.getByRole("group",{name:"LLM input"}).getByLabel("Validation set")).toHaveCount(0);
 await expect(config.getByRole("group",{name:"Validation set"}).getByLabel("Validation set")).toHaveValue("reduced");
 await expect(config.getByRole("button",{name:"Trigger workflow"})).toBeEnabled();
 await page.keyboard.press("Escape");
 await expect(config).toHaveCount(0);
 await table.getByRole("row",{name:/Conversation quality/}).getByRole("button",{name:"Run",exact:true}).click();
 await expect(config).toBeVisible();
 await config.getByRole("button",{name:"Close"}).click();
 await table.getByRole("checkbox",{name:"Select all available workflows in view"}).check();
 await expect(page.getByText("3 selected")).toBeVisible();
 await expect(table.getByRole("checkbox",{name:"Select Unnamed workflow"})).toHaveCount(0);
 await page.getByRole("button",{name:"Run selected"}).click();
 const batch=page.getByRole("dialog",{name:"Run selected workflows"});
 await page.keyboard.press("Escape");
 await expect(batch).toHaveCount(0);
 await page.getByRole("button",{name:"Run selected"}).click();
 await expect(batch).toBeVisible();
 await batch.locator("summary").filter({hasText:"Conversation quality"}).click();
 await batch.getByLabel("LLM input").selectOption("deepseek");
 await expect(batch.getByText("DeepSeek API is ready for evaluations.")).toBeVisible();
 await expect(batch.getByText("Paid API request", {exact:true})).toBeVisible();
 await expect(batch.getByLabel("DeepSeek model")).toHaveValue("deepseek-flash");
 await batch.getByLabel("DeepSeek model").fill("unsupported");
 await expect(batch.getByRole("button",{name:"Start batch"})).toBeDisabled();
 await batch.getByLabel("DeepSeek model").fill("deepseek-flash");
 await batch.getByRole("button",{name:"Start batch"}).click();
 await expect(batch.getByRole("button",{name:"Done"})).toBeVisible({timeout:30000});
 expect(launches.map(x=>x.workflow_id).sort()).toEqual(["a","b","c"]);
 expect(plans).toContainEqual({mode:"eval-conversation",authorized:true,scope:"reduced",model_selection:{provider:"deepseek",model:"deepseek-flash"}});
 await batch.getByRole("button",{name:"Done"}).click();
});
