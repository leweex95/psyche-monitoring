import {test,expect} from "@playwright/test";

test("sidebar collapses and settings returns to the previous view",async({page})=>{
 await page.route("http://127.0.0.1:8765/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/session")return route.fulfill({json:{token:"synthetic-session-token-12345678901234567890"}});
  if(path.startsWith("/api/"))return route.fulfill({status:503});
  return route.fulfill({response:await route.fetch({url:"http://127.0.0.1:4173"+path})});
 });
 await page.goto("http://127.0.0.1:8765/psyche-monitoring/");
 const nav=page.getByRole("navigation",{name:"Product navigation"});
 for(const name of ["Product Overview","Model Evaluation","Unit Economics"]) {
  const button=nav.getByRole("button",{name});
  await expect(button.locator('svg path[d="M3 12h4l3-7 4 14 3-7h4"]')).toHaveCount(1);
  await expect(button).toHaveCSS("font-size","13px");
  await expect(button).toHaveCSS("font-weight","600");
 }
 await expect(nav.getByRole("button",{name:"Operations"}).locator("svg rect")).toHaveCount(2);
 await nav.getByRole("button",{name:"Unit Economics"}).click();
 const settings=page.getByRole("button",{name:"Connection and settings"});
 await settings.click();
 await expect(settings).toHaveAttribute("aria-pressed","true");
 await settings.click();
 await expect(settings).toHaveAttribute("aria-pressed","false");
 await expect(nav.getByRole("button",{name:"Unit Economics"})).toHaveAttribute("aria-current","page");
 await page.getByRole("button",{name:"Collapse navigation"}).click();
 await expect(page.locator(".direct-shell")).toHaveClass(/sidebar-collapsed/);
 await nav.getByRole("button",{name:"Operations"}).click();
 await page.getByRole("button",{name:"Expand navigation"}).click();
 await page.getByText("Telemetry stays on this device").hover();
 await expect(page.getByRole("tooltip")).toBeVisible();
});
