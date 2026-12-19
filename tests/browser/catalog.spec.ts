import {test,expect} from "@playwright/test";
test("untrusted origins cannot connect to local monitoring",async({page})=>{
 const requests:string[]=[];page.on("request",r=>{if(r.url().startsWith("http://127.0.0.1:8765"))requests.push(r.url())});
 await page.goto("./");await expect(page.getByRole("heading",{name:"Owner monitoring dashboard"})).toBeVisible();
 await expect(page.getByRole("button",{name:/run|import/i})).toHaveCount(0);expect(requests).toEqual([]);
});
