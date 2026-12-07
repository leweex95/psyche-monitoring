import {test,expect} from "@playwright/test";
import {fixture} from "../fixture";
import {traceFixture} from "../traceFixture";
// All CI network interactions are mocked; never dispatch real runs.
test.beforeEach(async({page})=>{await page.route("https://api.github.com/repos/leweex95/psyche/**",async route=>{const url=route.request().url();if(url.includes("/runs?")){await route.fulfill({json:{workflow_runs:[]}});return}await route.fulfill({status:404,body:"not found"})})});
test("desktop dashboard, import, history and comparison",async({page},info)=>{
 const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
 await page.setViewportSize({width:1440,height:1000});
 await page.goto("./");
 await expect(page.getByRole("heading",{name:"Workflow monitoring",exact:true})).toBeVisible();
 await expect(page.getByRole("heading",{name:"No imported reports"})).toBeVisible();
 await expect(page.getByText("EXAMPLE · SYNTHETIC",{exact:true})).toHaveCount(0);
 await expect(page.getByText("18 / 18",{exact:true})).toHaveCount(0);
 await expect(page.getByRole("button",{name:"Show synthetic example"})).toHaveCount(0);
 await page.screenshot({path:info.outputPath("desktop-empty.png"),fullPage:true});
 const input=page.locator('input[type="file"]');
 await input.setInputFiles({name:"report.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(fixture("n8n-browser-1760000001000")))});
 await expect(page.getByRole("status").filter({hasText:"Imported 1 report"})).toBeVisible();
 await expect(page.getByText("EXAMPLE · SYNTHETIC",{exact:true})).toHaveCount(0);
 await expect(page.getByRole("heading",{name:"Provider capability matrix"})).toBeVisible();
 await expect(page.locator("#providers").getByText("Unsupported",{exact:true})).toHaveCount(1);
 await page.getByRole("button",{name:"Paste JSON",exact:true}).click();
 await page.getByLabel("Paste report.json or n8n output array").fill(JSON.stringify([fixture("n8n-browser-1760000000000")]));
 await page.getByRole("button",{name:"Import JSON",exact:true}).click();
 await page.getByLabel("Comparison baseline").selectOption("n8n-browser-1760000001000");
 await expect(page.getByRole("table",{name:"Historical comparison"})).toBeVisible();
 await expect(page.getByRole("table",{name:"Historical comparison"}).getByText("0.0",{exact:true})).toHaveCount(5);
 await page.screenshot({path:info.outputPath("desktop-imported.png"),fullPage:true});
 await page.getByRole("button",{name:"Paste JSON",exact:true}).click();
 await page.getByLabel("Paste report.json or n8n output array").fill('{"schema_version":999}');
 await page.getByRole("button",{name:"Import JSON",exact:true}).click();
 await expect(page.getByRole("alert").filter({hasText:"contract must be an object"})).toBeVisible();
 await page.getByRole("button",{name:"Cancel",exact:true}).click();
 await expect(page.getByLabel("Selected run").locator("option")).toHaveCount(2);
 await page.getByRole("button",{name:"Clear history",exact:true}).click();
 await expect(page.getByRole("heading",{name:"No imported reports"})).toBeVisible();
 expect(errors).toEqual([]);
});
test("mobile fits viewport and keeps table scrolling inside panels",async({page},info)=>{
 await page.setViewportSize({width:390,height:844});await page.goto("./");
 await expect(page.getByRole("heading",{name:"Workflow monitoring",exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"Import reports"})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.screenshot({path:info.outputPath("mobile-empty.png"),fullPage:true});
});

test("authenticated fixture dispatch, progress and automatic matching report synchronization",async({page},info)=>{
 let dispatched=false;let requestId="";let sent=0;let checks=0;
 const remote=fixture("n8n-gh-123456-1-1760000002000");
 await page.route("https://api.github.com/repos/leweex95/psyche/**",async route=>{
  const req=route.request(),url=req.url();
  const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":"authorization, content-type, x-github-api-version, accept"};
  if(req.method()==="OPTIONS"){await route.fulfill({status:204,headers});return}
  if(url.includes("/runs?")){await route.fulfill({headers,json:{workflow_runs:[]}});return}
  if(url.includes("/contents/history.json")){
   expect(req.headers().authorization).toBeUndefined();
   await route.fulfill({status:dispatched?200:404,headers,contentType:"application/json",body:dispatched?JSON.stringify([remote]):"not found"});return;
  }
  if(url.endsWith("/dispatches")){
   sent++;expect(req.method()).toBe("POST");expect(req.headers().authorization).toBe("Bearer fake-test-token");
   const body=req.postDataJSON();expect(body.ref).toBe("main");expect(Object.keys(body.inputs)).toEqual(["request_id"]);
   requestId=body.inputs.request_id;dispatched=true;
   await route.fulfill({status:200,headers,json:{workflow_run_id:123456}});return;
  }
  if(url.includes("/contents/progress.json")){expect(req.headers().authorization).toBe("Bearer fake-test-token");await route.fulfill({headers,json:traceFixture(remote.run_id,checks>=2)});return}
  if(url.includes("/jobs?")){await route.fulfill({headers,json:{jobs:[{id:5,name:"execute",status:"completed",conclusion:"success",steps:[{name:"Run actual n8n fixture workflow",status:"completed",conclusion:"success"}]}]}});return}
  if(url.endsWith("/actions/runs/123456")){checks++;await route.fulfill({headers,json:{id:123456,run_attempt:1,display_title:"Monitoring fixture "+requestId,status:checks>=2?"completed":"in_progress",conclusion:checks>=2?"success":null}});return}
  await route.fulfill({status:404,headers});
 });
 await page.goto("./");
 await expect(page.getByRole("button",{name:"Run n8n fixture"})).toBeDisabled();
 await page.getByLabel("Fine-grained GitHub token").fill("fake-test-token");
 await expect(page.getByRole("button",{name:"Run n8n fixture"})).toBeDisabled();
 await page.getByLabel("Publish the validated synthetic fixture report").check();
 await page.getByRole("button",{name:"Run n8n fixture"}).click();
 await expect(page.getByRole("button",{name:"Execute Individual Probes · Running"})).toBeVisible();
 await page.getByRole("button",{name:"Follow active node"}).click();
 await expect(page.locator(".trace-detail")).toContainText("Execute Individual Probes");
 await expect(page.getByText("Completed. Matching verified n8n report synchronized.")).toBeVisible({timeout:20000});
 await expect(page.getByRole("button",{name:"Attention / Fixture Report · Finished"})).toBeVisible();
 await expect(page.getByRole("button",{name:"Accepted Live Report · Not observed"})).toBeVisible();
 await expect(page.getByLabel("Selected run")).toHaveValue(remote.run_id);
 await expect(page.getByText("Run actual n8n fixture workflow")).toBeVisible();
 expect(sent).toBe(1);
 await page.getByRole("button",{name:"Forget token"}).click();
 await expect(page.getByLabel("Fine-grained GitHub token")).toHaveValue("");
 await page.screenshot({path:info.outputPath("connected-fixture.png"),fullPage:true});
});
