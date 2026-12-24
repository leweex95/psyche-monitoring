import {test,expect} from "@playwright/test";

// All requests are intercepted. No local services or providers are used.
for(const prefix of ["/psyche-monitoring/","/psyche-monitoring/dev/"]){
 test("connection recovery and guidance on "+prefix,async({page})=>{
  let mode:"offline"|"disconnected"|"connected"="offline";
  let sessions=0;
  const preview="http://127.0.0.1:"+(process.env.PLAYWRIGHT_PREVIEW_PORT??"4173");
  await page.route("https://api.github.com/**",r=>r.fulfill({status:503,headers:{"access-control-allow-origin":"*"}}));
  await page.route("https://leweex95.github.io/psyche-monitoring/**",async r=>{
   const path=new URL(r.request().url()).pathname;
   if(path.endsWith("release.json"))return r.fulfill({status:404});
   const local=path.replace("/psyche-monitoring/dev/","/psyche-monitoring/");
   return r.fulfill({response:await r.fetch({url:preview+local})});
  });
  await page.route("http://127.0.0.1:"+(prefix.includes("/dev/")?"18776":"8765")+"/**",async r=>{
   if(mode==="offline")return r.abort("failed");
   const path=new URL(r.request().url()).pathname;
   const headers={"access-control-allow-origin":"https://leweex95.github.io","access-control-allow-headers":"authorization,content-type","access-control-allow-methods":"GET,POST,OPTIONS"};
   if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers});
   if(path==="/api/session"){sessions++;return r.fulfill({headers,json:{token:"synthetic-session-token-12345678901234567890"}})}
   if(path==="/api/direct/state"||path==="/api/direct/refresh"){
    const connected=mode==="connected";
    return r.fulfill({headers,json:{connected,endpoint:"http://127.0.0.1:5678",last_sync_ms:Date.now(),error:connected?null:"Disconnected",limited:false,live_enabled:false,workflows:[],alerts:[],launches:[]}});
   }
   return r.fulfill({status:404,headers});
  });
  await page.goto("https://leweex95.github.io"+prefix);
  const status=page.getByRole("button",{name:"Monitor unreachable"});
  await expect(status).toBeVisible();
  await status.hover();
  await expect(page.getByRole("tooltip")).toContainText("Retry connection");
  await status.click();
  await expect(page.getByRole("heading",{name:"Start the local monitor"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Connection settings",exact:true})).toHaveCount(0);
  mode="disconnected";
  await page.getByRole("button",{name:"Retry connection"}).click();
  await expect(page.getByRole("heading",{name:"Connect your existing n8n instance"})).toBeVisible();
  expect(sessions).toBeGreaterThan(0);
  mode="connected";
  await page.getByRole("button",{name:"Retry connection"}).click();
  await expect(page.getByRole("button",{name:"Connected",exact:true})).toBeVisible();
  await expect(page.locator('[aria-label="Connection recovery"]')).toHaveCount(0);
 });
}
