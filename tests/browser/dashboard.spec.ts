import {test,expect} from "@playwright/test";
test("public page is a private access notice, with no fixture or operational data",async({page},info)=>{
 const requests:string[]=[];
 page.on("request",r=>{if(["fetch","xhr","eventsource","websocket"].includes(r.resourceType()))requests.push(r.url())});
 page.on("websocket",ws=>requests.push(ws.url()));
 await page.route("https://api.github.com/**",route=>route.abort());
 await page.setViewportSize({width:1440,height:1000});await page.goto("./");
 await expect(page.getByRole("heading",{name:"Private monitoring console"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Open local console"})).toHaveAttribute("href","http://127.0.0.1:8765/psyche-monitoring/");
 await expect(page.locator("input,button,table")).toHaveCount(0);
 expect(requests).toEqual([]);expect(await page.evaluate(()=>localStorage.length+sessionStorage.length)).toBe(0);await page.screenshot({path:info.outputPath("public-private-only.png"),fullPage:true});
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.screenshot({path:info.outputPath("public-mobile.png"),fullPage:true});
});
