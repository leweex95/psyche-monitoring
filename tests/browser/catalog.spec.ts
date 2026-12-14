import {test,expect} from "@playwright/test";
test("public pages do not load or dispatch legacy fixture or safety jobs",async({page})=>{
 const requests:string[]=[];await page.route("https://api.github.com/**",route=>{requests.push(route.request().url());return route.abort()});
 await page.goto("./");await expect(page.getByRole("heading",{name:"Private monitoring console"})).toBeVisible();
 await expect(page.getByText("No fixture history, remote dispatch", {exact:false})).toBeVisible();
 await expect(page.getByRole("button",{name:/run|import/i})).toHaveCount(0);
 expect(requests).toEqual([]);
});
