import {test,expect} from "@playwright/test";
test("unauthorized origins cannot access local monitoring",async({page})=>{
 const requests:string[]=[];page.on("request",r=>{if(r.url().includes("127.0.0.1:8765"))requests.push(r.url())});
 await page.route("https://example.com/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  return route.fulfill({response:await route.fetch({url:"http://127.0.0.1:4173"+(path==="/"?"/psyche-monitoring/":path)})});
 });
 await page.goto("https://example.com/");
 await expect(page.getByRole("heading",{name:"Owner monitoring dashboard"})).toBeVisible();
 expect(requests).toEqual([]);
});
