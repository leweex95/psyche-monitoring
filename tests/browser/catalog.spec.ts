import {test,expect} from "@playwright/test";

test("public sections never connect to the private monitor",async({page})=>{
 const requests:string[]=[];
 page.on("request",r=>{if(r.url().includes("127.0.0.1:8765")||r.url().includes("/api/"))requests.push(r.url())});
 await page.goto("./");
 for(const section of ["Model Evaluation","Unit Economics","Operations","Product Overview"])
  await page.getByRole("navigation",{name:"Product navigation"}).getByRole("button",{name:section,exact:true}).click();
 expect(requests).toEqual([]);
});
