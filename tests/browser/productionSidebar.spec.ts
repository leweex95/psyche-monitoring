import {test,expect} from "@playwright/test";

for(const viewport of [{width:1280,height:900},{width:900,height:600}])
 test(`production navigation toggle stays at the bottom at ${viewport.width}px`,async({page})=>{
 await page.route("https://leweex95.github.io/psyche-monitoring/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  return route.fulfill({response:await route.fetch({url:"http://127.0.0.1:4173"+path})});
 });
 await page.route("http://127.0.0.1:8765/**",route=>route.fulfill({status:503,headers:{"access-control-allow-origin":"https://leweex95.github.io"}}));
 await page.setViewportSize(viewport);
 await page.goto("https://leweex95.github.io/psyche-monitoring/");
 const sidebar=page.locator(".sidebar-layout .direct-sidebar");
 await expect(page.locator(".dev-sidebar-layout")).toHaveCount(0);
 for(const name of ["Collapse navigation","Expand navigation"]){
  const toggle=page.getByRole("button",{name,exact:true});
  await expect(toggle).toBeVisible();
  const side=await sidebar.boundingBox(),button=await toggle.boundingBox();
  expect(side!.y+side!.height-button!.y-button!.height).toBeLessThanOrEqual(12);
  await toggle.click();
 }
});
