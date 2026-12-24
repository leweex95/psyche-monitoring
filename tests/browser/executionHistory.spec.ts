import {test,expect,type Page} from "@playwright/test";
import {readFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";

const fixtures=JSON.parse(readFileSync(new URL("../fixtures/execution-history-contract.json",import.meta.url),"utf8"));
const now=1760000000000;
const summaries=fixtures.map((f:{summary:unknown})=>f.summary);
const workflow=(id:string,name:string,kind:string,latest:unknown)=>({id,name,kind,active:true,managed:true,schedule:false,latest});
const snapshot={connected:true,endpoint:"http://127.0.0.1:5678",last_sync_ms:now,error:null,limited:false,live_enabled:false,
 workflows:[workflow("conversation-id","Psyche | conversation-r1","eval-conversation-r1",summaries.find((r:{id:string})=>r.id==="46")),
  workflow("daily-id","Psyche | daily provider","provider-daily",summaries.find((r:{id:string})=>r.id==="54"))],alerts:[],launches:[]};
async function setup(page:Page,preview="http://127.0.0.1:4173",historical=false){
 const removed=structuredClone(fixtures.find((f:{summary:{id:string}})=>f.summary.id==="45"));
 removed.summary.id="55";removed.summary.workflow_id="removed-id";
 removed.inspection.id="55";removed.inspection.workflow_id="removed-id";
 const records=historical?[...fixtures,removed]:fixtures;
 const visible=historical?[...summaries,removed.summary]:summaries;
 await page.clock.setFixedTime(new Date(now));
 await page.route("https://api.github.com/**",()=>{throw Error("Unexpected external request")});
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/session"){await route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});return}
  if(path.startsWith("/api/")){
   expect(route.request().headers().authorization).toBe("Bearer synthetic-session-token-12345678901234567890");
   let json:unknown;
   if(path==="/api/direct/state")json=snapshot;
   else if(path==="/api/direct/operations")json={schema_version:1,connected:true,last_sync_ms:now,discovery_limited:false,history_limit:1000,history_at_capacity:false,executions:visible,daily_acceptance:null};
   else if(path.startsWith("/api/direct/history/"))json=visible.filter((r:{workflow_id:string})=>r.workflow_id===path.split("/").at(-1));
   else if(path.startsWith("/api/direct/execution/"))json=records.find((f:{summary:{id:string}})=>f.summary.id===path.split("/").at(-1))?.inspection;
   if(json===undefined){await route.fulfill({status:404});return}
   await route.fulfill({json});return;
  }
  await route.fulfill({response:await route.fetch({url:preview+path})});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/operations/?view=history");
}
async function capture(page:Page,name:string){
 const dir=process.env.EXECUTION_HISTORY_SCREENSHOTS;
 if(dir){mkdirSync(dir,{recursive:true});await page.screenshot({path:join(dir,name),fullPage:true})}
}
test("execution explorer and inspector agree with backend contract",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await setup(page);
 const table=page.getByRole("table",{name:"All execution history"});
 await expect(table).toBeVisible();
 await expect(page.getByRole("heading",{name:"Daily scheduled evaluation acceptance"})).toHaveCount(0);
 await expect(page.getByRole("heading",{name:"Observed execution trends"})).toHaveCount(0);
 await expect(table.getByRole("row",{name:/#46/})).toContainText("Conversation exploration");
 await expect(table.getByRole("row",{name:/#46/})).toContainText("Inconclusive");
 await capture(page,"after-history.png");
 await page.getByLabel("Execution status").selectOption("success");
 await page.getByLabel("Evaluation outcome").selectOption("pass");
 await expect(table.getByRole("row")).toHaveCount(2);
 await expect(table.getByRole("button",{name:"#54"})).toBeVisible();
 await page.getByRole("button",{name:"Clear filters"}).click();
 await page.getByLabel("Provenance").selectOption("live");
 await expect(table.getByRole("button",{name:"#53"})).toBeVisible();
 await page.getByRole("button",{name:"Clear filters"}).click();
 await table.getByRole("button",{name:"#46"}).click();
 await expect(page.getByRole("heading",{name:"Execution #46"})).toBeVisible();
 await page.getByRole("button",{name:"Claim Model Evaluation · Finished"}).click();
 await expect(page.getByText("Showing 20 retained iterations.")).toBeVisible();
 await capture(page,"after-inspector.png");
 await page.getByRole("button",{name:"Follow latest"}).click();
 await page.getByRole("button",{name:"Inspect execution 45"}).click();
 await expect(page.getByRole("heading",{name:"Execution #45"})).toBeVisible();
 await expect(page.getByText("Last observed failed node: Claim Model Evaluation")).toBeVisible();
});
test("daily provider runtime and evaluation outcomes remain separate",async({page})=>{
 await setup(page);
 const table=page.getByRole("table",{name:"All execution history"});
 await table.getByRole("button",{name:"#53"}).click();
 await expect(page.getByRole("heading",{name:"Execution #53"})).toBeVisible();
 await expect(page.getByText("Daily provider outcome:")).toContainText("attention required");
 await page.getByRole("button",{name:"Inspect execution 54"}).click();
 await expect(page.getByRole("heading",{name:"Execution #54"})).toBeVisible();
 await expect(page.getByText("Daily provider outcome:")).toContainText("pass");
});
test("retained execution of removed workflow opens read-only inspector",async({page})=>{
 await setup(page,undefined,true);
 await page.getByRole("combobox",{name:"Workflow",exact:true}).selectOption("removed-id");
 await page.getByRole("button",{name:"#55"}).click();
 await expect(page.getByRole("heading",{name:"Execution #55"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Historical workflow removed-id"})).toBeVisible();
 await expect(page.getByRole("button",{name:"Run workflow"})).toBeDisabled();
});
test("capture unchanged baseline",async({page})=>{
 test.skip(!process.env.EXECUTION_HISTORY_BEFORE_PREVIEW,"Baseline preview not configured");
 await page.setViewportSize({width:1440,height:900});
 await setup(page,process.env.EXECUTION_HISTORY_BEFORE_PREVIEW);
 await expect(page.getByRole("table",{name:"All execution history"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Observed execution trends"})).toBeVisible();
 await capture(page,"before-history.png");
});
