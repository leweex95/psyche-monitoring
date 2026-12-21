import {test,expect} from "@playwright/test";

test("public workspace fits desktop and mobile",async({page},info)=>{
 await page.goto("./");
 await expect(page.getByRole("heading",{name:"AI Product Performance & Governance"})).toBeVisible();
 await page.screenshot({path:info.outputPath("public-product-desktop.png"),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.getByRole("navigation",{name:"Product navigation"}).getByRole("button",{name:"Model Evaluation",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Release decision worksheet"})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.screenshot({path:info.outputPath("public-product-mobile.png"),fullPage:true});
});
