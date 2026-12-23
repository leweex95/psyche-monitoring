import {test,expect,type Page} from "@playwright/test";

// Synthetic, intercepted responses only. No monitor, credentials or provider calls.
async function mockMonitor(page:Page){
 let mode:"ready"|"offline"|"stale"|"disconnected"="ready";
 const base="http://127.0.0.1:"+(process.env.PLAYWRIGHT_PREVIEW_PORT??"4173");
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(!path.startsWith("/api/"))return route.fulfill({response:await route.fetch({url:base+path})});
  if(mode==="offline")return route.abort("failed");
  if(path==="/api/session")return route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});
  const connected=mode!=="disconnected",last_sync_ms=Date.now()-(mode==="stale"?60000:0);
  if(path==="/api/direct/state")return route.fulfill({json:{connected,endpoint:"http://127.0.0.1:5678",last_sync_ms,error:connected?null:"Disconnected",limited:false,live_enabled:false,workflows:[],alerts:[],launches:[]}});
  if(path==="/api/direct/operations")return route.fulfill({json:{schema_version:1,connected,last_sync_ms,discovery_limited:false,history_limit:1000,history_at_capacity:false,executions:[]}});
  if(path==="/api/direct/finops")return route.fulfill({json:{schema_version:1,currency:"USD",connected,last_sync_ms,limited:false,runs:[]}});
  if(path==="/api/direct/budget")return route.fulfill({json:{schema_version:1,currency:"USD",configured:false,catalog:null,policy:null,utc_day:"2026-01-01",reserved_usd:null,total_reserved_usd:null,capacity:null}});
  return route.fulfill({status:404});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 return (next:typeof mode)=>{mode=next};
}
test("incident evidence, recovery and browser history",async({page},info)=>{
 const setMode=await mockMonitor(page);
 const nav=page.getByRole("navigation",{name:"Product navigation"});
 await expect(page.getByText("Connected",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Incident history →"}).click();
 await expect(page).toHaveURL(/operations\/\?view=incidents$/);
 await expect(page.getByText("No observed regression or execution alerts.")).toBeVisible();
 await page.reload();
 await expect(page.getByRole("link",{name:"Incidents",exact:true})).toHaveAttribute("aria-current","page");
 await page.getByRole("link",{name:"Execution history",exact:true}).click();
 await expect(page).toHaveURL(/view=history$/);
 await page.goBack();
 await expect(page.getByRole("link",{name:"Incidents",exact:true})).toHaveAttribute("aria-current","page");
 await page.goForward();
 await expect(page.getByRole("link",{name:"Execution history",exact:true})).toHaveAttribute("aria-current","page");
 await nav.getByRole("link",{name:"Operations",exact:true}).click();
 await page.getByRole("link",{name:"Incidents",exact:true}).click();
 setMode("offline");
 await expect(page.getByText("Alert state unavailable. Reconnect to verify incident history.")).toBeVisible({timeout:20000});
 await expect(page.getByText("No observed regression or execution alerts.")).toHaveCount(0);
 await page.screenshot({path:info.outputPath("incidents-offline.png")});
 setMode("ready");
 await page.getByRole("button",{name:"Retry connection"}).click();
 await expect(page.getByText("No observed regression or execution alerts.")).toBeVisible({timeout:20000});
 setMode("stale");
 await expect(page.getByText("Alert state unavailable. Reconnect to verify incident history.")).toBeVisible({timeout:20000});
 setMode("disconnected");
 await expect(page.getByText("Alert state unavailable. Reconnect to verify incident history.")).toBeVisible();
});
test("four sections, themes, focus and responsive navigation",async({page},info)=>{
 await mockMonitor(page);
 const nav=page.getByRole("navigation",{name:"Product navigation"});
 for(const width of [1440,768,390]){
  await page.setViewportSize({width,height:900});
  for(const theme of ["dark","light"]){
   const shell=page.locator(".direct-shell");
   if(await shell.getAttribute("data-theme")!==theme)
    await page.getByRole("button",{name:"Switch to "+theme+" theme"}).click();
   for(const section of ["Product Overview","Model Evaluation","Unit Economics","Operations"]){
    await nav.getByRole("link",{name:section,exact:true}).click();
    await expect(page.getByRole("heading",{name:section,exact:true,level:1})).toBeVisible();
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if(width===390||width===1440)await page.screenshot({path:info.outputPath(width+"-"+theme+"-"+section.replaceAll(" ","-")+".png")});
   }
   await nav.getByRole("link",{name:"Product Overview"}).focus();
   await page.keyboard.press("Tab");
   expect(await page.evaluate(()=>document.activeElement?.matches(":focus-visible"))).toBe(true);
  }
 }
});

