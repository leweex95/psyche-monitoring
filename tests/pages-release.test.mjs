import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {LEGACY_REF,LEGACY_SHA,requireSha,firstParent,selectPins,assertJournalReady,assertUnchanged,validateEvidence,validateFiles,fileHashes,validateCandidate,publicManifest,requireMasterRules,requireMergedPull,requireNoRequestedChanges,requireVerifiedCheck,requirePublishingSettings} from "../scripts/pages-release.mjs";
import {releaseOptIn,requireMergedEvent,newerOnMaster} from "../scripts/pages-release.mjs";

const A="a".repeat(40),B="b".repeat(40),C="c".repeat(40);
const initial={production:A,development:{ref:LEGACY_REF,sha:B}};
const evidence={sha:B,url:"https://github.com/leweex95/psyche-monitoring/actions/runs/123",runs:[{status:"success"}]};
const publisher=fileURLToPath(new URL("../scripts/pages-publisher.mjs",import.meta.url));

test("Pages preflight rejects extra branches and competing publishers",()=>{
  const env={deployment_branch_policy:{custom_branch_policies:true,protected_branches:false}};
  const policies={total_count:1,branch_policies:[{name:"master",type:"branch"}]};
  const legacy={state:"disabled_manually"},pages={build_type:"workflow"};
  assert.doesNotThrow(()=>requirePublishingSettings(env,policies,legacy,pages));
  assert.throws(()=>requirePublishingSettings(env,{...policies,total_count:2},legacy,pages));
  assert.throws(()=>requirePublishingSettings(env,policies,{state:"active"},pages));
  assert.throws(()=>requirePublishingSettings(env,policies,legacy,{build_type:"legacy"}));
});

test("GitHub merge, squash and rebase tips require successful CI",()=>{
  const repo="leweex95/psyche-monitoring";
  for(const method of ["merge","squash","rebase"]) {
    const p={merged_at:"2026-01-01",base:{ref:"master",repo:{full_name:repo}},
      merge_commit_sha:A,head:{sha:B},method};
    assert.equal(requireMergedPull(p,A,repo),p);
    assert.throws(()=>requireMergedPull(p,C,repo));
  }
  const approval={state:"APPROVED",commit_id:B,user:{login:"reviewer"}};
  assert.doesNotThrow(()=>requireNoRequestedChanges([]));
  assert.throws(()=>requireNoRequestedChanges([approval,{...approval,state:"CHANGES_REQUESTED"}]));
  assert.doesNotThrow(()=>requireNoRequestedChanges([approval,{...approval,state:"DISMISSED"}]));
  const check={name:"verify",head_sha:B,status:"completed",conclusion:"success",app:{slug:"github-actions"},
    details_url:`https://github.com/${repo}/actions/runs/99/job/123`};
  const run={id:99,path:".github/workflows/ci.yml",event:"pull_request",head_sha:B,conclusion:"success"};
  assert.doesNotThrow(()=>requireVerifiedCheck([check],run,B,repo));
  assert.throws(()=>requireVerifiedCheck([check],{...run,conclusion:"failure"},B,repo));
  assert.throws(()=>requireVerifiedCheck([check],{...run,path:"other.yml"},B,repo));
  assert.throws(()=>requireVerifiedCheck([{...check,head_sha:C}],run,B,repo));
});
test("production and development are independently pinned, including rollback",()=>{
  assert.deepEqual(selectPins("production",initial,C),{production:C,development:initial.development});
  assert.deepEqual(selectPins("development",initial,C,{ref:LEGACY_REF,sha:C}),{production:A,development:{ref:LEGACY_REF,sha:C}});
  assert.deepEqual(selectPins("rollback-production",initial,B),{...initial,production:B});
  assert.deepEqual(selectPins("initialize",null,A,{ref:LEGACY_REF,sha:LEGACY_SHA}),
    {production:A,development:{ref:LEGACY_REF,sha:LEGACY_SHA}});
  assert.throws(()=>selectPins("initialize",initial,A,{sha:B}));
  assert.throws(()=>selectPins("development",null,A,{sha:B}));
  assert.throws(()=>selectPins("production",initial,undefined));
  assert.throws(()=>selectPins("initialize",null,undefined,{ref:LEGACY_REF,sha:B}));
});

test("merged PR events and workflow entry points use master",()=>{
  const workflow=readFileSync(new URL("../.github/workflows/deploy-dev.yml",import.meta.url),"utf8");
  assert.match(workflow,/pull_request_target:/);
  assert.match(workflow,/workflow_run:/);
  const p={number:1,merged_at:"2026-01-02",merge_commit_sha:A,head:{sha:B},
    base:{ref:"master",repo:{full_name:"owner/repo"}}};
  assert.equal(requireMergedEvent("pull_request_target","refs/heads/master",p,"owner/repo"),p);
  assert.throws(()=>requireMergedEvent("pull_request_target","refs/heads/master",{...p,merged_at:null},"owner/repo"));
  assert.throws(()=>requireMergedEvent("pull_request_target","refs/heads/feature",p,"owner/repo"));
});

test("production checkbox and immutable commit validation",()=>{
  assert.equal(releaseOptIn("- [ ] Deploy to production after merge"),false);
  assert.equal(releaseOptIn("- [x] Deploy to production after merge"),true);
  assert.equal(releaseOptIn("- [X] Deploy to production after merge"),true);
  const head=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
  assert.equal(newerOnMaster(".",head,head),false);
  for(const s of ["master","abc","a".repeat(39),"--help"])assert.throws(()=>requireSha(s));
  const root=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
  assert.equal(firstParent(".",root),root);
  assert.throws(()=>firstParent(".",A));
});
test("serialized requests reject stale plans and uncertain deployments until recovery",()=>{
  const committed={id:1,success:true},pending={id:2,success:false};
  assert.doesNotThrow(()=>assertJournalReady(committed,"production"));
  assert.throws(()=>assertJournalReady(pending,"development"));
  assert.throws(()=>assertJournalReady(pending,"production"));
  assert.doesNotThrow(()=>assertJournalReady(pending,"recover"));
  assert.doesNotThrow(()=>assertJournalReady(pending,"recover-previous"));
  assert.throws(()=>assertJournalReady(null,"recover"));
  assert.doesNotThrow(()=>assertUnchanged(1,committed));
  assert.throws(()=>assertUnchanged(1,pending));
  assert.throws(()=>assertUnchanged(null,committed));
  assert.doesNotThrow(()=>assertUnchanged(null,null));
});
test("publishing requires active master PR and verification rules",()=>{
  const rules=[{type:"pull_request",parameters:{required_approving_review_count:1}},
    {type:"required_status_checks",parameters:{strict_required_status_checks_policy:true,required_status_checks:[{context:"verify"}]}},
    {type:"non_fast_forward"},{type:"deletion"}];
  assert.doesNotThrow(()=>requireMasterRules(rules));
  for(let i=0;i<rules.length;i++)assert.throws(()=>requireMasterRules(rules.filter((_,j)=>i!==j)));
  assert.doesNotThrow(()=>requireMasterRules([{...rules[0],parameters:{required_approving_review_count:0}},...rules.slice(1)]));
  assert.throws(()=>requireMasterRules([{...rules[0],parameters:{}},...rules.slice(1)]));
});
test("assembly preserves both paths, pinned evidence and rejects unlisted production assets",()=>{
  const dir=mkdtempSync(path.join(tmpdir(),"psyche-pages-test-"));
  function put(name,data){const f=path.join(dir,name);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,data);}
  try {
    put("production/index.html",'<script src="/psyche-monitoring/assets/app.js"></script>');
    put("production/assets/app.js","production");
    put("production/ai-model-benchmark/private.json","excluded");
    put("development/index.html",'<script src="/psyche-monitoring/dev/assets/app.js"></script>');
    put("development/assets/app.js","development");
    put("development/ai-model-benchmark/run.json",JSON.stringify(evidence));
    const files=fileHashes(path.join(dir,"development"));
    assert.throws(()=>fileHashes(path.join(dir,"production"),"production"));
    rmSync(path.join(dir,"production/ai-model-benchmark"),{recursive:true});
    put("production/ai-model-benchmark/index.html","portfolio detail");
    put("production/ai-model-benchmark/workflow.json","{}");
    assert.doesNotThrow(()=>fileHashes(path.join(dir,"production"),"production"));
    put("plan.json",JSON.stringify({...initial,evidence,devFiles:files,devBuildRun:"123",releaseId:"123-1",recoverId:null}));
    execFileSync(process.execPath,[publisher,"assemble"],{cwd:dir,env:{...process.env,GITHUB_RUN_ID:"124",DEV_ARTIFACT_ID:"1",PROD_ARTIFACT_ID:"2"}});
    const candidate=JSON.parse(readFileSync(path.join(dir,"candidate.json"),"utf8"));
    assert.deepEqual(candidate.devFiles,files);
    assert.deepEqual(publicManifest(candidate),JSON.parse(readFileSync(path.join(dir,"site/release.json"),"utf8")));
    assert.match(readFileSync(path.join(dir,"site/index.html"),"utf8"),/\/psyche-monitoring\/assets\//);
    assert.match(readFileSync(path.join(dir,"site/dev/index.html"),"utf8"),/\/psyche-monitoring\/dev\/assets\//);
    assert.equal(readFileSync(path.join(dir,"site/ai-model-benchmark/index.html"),"utf8"),"portfolio detail");
    assert.deepEqual(fileHashes(path.join(dir,"site/dev")),files);
    put("development/assets/app.js","tampered");
    assert.throws(()=>execFileSync(process.execPath,[publisher,"assemble"],{cwd:dir,stdio:"pipe"}));
    assert.throws(()=>validateCandidate({...candidate,devBuildRun:"bad"}));
  } finally {rmSync(dir,{recursive:true,force:true});}
});
test("rejects unverified evidence and unsafe artifact paths",()=>{
  assert.deepEqual(validateEvidence(evidence,B),evidence);
  assert.throws(()=>validateEvidence(evidence,A));
  assert.throws(()=>validateEvidence({...evidence,runs:[{status:"error"}]},B));
  assert.throws(()=>validateEvidence({...evidence,url:"https://evil.example"},B));
  const base={"index.html":"a".repeat(64),"ai-model-benchmark/run.json":"b".repeat(64)};
  assert.throws(()=>validateFiles({...base,"../escape":"c".repeat(64)}));
  assert.throws(()=>validateFiles({...base,"/absolute":"c".repeat(64)}));
});

