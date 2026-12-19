import {test,expect} from "@playwright/test";
test("untrusted preview origins never expose the operator dashboard",async({page},info)=>{
 const requests:string[]=[];page.on("request",r=>{if(["fetch","xhr","eventsource","websocket"].includes(r.resourceType()))requests.push(r.url())});
 await page.route("https://api.github.com/**",route=>route.abort());await page.setViewportSize({width:1440,height:1000});await page.goto("./");
 await expect(page.getByRole("heading",{name:"Owner monitoring dashboard"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Open monitoring dashboard"})).toHaveAttribute("href","https://leweex95.github.io/psyche-monitoring/");
 await expect(page.locator("input,button,table")).toHaveCount(0);expect(requests).toEqual([]);
 await page.screenshot({path:info.outputPath("public-owner-dashboard-notice.png"),fullPage:true});
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
