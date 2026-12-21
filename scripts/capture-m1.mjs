import {chromium} from "@playwright/test";
import {spawn} from "node:child_process";
import {mkdir} from "node:fs/promises";
import {setTimeout as delay} from "node:timers/promises";

const label=process.argv[2];
if(!["before","after"].includes(label))throw Error("Choose before or after");
const server=spawn(process.execPath,["node_modules/vite/bin/vite.js","preview","--host","127.0.0.1","--port","4199","--strictPort"],{stdio:"ignore",windowsHide:true});
let browser;
try{
 const url="http://127.0.0.1:4199/psyche-monitoring/";
 for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break}catch{}await delay(500)}
 browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{channel:"chrome"});
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 await mkdir("docs/screenshots",{recursive:true});
 await page.goto(url,{waitUntil:"networkidle"});
 await page.screenshot({path:"docs/screenshots/"+label+"-overview.png",fullPage:true});
 if(label==="after"){
  await page.getByRole("navigation",{name:"Product navigation"}).getByRole("button",{name:"Model Evaluation"}).click();
  await page.screenshot({path:"docs/screenshots/after-evaluation.png",fullPage:true});
 }
}finally{await browser?.close();server.kill()}
