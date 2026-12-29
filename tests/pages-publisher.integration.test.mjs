import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,cpSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {LEGACY_REF,LEGACY_SHA} from "../scripts/pages-release.mjs";

const publisher=fileURLToPath(new URL("../scripts/pages-publisher.mjs",import.meta.url));
const mock=new URL("./helpers/pages-mock-fetch.mjs",import.meta.url).href;
test("publisher serializes releases, rejects stale plans and recovers interrupted deployments",()=>{
  const dir=mkdtempSync(path.join(tmpdir(),"psyche-release-integration-"));
  const stateFile=path.join(dir,"state.json"),output=path.join(dir,"outputs");
  const B="b".repeat(40),ref="refs/heads/feature/reviewed";
  const write=(name,v)=>writeFileSync(path.join(dir,name),JSON.stringify(v));
  const read=name=>JSON.parse(readFileSync(path.join(dir,name),"utf8"));
  const git=(...args)=>execFileSync("git",["-C",path.join(dir,"history"),...args],{encoding:"utf8"}).trim();
  let master,run=100;
  const invoke=(command,extra={})=>execFileSync(process.execPath,["--import",mock,publisher,command],{cwd:dir,stdio:"pipe",
    env:{...process.env,GITHUB_REPOSITORY:"leweex95/psyche-monitoring",GITHUB_REF:"refs/heads/master",
      GH_TOKEN:"mock",GITHUB_RUN_ID:String(run),GITHUB_RUN_ATTEMPT:"1",GITHUB_OUTPUT:output,
      DEV_ARTIFACT_ID:"1001",PROD_ARTIFACT_ID:"1002",
      MOCK_PAGES_STATE:stateFile,EVENT_NAME:"workflow_dispatch",GITHUB_EVENT_NAME:"workflow_dispatch",
      TRUSTED_DEV_REFS:JSON.stringify([LEGACY_REF,ref]),...extra}});
  function plan(mode,extra={}) {run++;invoke("plan",{RELEASE_MODE:mode,PROD_SHA:master,RELEASE_SOURCE_SHA:mode==="development"?B:master,RELEASE_SOURCE_REF:ref,...extra});return read("plan.json");}
  function put(name,content) {
    const f=path.join(dir,name);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,content);
  }
  function assemble() {
    const p=read("plan.json");
    for(const n of ["production","development","site"])rmSync(path.join(dir,n),{recursive:true,force:true});
    put("production/index.html","production "+p.production);
    put("production/assets/app.js","production asset "+p.production);
    put("development/index.html","development "+p.development.sha);
    put("development/assets/app.js","development asset "+p.development.sha);
    const evidence=p.evidence??{sha:p.development.sha,url:"https://github.com/leweex95/psyche-monitoring/actions/runs/123",runs:[{status:"success"}]};
    put("development/ai-model-benchmark/run.json",JSON.stringify(evidence));
    invoke("assemble");
  }
  function begin(){invoke("begin");}
  function publish(id) {
    const live=path.join(dir,"live");
    rmSync(live,{recursive:true,force:true});cpSync(path.join(dir,"site"),live,{recursive:true});
    const s=read("state.json");s.site=live;write("state.json",s);
    invoke("finish",{JOURNAL_ID:String(id)});
  }
  try {
    mkdirSync(path.join(dir,"history"));
    git("init","-b","master");
    git("-c","user.name=Test","-c","user.email=test@example.com","commit","--allow-empty","-m","first");
    master=git("rev-parse","HEAD");const first=master;
    const initial={refs:{[LEGACY_REF]:LEGACY_SHA,[ref]:B},deployments:[],legacyDeleted:true,legacyFilePresent:true};
    write("state.json",initial);
    assert.throws(()=>plan("initialize")); // deleted state alone is insufficient
    initial.legacyFilePresent=false;
    write("state.json",initial);
    plan("initialize");assemble();begin();publish(1);
    git("-c","user.name=Test","-c","user.email=test@example.com","commit","--allow-empty","-m","second");
    master=git("rev-parse","HEAD");
    assert.throws(()=>plan("production",{EVENT_NAME:"push",GITHUB_EVENT_NAME:"push"}));
    assert.throws(()=>plan("production",{RELEASE_SOURCE_SHA:"",PROD_SHA:""}));
    assert.equal(read("state.json").deployments.length,1);
    const mergedState=read("state.json");mergedState.unapproved=master;write("state.json",mergedState);
    const independent=plan("development",{PROD_SHA:""});
    assert.equal(independent.production,first);
    assert.throws(()=>plan("production"));
    mergedState.unapproved=null;write("state.json",mergedState);
    const prod=plan("production");assert.equal(prod.production,master);assert.equal(prod.development.sha,LEGACY_SHA);
    assemble();const stalePlan=read("plan.json"),staleCandidate=read("candidate.json");
    const dev=plan("development",{DEV_REF:ref});assert.equal(dev.production,first);assert.equal(dev.development.sha,B);
    assemble();begin();publish(2);
    write("plan.json",stalePlan);write("candidate.json",staleCandidate);
    assert.throws(begin);
    const next=plan("production");assert.equal(next.development.sha,B);
    assemble();begin();
    assert.throws(()=>plan("development",{DEV_REF:ref}));
    const recovery=plan("recover");assert.equal(recovery.production,master);assert.equal(recovery.recoverId,3);
    assemble();begin();publish(4);
    const rollback=plan("rollback-production",{PROD_SHA:first,RELEASE_SOURCE_SHA:first});assert.equal(rollback.production,first);assert.equal(rollback.development.sha,B);
    assemble();begin();
    const previous=plan("recover-previous");assert.equal(previous.production,master);assert.equal(previous.development.sha,B);
    assemble();begin();publish(6);
    const recoverLive=plan("recover");assert.equal(recoverLive.recoverId,6);
    assert.notEqual(recoverLive.releaseId,read("state.json").deployments[5].payload.releaseId);
    assemble();begin();publish(7);
    assert.equal(read("state.json").deployments[5].statuses[0].state,"success");
    assert.throws(()=>plan("development",{RELEASE_SOURCE_REF:"refs/pull/1/head"}));
    const state=read("state.json");state.noReview=true;write("state.json",state);
    // Exact CI and review gates remain, while approval comments are no longer required.
    plan("production");
    state.changesRequested=true;write("state.json",state);
    assert.throws(()=>plan("production"));
    state.changesRequested=false;state.noCI=true;write("state.json",state);
    assert.throws(()=>plan("production"));
    state.noCI=false;write("state.json",state);
    git("-c","user.name=Test","-c","user.email=test@example.com","commit","--allow-empty","-m","third");
    const third=git("rev-parse","HEAD");
    const updated=read("state.json");updated.refs["refs/heads/master"]=third;write("state.json",updated);
    const mergeDev=plan("development",{RELEASE_SOURCE_REF:"refs/heads/master",RELEASE_SOURCE_SHA:third});
    assert.equal(mergeDev.production,master);assert.equal(mergeDev.development.sha,third);
    assemble();begin();publish(8);
    const auto={RELEASE_AUTOMATIC:"true",RELEASE_SOURCE_SHA:third};
    const production=plan("production",auto);
    assert.equal(production.production,third);assert.equal(production.development.sha,third);
    assemble();
    assert.throws(()=>invoke("begin",{...auto,RELEASE_SOURCE_SHA:master}));
    invoke("begin",auto);publish(9);
    assert.equal(plan("production",auto).skip,true);
    assert.equal(plan("production",{RELEASE_AUTOMATIC:"true",RELEASE_SOURCE_SHA:master}).skip,true);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

