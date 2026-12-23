import {test,expect} from "@playwright/test";

const sections=[
 ["Product Overview","product-overview"],
 ["Model Evaluation","model-evaluation"],
 ["Unit Economics","unit-economics"],
 ["Operations","operations"],
] as const;

for(const environment of ["","dev/"]) {
 test(`direct dashboard links and history in ${environment||"production"}`,async({page})=>{
  test.setTimeout(90000);
  await page.route("https://leweex95.github.io/psyche-monitoring/**",async route=>{
   const url=new URL(route.request().url());
   const local=url.pathname.replace("/psyche-monitoring/dev/","/psyche-monitoring/");
   if(local.endsWith("/release.json"))return route.fulfill({status:404});
   return route.fulfill({response:await route.fetch({url:"http://127.0.0.1:4173"+local})});
  });
  await page.route("http://127.0.0.1:8765/**",route=>route.fulfill({
   status:503,headers:{"access-control-allow-origin":"https://leweex95.github.io"},
  }));
  const base="https://leweex95.github.io/psyche-monitoring/"+environment;
  for(const [name,slug] of sections){
   await page.goto(base+slug+"/");
   await expect(page.getByRole("heading",{level:1,name})).toBeVisible();
   await expect(page.getByRole("link",{name,exact:true})).toHaveAttribute("aria-current","page");
   await page.reload();
   await expect(page.getByRole("heading",{level:1,name})).toBeVisible();
  }
  await page.getByRole("link",{name:"Model Evaluation",exact:true}).click();
  await expect(page).toHaveURL(base+"model-evaluation/");
  await page.goBack();
  await expect(page.getByRole("heading",{level:1,name:"Operations"})).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading",{level:1,name:"Model Evaluation"})).toBeVisible();
 });
}
