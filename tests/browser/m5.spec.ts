import {test,expect} from "@playwright/test";
test("M5 evaluation controls dispatch free by default and require paid consent",async({page},info)=>{
 const calls:unknown[]=[];let active=false;const id="m5-"+"a".repeat(24);
 await page.route("https://api.github.com/**",()=>{throw Error("Private console must not contact GitHub")});
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==="/api/session"){await route.fulfill({json:{token:"synthetic-local-session-token-123456"}});return}
  if(url.pathname.startsWith("/api/")){
   expect(req.headers().authorization).toBe("Bearer synthetic-local-session-token-123456");
   if(url.pathname==="/api/direct/state"){await route.fulfill({json:{connected:false,endpoint:"http://127.0.0.1:5678",last_sync_ms:null,error:"Disconnected",limited:false,live_enabled:true,workflows:[],alerts:[],launches:[]}});return}
   if(url.pathname==="/api/direct/evaluations"){await route.fulfill({json:{schema_version:1,suites:[]}});return}
   if(url.pathname==="/api/direct/m5"){await route.fulfill({json:{schema_version:1,live_enabled:true,request_limits:{conversation:36,safety:12,"extraction-4vr":24,consolidation:21},runs:active?[{id,provider:"textgenhub.chatgpt",started_ms:1760000000000,finished_ms:1760000001000,state:"provider_probe_failed",report:{provider:"textgenhub.chatgpt",status:"provider_probe_failed",checks:{ready:false},suites:[]}}]:[]}});return}
   if(url.pathname==="/api/direct/m5-run"){calls.push(req.postDataJSON());active=true;await route.fulfill({status:202,json:{run_id:id,status:"accepted"}});return}
   await route.fulfill({status:404});return
  }
  await route.fulfill({response:await route.fetch({url:"http://127.0.0.1:4173"+url.pathname})})
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 await page.getByRole("button",{name:"Evaluations",exact:true}).click();
 await expect(page.getByLabel("M5 provider")).toHaveValue("textgenhub.chatgpt");
 const button=page.getByRole("button",{name:"Run M5 acceptance"});
 await expect(button).toBeDisabled();
 await page.getByLabel("Authorize this M5 run").check();
 await expect(button).toBeEnabled();
 await button.click();
 await expect.poll(()=>calls.length).toBe(1);
 expect(calls[0]).toEqual({provider:"textgenhub.chatgpt",authorized:true,allow_paid:false});
 await expect(page.getByRole("table",{name:"M5 run history"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"TextGenHub · free · provider probe failed"})).toBeVisible();
 await page.getByLabel("M5 provider").selectOption("deepseek");
 await page.getByLabel("Authorize this M5 run").check();
 await expect(button).toBeDisabled();
 await page.getByLabel("Authorize billed DeepSeek API calls").check();
 await expect(button).toBeEnabled();
 await button.click();
 await expect.poll(()=>calls.length).toBe(2);
 expect(calls[1]).toEqual({provider:"deepseek",authorized:true,allow_paid:true});
 await page.screenshot({path:info.outputPath("m5-monitoring.png"),fullPage:true});
});
