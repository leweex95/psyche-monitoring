import {test,expect} from "@playwright/test";
const preview="http://127.0.0.1:"+(process.env.PLAYWRIGHT_PREVIEW_PORT??"4173");
test("authorized hosted development route connects to the local monitor",async({page})=>{
 const requests:string[]=[];
 await page.route("https://api.github.com/**",route=>route.fulfill({status:503,headers:{"access-control-allow-origin":"*"}}));
 await page.route("https://leweex95.github.io/psyche-monitoring/**",async route=>{
  const path=new URL(route.request().url()).pathname.replace("/psyche-monitoring/dev/","/psyche-monitoring/");
  if(path==="/psyche-monitoring/release.json")return route.fulfill({status:404});
  await route.fulfill({response:await route.fetch({url:preview+path})});
 });
 await page.route("http://127.0.0.1:18776/**",async route=>{
  const path=new URL(route.request().url()).pathname;requests.push(path);
  const headers={"access-control-allow-origin":"https://leweex95.github.io","access-control-allow-headers":"authorization,content-type","access-control-allow-methods":"GET,POST,OPTIONS"};
  if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
  if(path==="/api/session")return route.fulfill({headers,json:{token:"synthetic-session-token-12345678901234567890"}});
  if(path==="/api/direct/state")return route.fulfill({headers,json:{connected:true,endpoint:"http://127.0.0.1:5678",last_sync_ms:Date.now(),error:null,limited:false,live_enabled:false,workflows:[],alerts:[],launches:[]}});
  return route.fulfill({headers,status:404});
 });
 await page.goto("https://leweex95.github.io/psyche-monitoring/dev/");
 const nav=page.getByRole("navigation",{name:"Product navigation"});
 await expect(nav.getByRole("link")).toHaveCount(4);
 await expect(page.getByText("Connected",{exact:true})).toBeVisible();
 for(const section of ["Model Evaluation","Unit Economics","Operations","Product Overview"])
  await nav.getByRole("link",{name:section,exact:true}).click();
 expect(requests).toContain("/api/session");expect(requests).toContain("/api/direct/state");
});

test("development deployment status separates unreleased and unmerged commits and links failures",async({page})=>{
 const prod="a".repeat(40),dev="b".repeat(40),master="c".repeat(40);
 await page.route("https://leweex95.github.io/psyche-monitoring/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.endsWith("/release.json"))return route.fulfill({json:{production:prod,development:{sha:dev,ref:"refs/heads/feature/example"}}});
  const local=path.replace("/psyche-monitoring/dev/","/psyche-monitoring/");
  return route.fulfill({response:await route.fetch({url:preview+local})});
 });
 await page.route("https://api.github.com/**",route=>{
  const path=new URL(route.request().url()).pathname;
  const body=path.endsWith("/commits/master")?{sha:master}:path.includes("/compare/"+prod)?
   {status:"ahead",ahead_by:3,behind_by:0}:path.includes("/compare/"+master+"..."+dev)?
   {status:"diverged",ahead_by:2,behind_by:3}:
   path.includes("/jobs")?{jobs:[{name:"deploy",status:"completed",conclusion:path.includes("/124/")?"skipped":path.includes("/123/")?"success":"failure"}]}:
   {workflow_runs:[{id:124,status:"completed",conclusion:"success",updated_at:"2026-01-02T00:00:00Z"},
     {id:123,status:"completed",conclusion:"success",updated_at:"2026-01-01T00:00:00Z"},
     {id:122,status:"completed",conclusion:"failure",updated_at:"2025-12-31T00:00:00Z"}]};
  return route.fulfill({json:body,headers:{"access-control-allow-origin":"*"}});
 });
 await page.route("http://127.0.0.1:18776/**",route=>route.fulfill({status:503,headers:{"access-control-allow-origin":"https://leweex95.github.io"}}));
 await page.goto("https://leweex95.github.io/psyche-monitoring/dev/");
 await page.setViewportSize({width:1280,height:900});
 const status=page.locator("aside .deployment-status");
 await expect(status).toHaveClass(/deployment-mismatch/);
 await status.locator("summary").click();
 await expect(page.getByText("Review for the next production deployment.")).toBeVisible();
 await expect(page.getByText("3 merged commits awaiting production.")).toBeVisible();
 await expect(page.getByText("2 development commits are not on master.")).toBeVisible();
 await expect(page.getByRole("link",{name:"Run #123"})).toHaveAttribute("href","https://github.com/leweex95/psyche-monitoring/actions/runs/123");
 await expect(page.getByText("Latest deployment succeeded")).toBeVisible();
 await expect(page.getByRole("link",{name:master.slice(0,12)})).toBeVisible();
 const sidebar=page.locator(".dev-sidebar-layout .direct-sidebar");
 const dimensions=()=>sidebar.evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth,height:el.clientHeight,scrollHeight:el.scrollHeight}));
 const expanded=await dimensions();
 expect(expanded.scrollWidth).toBeLessThanOrEqual(expanded.width);
 expect(expanded.scrollHeight).toBeLessThanOrEqual(expanded.height);
 const telemetry=await page.getByText("Telemetry stays on this device").boundingBox();
 const n8n=await page.getByRole("link",{name:/Open n8n/}).boundingBox();
 expect(n8n!.y).toBeGreaterThan(telemetry!.y);
 const toggle=page.getByRole("button",{name:"Collapse navigation"});
 await expect(toggle.getByText("Collapse navigation")).toBeVisible();
 const toggleBox=await toggle.boundingBox();
 const sidebarBox=await sidebar.boundingBox();
 expect(sidebarBox!.y+sidebarBox!.height-toggleBox!.y-toggleBox!.height).toBeLessThanOrEqual(12);
 expect(sidebarBox!.x+sidebarBox!.width-toggleBox!.x-toggleBox!.width).toBeLessThanOrEqual(22);

 await page.getByRole("button",{name:"Collapse navigation"}).click();
 const indicator=page.getByRole("button",{name:/Dev \/ prod mismatch/});
 await expect(indicator).toHaveClass(/deployment-mismatch/);
 const expand=page.getByRole("button",{name:"Expand navigation",exact:true});
 await expect(expand.locator("svg")).toBeVisible();
 await expect(expand.getByText("Collapse navigation")).toHaveCount(0);
 const compact=await dimensions();
 expect(compact.scrollWidth).toBeLessThanOrEqual(compact.width);
 expect(compact.scrollHeight).toBeLessThanOrEqual(compact.height);
 await indicator.click();
 await expect(page.locator("aside .deployment-status")).toBeVisible();
});
test("unauthorized origins show the private access notice",async({page})=>{
 await page.route("https://example.com/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  return route.fulfill({response:await route.fetch({url:preview+(path==="/"?"/psyche-monitoring/":path)})});
 });
 const requests:string[]=[];page.on("request",r=>{if(r.url().includes("127.0.0.1:8765"))requests.push(r.url())});
 await page.goto("https://example.com/");
 await expect(page.getByRole("heading",{name:"Owner monitoring dashboard"})).toBeVisible();
 expect(requests).toEqual([]);
});
