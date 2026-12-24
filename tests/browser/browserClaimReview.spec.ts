import {test,expect} from "@playwright/test";

test("retained browser claim requires explicit review before reconciliation",async({page})=>{
 const runId="n8n-eval-longitudinal-44-1760000002000";
 let claimed=true,posts=0;
 const snapshot=()=>({connected:true,endpoint:"http://127.0.0.1:5678",last_sync_ms:Date.now(),error:null,limited:false,live_enabled:false,workflows:[],alerts:[],launches:[],browser_lease:{state:claimed?"claimed":"unclaimed",run_id:claimed?runId:null},browser_session_lock:"none_observed"});
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(path==="/api/session"){await route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});return}
  if(path==="/api/direct/browser-recovery"){
   posts++;expect(request.postDataJSON()).toEqual({run_id:runId,confirmed_quiescent:true});claimed=false;
  }
  if(path==="/api/direct/operations"){await route.fulfill({json:{schema_version:1,connected:true,last_sync_ms:Date.now(),discovery_limited:false,history_limit:1000,history_at_capacity:false,executions:[]}});return}
  await route.fulfill({json:snapshot()});
 });
 await page.route("http://127.0.0.1:8765/psyche-monitoring/**",async route=>{
  const url=new URL(route.request().url());
  const response=await route.fetch({url:"http://127.0.0.1:"+(process.env.PLAYWRIGHT_PREVIEW_PORT??"4173")+url.pathname});
  await route.fulfill({response});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 await page.getByRole("button",{name:"Review browser claim"}).click();
 const reconcile=page.getByRole("button",{name:"Reconcile retained claim"});
 await expect(reconcile).toBeDisabled();
 await page.getByLabel("I verified the browser is idle and old workers have stopped.").check();
 await expect(reconcile).toBeDisabled();
 await page.getByLabel("I accept marking this run inconclusive without replay.").check();
 await reconcile.click();
 await expect(page.getByText("Retained claim reconciled. The original run remains inconclusive.")).toBeVisible();
 expect(posts).toBe(1);
});
