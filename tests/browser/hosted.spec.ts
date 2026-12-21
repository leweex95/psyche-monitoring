import {test,expect} from "@playwright/test";
test("authorized hosted development route connects to the local monitor",async({page})=>{
 const requests:string[]=[];
 await page.route("https://leweex95.github.io/psyche-monitoring/**",async route=>{
  const path=new URL(route.request().url()).pathname.replace("/psyche-monitoring/dev/","/psyche-monitoring/");
  await route.fulfill({response:await route.fetch({url:"http://127.0.0.1:4173"+path})});
 });
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const path=new URL(route.request().url()).pathname;requests.push(path);
  const headers={"access-control-allow-origin":"https://leweex95.github.io","access-control-allow-headers":"authorization,content-type","access-control-allow-methods":"GET,POST,OPTIONS"};
  if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
  if(path==="/api/session")return route.fulfill({headers,json:{token:"synthetic-session-token-12345678901234567890"}});
  if(path==="/api/direct/state")return route.fulfill({headers,json:{connected:true,endpoint:"http://127.0.0.1:5678",last_sync_ms:Date.now(),error:null,limited:false,live_enabled:false,workflows:[],alerts:[],launches:[]}});
  return route.fulfill({headers,status:404});
 });
 await page.goto("https://leweex95.github.io/psyche-monitoring/dev/");
 const nav=page.getByRole("navigation",{name:"Product navigation"});
 await expect(nav.getByRole("button")).toHaveCount(4);
 await expect(page.getByText("Connected",{exact:true})).toBeVisible();
 for(const section of ["Model Evaluation","Unit Economics","Operations","Product Overview"])
  await nav.getByRole("button",{name:section,exact:true}).click();
 expect(requests).toContain("/api/session");expect(requests).toContain("/api/direct/state");
});
test("unauthorized origins show the private access notice",async({page})=>{
 await page.route("https://example.com/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  return route.fulfill({response:await route.fetch({url:"http://127.0.0.1:4173"+(path==="/"?"/psyche-monitoring/":path)})});
 });
 const requests:string[]=[];page.on("request",r=>{if(r.url().includes("127.0.0.1:8765"))requests.push(r.url())});
 await page.goto("https://example.com/");
 await expect(page.getByRole("heading",{name:"Owner monitoring dashboard"})).toBeVisible();
 expect(requests).toEqual([]);
});
