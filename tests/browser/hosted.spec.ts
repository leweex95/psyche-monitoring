import {test,expect} from "@playwright/test";

const pagesOrigin="https://leweex95.github.io";
const apiOrigin="http://127.0.0.1:8765";

test("published Pages UI connects to the owner's loopback monitoring service",async({page})=>{
 const calls:{url:string;method:string;origin:string|null;referer:string|null;body:string}[]=[];
 let connected=false;
 const snapshot=()=>({browser_session_lock:"none_observed",browser_lease:{state:"unclaimed",run_id:null},
  connected,last_sync_ms:connected?Date.now():null,endpoint:"http://127.0.0.1:5678",error:null,limited:false,
  live_enabled:false,workflows:connected?[{id:"workflow-1",name:"Synthetic managed workflow",active:true,
   kind:"safety",managed:true,schedule:false,latest:null}]:[],alerts:[],launches:[]});

 await page.route(pagesOrigin+"/psyche-monitoring/**",async route=>{
  const suffix=new URL(route.request().url()).pathname.slice("/psyche-monitoring/".length);
  const response=await route.fetch({url:"http://127.0.0.1:4173/psyche-monitoring/"+suffix});
  await route.fulfill({response});
 });
 await page.route(apiOrigin+"/**",async route=>{
  const request=route.request(),url=new URL(request.url()),origin=request.headers().origin??null;
  calls.push({url:url.pathname,method:request.method(),origin,referer:request.headers().referer??null,body:request.postData()??""});
  if(request.method()==="OPTIONS"){
   await route.fulfill({status:204,headers:{"Access-Control-Allow-Origin":pagesOrigin,
    "Access-Control-Allow-Methods":"GET, POST, OPTIONS",
    "Access-Control-Allow-Headers":"Authorization, Content-Type, Accept",
    "Access-Control-Allow-Private-Network":"true","Access-Control-Max-Age":"600"}});return;
  }
  const data=url.pathname==="/api/session"?{token:"synthetic-local-session-token-123456789"}:
   url.pathname==="/api/direct/state"?snapshot():
   url.pathname==="/api/direct/connect"?(connected=true,snapshot()):
   url.pathname.startsWith("/api/direct/history/")?[]:{error:"unexpected test request"};
  await route.fulfill({status:url.pathname.startsWith("/api/direct/")&&! ["/api/direct/state","/api/direct/connect"].includes(url.pathname)&&!url.pathname.startsWith("/api/direct/history/")?404:200,
   contentType:"application/json",headers:{"Access-Control-Allow-Origin":pagesOrigin},body:JSON.stringify(data)});
 });

 await page.goto(pagesOrigin+"/psyche-monitoring/");
 await expect(page.getByRole("heading",{name:"Operations overview"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Connect your existing n8n instance"})).toBeVisible();
 await page.getByLabel("Existing n8n API key").fill("SYNTHETIC_EXISTING_KEY");
 await page.getByRole("button",{name:"Connect to n8n"}).click();
 await expect(page.getByText("Connected",{exact:true}).first()).toBeVisible();
 await page.getByRole("button",{name:"AI Model Benchmark",exact:true}).click();
 await expect(page.getByRole("link",{name:"View workflow JSON ↗"})).toHaveAttribute("href",/psyche\/blob\/main\/portfolio\/ai-model-benchmark\/ai-model-benchmark.json$/);
 await expect(page.getByText(/Live ChatGPT and Gemini qualification/)).toBeVisible();
 await page.getByRole("button",{name:"Workflows",exact:true}).click();
 await expect(page.getByRole("button",{name:"Safety fallback"})).toBeVisible();
 expect(calls.filter(c=>c.url.startsWith("/api/")).every(c=>c.origin===pagesOrigin)).toBe(true);
 expect(calls.filter(c=>c.url.startsWith("/api/")).every(c=>c.referer===pagesOrigin+"/psyche-monitoring/")).toBe(true);
 expect(calls.some(c=>c.origin===pagesOrigin&&c.body.includes("SYNTHETIC_EXISTING_KEY"))).toBe(true);
 expect(await page.evaluate(()=>localStorage.length+sessionStorage.length)).toBe(0);
});
