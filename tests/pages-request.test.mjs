import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";

const script=fileURLToPath(new URL("../scripts/resolve-pages-request.mjs",import.meta.url));
const repo="leweex95/psyche-monitoring", sha="a".repeat(40);
const mock="data:text/javascript,"+encodeURIComponent(`
globalThis.fetch=async url=>{
 const data=JSON.parse(process.env.MOCK_API);
 const key=new URL(url).pathname.replace("/repos/"+process.env.GITHUB_REPOSITORY,"");
 return new Response(JSON.stringify(data[key]??{}),{status:key in data?200:404});
};`);
test("branch requests, merge opt-in and production dispatch use trusted identities",()=>{
 const dir=mkdtempSync(path.join(tmpdir(),"pages-request-"));
 const eventPath=path.join(dir,"event.json"),out=path.join(dir,"outputs");
 function run(stage,eventName,event,api={},extra={}) {
  writeFileSync(eventPath,JSON.stringify(event));writeFileSync(out,"");
  const result=spawnSync(process.execPath,["--import",mock,script,stage],{encoding:"utf8",env:{
   ...process.env,GITHUB_REPOSITORY:repo,GITHUB_REF:"refs/heads/master",GITHUB_EVENT_NAME:eventName,
   GITHUB_EVENT_PATH:eventPath,GITHUB_OUTPUT:out,GH_TOKEN:"test",MOCK_API:JSON.stringify(api),...extra}});
  return {code:result.status,output:readFileSync(out,"utf8"),error:result.stderr};
 }
 try {
  const pr={number:1,merged_at:"2026-01-01",merge_commit_sha:sha,head:{sha},
   base:{ref:"master",repo:{full_name:repo}},body:"- [x] Deploy to production after merge"};
  const merged=run("dev","pull_request_target",{action:"closed",pull_request:pr},{"/pulls/1":pr});
  assert.equal(merged.code,0,merged.error);assert.match(merged.output,/"production":true/);
  const feature={workflow_id:5,event:"workflow_dispatch",conclusion:"success",
   repository:{full_name:repo},head_repository:{full_name:repo},head_branch:"feature/test",head_sha:sha};
  const api={"/actions/workflows/request-dev.yml":{id:5}};
  const selected=run("dev","workflow_run",{workflow_run:feature},api);
  assert.equal(selected.code,0,selected.error);assert.match(selected.output,/ref=refs\/heads\/feature\/test/);
  assert.notEqual(run("dev","workflow_run",{workflow_run:{...feature,head_repository:{full_name:"fork/repo"}}},api).code,0);
  assert.notEqual(run("prod","workflow_dispatch",{}, {},{GITHUB_ACTOR_ID:"123",GITHUB_SHA:sha}).code,0);
  assert.match(run("prod","workflow_dispatch",{}, {},{GITHUB_ACTOR_ID:"74991597",GITHUB_SHA:sha}).output,/publish=true/);
 } finally {rmSync(dir,{recursive:true,force:true});}
});
