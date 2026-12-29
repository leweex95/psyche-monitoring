import {readFileSync,readdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../public/ai-model-benchmark/",import.meta.url));
const manifest=JSON.parse(readFileSync(root+"manifest.json","utf8"));
const names=["workflow.json","README.md","evidence.json","MODEL-RECOMMENDATION.md"];
if(manifest.repository!=="leweex95/psyche"||! /^[a-f0-9]{40}$/.test(manifest.sha)||
 JSON.stringify(Object.keys(manifest.files).sort())!==JSON.stringify([...names].sort()))throw Error("Invalid portfolio pin");
for(const name of names){
 const hash=createHash("sha256").update(readFileSync(root+name)).digest("hex");
 if(hash!==manifest.files[name])throw Error("Portfolio hash mismatch: "+name);
}
if(readdirSync(root).some(n=>![...names,"manifest.json","run.json"].includes(n)))throw Error("Unexpected public portfolio asset");
const workflow=JSON.parse(readFileSync(root+"workflow.json","utf8"));
if(workflow.active||workflow.nodes.some(n=>!["manualTrigger","set","code","if","splitInBatches"].some(t=>n.type==="n8n-nodes-base."+t)))throw Error("Unexpected workflow node");
