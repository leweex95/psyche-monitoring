import {test,expect} from "@playwright/test";

test("workflow control triage, sorting and inspectors use local evidence",async({page})=>{
 const now=Date.now();
 const make=(id:string,workflow_id:string,status:string)=>({id,workflow_id,status,trigger:"manual",started_ms:now-60000,stopped_ms:now-59000,data_kind:null,decision:null,output_available:false});
 const failed=make("1","f","error"),passed={...make("2","s","success"),data_kind:"offline_evaluation",decision:"pass",output_available:true};
 const workflows=[
  {id:"s",name:"Safety fallback",active:true,kind:"safety",managed:true,schedule:true,fingerprint:"a".repeat(64),latest:passed},
  {id:"n",name:"Unnamed workflow",active:false,kind:null,managed:false,schedule:false,latest:null},
  {id:"f",name:"Failed evaluation",active:true,kind:"retrieval",managed:true,schedule:false,latest:failed}
 ];
 await page.route("https://api.github.com/**",()=>{throw Error("No external telemetry requests")});
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/session"){await route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});return}
  if(path==="/api/direct/state"){await route.fulfill({json:{connected:true,endpoint:"http://127.0.0.1:5678",last_sync_ms:Date.now(),error:null,limited:false,live_enabled:false,workflows,alerts:[],launches:[]}});return}
  if(path==="/api/direct/operations"){await route.fulfill({json:{schema_version:1,connected:true,last_sync_ms:Date.now(),discovery_limited:false,history_limit:1000,history_at_capacity:false,executions:[passed,failed]}});return}
  if(path==="/api/direct/finops"){await route.fulfill({json:{schema_version:1,currency:"USD",connected:true,last_sync_ms:Date.now(),limited:false,runs:[]}});return}
  if(path==="/api/direct/budget"){await route.fulfill({json:{schema_version:1,currency:"USD",configured:false,catalog:null,policy:null,utc_day:"2026-01-01",reserved_usd:null,total_reserved_usd:null,capacity:null}});return}
  if(path.startsWith("/api/direct/history/")){const id=path.split("/").at(-1);await route.fulfill({json:[passed,failed].filter(r=>r.workflow_id===id)});return}
  if(path.startsWith("/api/direct/execution/")){const r=[passed,failed].find(r=>r.id===path.split("/").at(-1));await route.fulfill({json:{...r,detail:null,alert:null}});return}
  if(path.startsWith("/api/")){await route.fulfill({status:404});return}
  await route.fulfill({response:await route.fetch({url:`http://127.0.0.1:${process.env.PLAYWRIGHT_PREVIEW_PORT??"4173"}`+path})});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("link",{name:"Operations",exact:true}).click();
 const table=page.getByRole("table",{name:"Workflow control table"});
 await expect(table).toBeVisible();
 await expect(page.getByText("SELECTED WORKFLOW",{exact:true})).toHaveCount(0);
 await expect(page.getByRole("heading",{name:"Execution history",exact:true})).toHaveCount(0);
 await expect(table.getByText("Other", {exact:true})).toHaveCount(0);
 await expect(page.getByLabel("Group by purpose")).toHaveCount(0);
 await expect(table.getByText("Safety",{exact:true}).first()).toBeVisible();
 await expect(table.getByRole("row",{name:/Safety fallback/})).toContainText("Ready");
 await expect(table.getByRole("row",{name:/Unnamed workflow/})).toHaveCount(0);
 await expect(page.getByRole("button",{name:"Attention",exact:true})).toHaveCount(0);
 await expect(table.getByRole("link",{name:"Open Safety fallback in n8n (new tab)"})).toHaveAttribute("href","http://localhost:5678/workflow/s");
 await expect(table.getByRole("link",{name:"Open Local memory retrieval in n8n (new tab)"})).toHaveAttribute("href","http://localhost:5678/workflow/f");
 await page.getByRole("button",{name:"Failed",exact:true}).click();
 await expect(table.locator("tbody tr:not(.control-group)")).toHaveCount(1);
 await page.getByRole("button",{name:"Success",exact:true}).click();
 await expect(table.locator("tbody tr:not(.control-group)")).toHaveCount(1);
 await table.getByRole("button",{name:"Safety fallback"}).click();
 const drawer=page.getByRole("dialog",{name:/Workflow inspector/});
 await expect(drawer).toBeVisible();
 await expect(drawer.getByText("Unattributed",{exact:true})).toBeVisible();
 await expect(drawer.getByText("#2",{exact:true})).toBeVisible();
 await drawer.getByRole("button",{name:"View workflow details"}).click();
 await expect(drawer.getByRole("region",{name:"Technical details"})).toBeVisible();
 await drawer.getByRole("button",{name:"Hide technical details"}).click();
 await page.keyboard.press("Escape");
 await expect(drawer).toHaveCount(0);
 await page.getByRole("button",{name:"No Data",exact:true}).click();
 await expect(table.locator("tbody tr:not(.control-group)")).toHaveCount(0);
 await expect(page.getByRole("heading",{name:"Execution history",exact:true})).toHaveCount(0);
 await expect(page.getByRole("button",{name:"Unpublished",exact:true})).toHaveCount(0);
 await expect(page.getByRole("button",{name:"Manage workflows"})).toHaveCount(0);
 await page.getByRole("button",{name:"All",exact:true}).click();
 await page.getByLabel("Search workflows").fill("aaaa");
 await expect(table.locator("tbody tr:not(.control-group)")).toHaveCount(1);
 await page.getByLabel("Search workflows").fill("");
 await page.getByLabel("Trigger filter",{exact:true}).selectOption("schedule");
 await expect(table.locator("tbody tr:not(.control-group)")).toHaveCount(1);
 await expect(table.getByText("Safety",{exact:true}).first()).toBeVisible();
 const before=await table.boundingBox();
 await table.getByRole("checkbox",{name:"Select all available Safety workflows"}).check();
 await expect(page.getByText("1 selected")).toBeVisible();
 const after=await table.boundingBox();
 expect(after?.y).toBe(before?.y);
 await expect(page.getByRole("complementary",{name:"Selected workflow actions"})).toHaveCSS("position","fixed");
 await page.getByRole("button",{name:"Clear",exact:true}).click();
 await table.locator(".group-help-button").first().hover();
 await expect(page.getByRole("tooltip")).toContainText("safety layer");
 await table.getByRole("button",{name:"Safety fallback"}).click();
 await drawer.getByRole("button",{name:"Execution history"}).click();
 await expect(page.getByRole("heading",{name:"Execution history",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Back to Operations"}).click();
 await expect(table).toBeVisible();
 await expect(page.getByRole("heading",{name:"Execution history",exact:true})).toHaveCount(0);
});
