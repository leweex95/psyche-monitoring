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
      GH_TOKEN:"mock",GITHUB_ACTOR:"test-actor",GITHUB_ACTOR_ID:"123",GITHUB_RUN_ID:String(run),GITHUB_RUN_ATTEMPT:"1",GITHUB_OUTPUT:output,
      DEV_ARTIFACT_ID:"1001",PROD_ARTIFACT_ID:"1002",
      MOCK_PAGES_STATE:stateFile,EVENT_NAME:"workflow_dispatch",GITHUB_EVENT_NAME:"workflow_dispatch",
      TRUSTED_DEV_REFS:JSON.stringify([LEGACY_REF,ref,"refs/heads/master"]),...extra}});
  function plan(mode,extra={}) {run++;invoke("plan",{RELEASE_MODE:mode,PROD_SHA:master,...extra});return read("plan.json");}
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
    const initial={refs:{[LEGACY_REF]:LEGACY_SHA,[ref]:B,"refs/heads/master":first},deployments:[],legacyDeleted:true,legacyFilePresent:true};
    write("state.json",initial);
    assert.throws(()=>plan("initialize")); // deleted state alone is insufficient
    initial.legacyFilePresent=false;
    write("state.json",initial);
    plan("initialize");assemble();begin();publish(1);
    const defaultDev=plan("development",{DEV_REF:"",DEV_SHA:""});
    assert.deepEqual(defaultDev.development,{ref:"refs/heads/master",sha:first});
    assert.throws(()=>plan("development",{DEV_REF:"refs/heads/untrusted"}));
    git("-c","user.name=Test","-c","user.email=test@example.com","commit","--allow-empty","-m","second");
    master=git("rev-parse","HEAD");
    assert.throws(()=>plan("production",{EVENT_NAME:"push"}));
    assert.throws(()=>plan("production",{PROD_SHA:""}));
    assert.equal(read("state.json").deployments.length,1);
    const mergedState=read("state.json");mergedState.unapproved=master;write("state.json",mergedState);
    const independent=plan("development",{DEV_REF:ref,PROD_SHA:""});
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
    const rollback=plan("rollback-production",{PROD_SHA:first});assert.equal(rollback.production,first);assert.equal(rollback.development.sha,B);
    assemble();begin();
    const previous=plan("recover-previous");assert.equal(previous.production,master);assert.equal(previous.development.sha,B);
    assemble();begin();publish(6);
    const recoverLive=plan("recover");assert.equal(recoverLive.recoverId,6);
    assert.notEqual(recoverLive.releaseId,read("state.json").deployments[5].payload.releaseId);
    assemble();begin();publish(7);
    assert.equal(read("state.json").deployments[5].statuses[0].state,"success");
    assert.throws(()=>plan("development",{DEV_REF:"refs/heads/untrusted"}));
    git("-c","user.name=Test","-c","user.email=test@example.com","commit","--allow-empty","-m","next candidate");
    master=git("rev-parse","HEAD");
    const state=read("state.json");state.noReview=true;state.unapproved=null;write("state.json",state);
    assert.throws(()=>plan("production"));
    state.noReview=false;state.changesRequested=true;write("state.json",state);
    assert.throws(()=>plan("production"));
    state.changesRequested=false;state.noCI=true;write("state.json",state);
    assert.throws(()=>plan("production"));
    state.noCI=false;state.unapproved=master;write("state.json",state);
    assert.throws(()=>plan("production"));
    state.noReview=true;state.unapproved=null;write("state.json",state);
    const owner=plan("production",{PROD_SHA:"",GITHUB_SHA:master,GITHUB_ACTOR:"leweex95",GITHUB_ACTOR_ID:"74991597"});
    assert.equal(owner.production,master);
    assert.throws(()=>plan("production",{PROD_SHA:"",GITHUB_SHA:master,GITHUB_ACTOR:"outsider",GITHUB_ACTOR_ID:"123"}));
    state.noReview=false;write("state.json",state);
    // Merge events opt in independently of the editable PR description.
    state.unapproved=null;state.noReview=false;state.noCI=false;
    git("-c","user.name=Test","-c","user.email=test@example.com","commit","--allow-empty","-m","third");
    const third=git("rev-parse","HEAD");
    state.autoSha=third;
    const comment=(login,body,id=1)=>({id,user:{login,type:"User"},body,
      created_at:"2026-01-01T00:00:00Z",updated_at:"2026-01-01T00:00:00Z"});
    const command="/authorize-production "+"c".repeat(40);
    state.comments=[comment("maintainer",command)];write("state.json",state);
    const event={action:"closed",pull_request:{number:51,merged_at:"2026-01-02T00:00:00Z",
      merge_commit_sha:third,head:{sha:"c".repeat(40)},base:{ref:"master",repo:{full_name:"leweex95/psyche-monitoring"}},
      body:"- [ ] Deploy to production after merge"}};
    const auto={EVENT_NAME:"pull_request_target",GITHUB_EVENT_NAME:"pull_request_target",GITHUB_EVENT_PATH:path.join(dir,"event.json")};
    write("event.json",event);
    assert.equal(plan("production",auto).development.sha,third);
    event.pull_request.body="- [x] Deploy to production after merge";write("event.json",event);
    state.comments=[comment("outsider",command)];write("state.json",state);
    assert.equal(plan("production",auto).development.sha,third);
    state.comments=[{...comment("maintainer",command),updated_at:"2026-01-01T01:00:00Z"}];write("state.json",state);
    assert.equal(plan("production",auto).development.sha,third);
    state.comments=[comment("maintainer",command)];state.noCI=true;write("state.json",state);
    assert.throws(()=>plan("production",auto));
    state.noCI=false;write("state.json",state);
    const automatic=plan("production",auto);
    assert.equal(automatic.production,third);assert.equal(automatic.development.sha,third);
    assemble();
    state.comments.push(comment("maintainer","/cancel-production "+"c".repeat(40),2));write("state.json",state);
    assert.throws(()=>invoke("begin",auto));
    state.comments=[comment("maintainer",command)];write("state.json",state);
    invoke("begin",auto);
    assert.throws(()=>plan("production",auto)); // interrupted deployment blocks further releases
    publish(8);
    // A delayed merge event cannot move production backwards.
    event.pull_request.merge_commit_sha=master;state.autoSha=master;write("event.json",event);
    const after=read("state.json");after.autoSha=master;write("state.json",after);
    assert.equal(plan("production",auto).skip,true);
    // Two merges can queue in either order. A newer release wins even if an
    // older authorized plan was already built when the newer one published.
    git("-c","user.name=Test","-c","user.email=test@example.com","commit","--allow-empty","-m","fourth");
    const fourth=git("rev-parse","HEAD");
    event.pull_request.merge_commit_sha=fourth;after.autoSha=fourth;
    write("event.json",event);write("state.json",after);
    const older=plan("production",auto);assemble();
    const olderCandidate=read("candidate.json");
    git("-c","user.name=Test","-c","user.email=test@example.com","commit","--allow-empty","-m","fifth");
    master=git("rev-parse","HEAD");
    plan("production");assemble();begin();publish(9);
    write("plan.json",older);write("candidate.json",olderCandidate);
    assert.throws(()=>invoke("begin",auto)); // journal changed during the build
    older.previousId=9;
    write("plan.json",older);
    assert.throws(()=>invoke("begin",auto)); // forward-only guard at publish time
    assert.equal(plan("production",auto).skip,true); // delayed event plans after newer release
    git("-c","user.name=Test","-c","user.email=test@example.com","commit","--allow-empty","-m","owner release");
    master=git("rev-parse","HEAD");
    const final=read("state.json");final.noReview=true;write("state.json",final);
    const dispatch={RELEASE_MODE:"production",PROD_SHA:"",GITHUB_SHA:master,GITHUB_ACTOR:"leweex95",GITHUB_ACTOR_ID:"74991597"};
    plan("production",dispatch);assemble();invoke("begin",dispatch);publish(10);
    // Subsequent DEV releases can restore the owner-authorized journal pin.
    const afterOwner=plan("development",{DEV_REF:ref});
    assert.equal(afterOwner.production,master);
    assemble();begin();publish(11);

  } finally {rmSync(dir,{recursive:true,force:true});}
});
