import {test,expect} from "@playwright/test";

test("overview exposes missing workflows and links findings to exact n8n runs",async({page})=>{
 const now=Date.now();
 const run=(id:string,wid:string,status:string,started_ms:number)=>({id,workflow_id:wid,status,trigger:"manual",started_ms,stopped_ms:started_ms+10,data_kind:null,decision:status==="success"?"pass":null,output_available:status==="success"});
 const rows=[run("101","a","success",now-1000),run("102","b","error",now-2000),run("103","b","error",now-48*3600000)];
 const workflows=["a","b","c"].map(id=>({id,name:"Workflow "+id,active:true,kind:null,managed:false,schedule:true,latest:null}));
 const alerts=[{...rows[1],alert:{kind:"execution_failure",message:"Observed failure",evidence_id:"f".repeat(64),status:"open",acknowledged_ms:null,resolved_ms:null}},
  {...rows[2],alert:{kind:"older_failure",message:"Older failure",evidence_id:"e".repeat(64),status:"open",acknowledged_ms:null,resolved_ms:null}}];
 const snapshot={connected:true,endpoint:"http://127.0.0.1:5678",last_sync_ms:now,error:null,limited:false,live_enabled:false,workflows,alerts,launches:[]};
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const url=new URL(route.request().url()),path=url.pathname;
  if(path==="/api/session"){await route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});return}
  if(path==="/api/direct/state"){await route.fulfill({json:snapshot});return}
  if(path==="/api/direct/operations"){await route.fulfill({json:{schema_version:1,connected:true,last_sync_ms:Date.now(),discovery_limited:false,history_limit:1000,history_at_capacity:false,executions:rows}});return}
  if(path==="/api/direct/finops"){await route.fulfill({json:{schema_version:1,currency:"USD",connected:true,last_sync_ms:Date.now(),limited:false,runs:[]}});return}
  if(path==="/api/direct/history/b"){await route.fulfill({json:rows.filter(r=>r.workflow_id==="b")});return}
  if(path.startsWith("/api/")){await route.fulfill({status:404});return}
  const response=await route.fetch({url:"http://127.0.0.1:4173"+path});await route.fulfill({response});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 await expect(page.getByRole("heading",{name:"Workflow outcomes"})).toBeVisible();
 await page.getByRole("button",{name:/Incomplete \/ no run observed/}).last().click();
 await expect(page.getByRole("link",{name:"Workflow c ↗"})).toHaveAttribute("href","http://localhost:5678/workflow/c");
 await page.getByRole("button",{name:/Failed \/ attention/}).last().click();
 await expect(page.getByRole("link",{name:"Execution #102 ↗"})).toHaveAttribute("href","http://localhost:5678/workflow/b/executions/102");
 await expect(page.getByText("Older failure",{exact:true})).toHaveCount(0);
 await page.getByRole("button",{name:"Inspect",exact:true}).click();
 await expect(page.getByRole("link",{name:"#103 ↗"})).toHaveAttribute("href","http://localhost:5678/workflow/b/executions/103");
 await page.getByLabel("Alert window").selectOption("168");
 await expect(page.getByText("Older failure",{exact:true})).toBeVisible();
});
