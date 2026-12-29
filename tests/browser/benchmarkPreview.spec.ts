import {test,expect} from "@playwright/test";

test("benchmark shows the native workflow graph and recorded recommendation",async({page})=>{
 await page.goto("/psyche-monitoring/ai-model-benchmark/");
 await expect(page.getByRole("heading",{name:"AI Model Benchmark"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Download n8n workflow"})).toBeVisible();
 await page.getByRole("button",{name:"Portfolio Decision"}).click();
 await expect(page.getByText("Portfolio Decision",{exact:true}).last()).toBeVisible();
 await expect(page.getByRole("heading",{name:"Recorded synthetic execution"})).toBeVisible();
});
