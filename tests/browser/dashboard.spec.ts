import {test,expect} from "@playwright/test";
test("monitoring sections fit desktop and mobile while disconnected",async({page},info)=>{
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/"))return route.abort();
  return route.fulfill({response:await route.fetch({url:"http://127.0.0.1:4173"+path})});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 const nav=page.getByRole("navigation",{name:"Product navigation"});
 await expect(nav.getByRole("button")).toHaveCount(4);
 await expect(page.getByRole("heading",{name:"Product Overview"})).toBeVisible();
 await expect(page.getByText("Monitor disconnected or stale.",{exact:false})).toBeVisible();
 await page.screenshot({path:info.outputPath("overview-desktop.png"),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 for(const section of ["Model Evaluation","Unit Economics","Operations","Product Overview"]){
  await nav.getByRole("button",{name:section,exact:true}).click();
  await expect(page.getByRole("heading",{name:section,exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({path:info.outputPath(section.replaceAll(" ","-")+"-mobile.png"),fullPage:true});
 }
});
