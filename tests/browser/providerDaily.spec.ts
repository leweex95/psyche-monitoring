import {test,expect} from "@playwright/test";

test("daily provider evidence is charted and links only matched executions",async({page})=>{
 const now=Date.now();
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/session")return route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});
  if(path==="/api/direct/state")return route.fulfill({json:{connected:true,endpoint:"http://127.0.0.1:5678",last_sync_ms:now,error:null,limited:false,live_enabled:true,alerts:[],launches:[],workflows:[{id:"daily",name:"Daily provider",active:true,kind:"provider-daily",managed:true,schedule:true,latest:null},{id:"legacy",name:"Provider Reliability Benchmark v2",active:false,kind:null,managed:false,schedule:false,latest:null}]}});
  if(path==="/api/direct/operations")return route.fulfill({json:{schema_version:1,connected:true,last_sync_ms:now,discovery_limited:false,history_limit:1000,history_at_capacity:false,executions:[]}});
  if(path==="/api/direct/finops")return route.fulfill({json:{schema_version:1,currency:"USD",connected:true,last_sync_ms:now,limited:false,runs:[]}});
  if(path==="/api/direct/provider-daily")return route.fulfill({json:{schema_version:1,days:[{day:"2026-01-02",started_ms:Date.parse("2026-01-02T03:04:05Z"),execution_id:"42",workflow_id:"daily",providers:[{provider:"deepseek",status:"blocked",latency_ms:230,retry_count:0},{provider:"textgenhub.chatgpt",status:"passed",latency_ms:900,input_tokens:6,output_tokens:1,token_source:"estimated",retry_count:0}]}]}});
  if(path.startsWith("/api/"))return route.fulfill({status:404});
  return route.fulfill({response:await route.fetch({url:"http://127.0.0.1:4173"+path})});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("button",{name:"Operations",exact:true}).click();
 const chart=page.getByRole("region",{name:"Provider latency chart"});
 await expect(chart.getByRole("heading",{name:"Daily provider reliability"})).toBeVisible();
 const table=chart.getByRole("table",{name:"Daily provider checks"});
 await expect(table.getByText("2026-01-02 03:04:05 UTC")).toBeVisible();
 await expect(table.getByText("Passed",{exact:true})).toHaveClass(/success/);
 await expect(table.getByText("Blocked",{exact:true})).toHaveClass(/attention/);
 await expect(table.getByText("Estimated",{exact:true})).toHaveCount(2);
 await expect(table.getByRole("columnheader",{name:"Retries"})).toBeVisible();
 await expect(page.getByRole("button",{name:"Provider Reliability Benchmark v2"})).toHaveCount(0);
 await expect(chart.getByRole("link",{name:"#42 ↗"})).toHaveAttribute("href","http://localhost:5678/workflow/daily/executions/42");
 await chart.getByRole("button",{name:"DeepSeek"}).click();
 await expect(chart.getByRole("button",{name:"DeepSeek"})).toHaveAttribute("aria-pressed","false");
});
