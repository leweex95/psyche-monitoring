import {test,expect} from "@playwright/test";

test("hosted dev workspace provides a private-data-free decision walkthrough",async({page})=>{
 const requests:string[]=[];
 page.on("request",r=>{if(r.url().includes("/api/")||r.url().includes("127.0.0.1:8765"))requests.push(r.url())});
 await page.route("https://leweex95.github.io/psyche-monitoring/**",async route=>{
  const path=new URL(route.request().url()).pathname.replace("/psyche-monitoring/dev/","/psyche-monitoring/");
  await route.fulfill({response:await route.fetch({url:"http://127.0.0.1:4173"+path})});
 });
 await page.goto("https://leweex95.github.io/psyche-monitoring/dev/");
 const nav=page.getByRole("navigation",{name:"Product navigation"});
 await expect(nav.getByRole("button")).toHaveCount(4);
 await expect(page.getByRole("heading",{name:"AI Product Performance & Governance"})).toBeVisible();
 await nav.getByRole("button",{name:"Model Evaluation"}).click();
 const worksheet=page.getByRole("heading",{name:"Release decision worksheet"});
 await expect(worksheet).toBeVisible();
 await expect(page.getByText("Decision · Hold")).toBeVisible();
 for(const select of await page.locator(".product-checks select").all())await select.selectOption("pass");
 await expect(page.getByText("Decision · Eligible for review")).toBeVisible();
 await page.getByRole("button",{name:"Reset review"}).click();
 await expect(page.getByText("Decision · Hold")).toBeVisible();
 for(const section of ["Unit Economics","Operations","Product Overview"]){
  await nav.getByRole("button",{name:section}).click();
  await expect(nav.getByRole("button",{name:section})).toHaveAttribute("aria-current","page");
 }
 expect(requests).toEqual([]);
});
