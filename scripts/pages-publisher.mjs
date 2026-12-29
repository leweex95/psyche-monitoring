import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,lstatSync,rmSync,existsSync} from "node:fs";
import path from "node:path";
import {isDeepStrictEqual} from "node:util";
import {createHash} from "node:crypto";
import {LEGACY_REF,LEGACY_SHA,requireSha,trustedRef,firstParent,selectPins,requireManualRelease,releaseOptIn,releaseCommand,requireMergedEvent,newerOnMaster,requireForwardProduction,validateEvidence,validateCandidate,publicManifest,assertJournalReady,assertUnchanged,validateFiles,fileHashes,requireMasterRules,requireMergedPull,requireNoRequestedChanges,requireOwnerApproval,requireVerifiedCheck,releaseContents,requirePublishingSettings} from "./pages-release.mjs";

const env=process.env;
const repo="leweex95/psyche-monitoring";
const environment="psyche-pages-release-journal";
const apiBase="https://api.github.com/repos/"+repo;
const live="https://leweex95.github.io/psyche-monitoring/release.json";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const write=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+"\n");
async function api(endpoint,body,allowMissing=false) {
  if(env.GITHUB_REPOSITORY!==repo || !env.GH_TOKEN) throw Error("Missing authorized repository context");
  const res=await fetch(apiBase+endpoint,{method:body?"POST":"GET",headers:{
    Authorization:"Bearer "+env.GH_TOKEN,Accept:"application/vnd.github+json",
    "X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
  if(allowMissing && res.status===404)return null;
  if(!res.ok) throw Error("GitHub API "+endpoint+" returned "+res.status);
  return res.json();
}
async function latest() {
  const rows=await api("/deployments?environment="+environment+"&per_page=1");
  if(!rows.length)return null;
  const d=rows[0], statuses=await api("/deployments/"+d.id+"/statuses?per_page=1");
  const payload=typeof d.payload==="string"?JSON.parse(d.payload):d.payload;
  return {id:d.id,success:statuses[0]?.state==="success",candidate:validateCandidate(payload)};
}
async function lastSuccessful() {
  for(let page=1;page<=10;page++) {
    const rows=await api("/deployments?environment="+environment+"&per_page=100&page="+page);
    for(const d of rows) {
      const statuses=await api("/deployments/"+d.id+"/statuses?per_page=1");
      if(statuses[0]?.state==="success") {
        const c=typeof d.payload==="string"?JSON.parse(d.payload):d.payload;
        return validateCandidate(c);
      }
    }
    if(rows.length<100)break;
  }
  throw Error("No successful release to restore");
}
async function resolveRef(ref,requested) {
  trustedRef(ref,env.TRUSTED_DEV_REFS);
  const suffix=ref.slice("refs/".length).split("/").map(encodeURIComponent).join("/");
  const result=await api("/git/ref/"+suffix);
  if(result.ref!==ref || result.object?.type!=="commit") throw Error("Invalid repository branch");
  const tip=requireSha(result.object.sha);
  const sha=requested?requireSha(requested):tip;
  if(sha!==tip) {
    const compare=await api("/compare/"+sha+"..."+tip);
    if(compare.status!=="ahead" && compare.status!=="identical") throw Error("Development SHA is not reachable from trusted branch");
  }
  return {ref,sha};
}
async function approvedMaster(sha, requireApproval=true) {
  firstParent("history",sha);
  const pulls=await api("/commits/"+sha+"/pulls");
  const pull=pulls.find(p=>p.merged_at && p.base?.ref==="master" && p.base?.repo?.full_name===repo && p.merge_commit_sha===sha);
  if(!pull)throw Error("Production SHA must be the merge tip of a PR targeting master");
  const p=requireMergedPull(await api("/pulls/"+pull.number),sha,repo);
  const reviews=[];
  for(let page=1;page<=10;page++) {
    const batch=await api(`/pulls/${p.number}/reviews?per_page=100&page=${page}`);
    reviews.push(...batch);
    if(batch.length<100)break;
    if(page===10)throw Error("Review history exceeds validation limit");
  }
  requireNoRequestedChanges(reviews);
  if(requireApproval) requireOwnerApproval(await prComments(p.number),p.head.sha,p.merged_at);
  const checks=await api("/commits/"+p.head.sha+"/check-runs?per_page=100");
  if(checks.total_count>100)throw Error("Too many checks to validate safely");
  const matching=checks.check_runs.filter(c=>c.name==="verify" && c.app?.slug==="github-actions" &&
    c.details_url?.startsWith("https://github.com/"+repo+"/actions/runs/"));
  let found=false;
  for(const check of matching.sort((a,b)=>b.id-a.id)) {
    const id=check.details_url.match(/\/actions\/runs\/(\d+)\/job\//)?.[1];
    if(!id)continue;
    const run=await api("/actions/runs/"+id);
    if(run.path!==".github/workflows/ci.yml" || run.event!=="pull_request")continue;
    requireVerifiedCheck([check],run,p.head.sha,repo);
    found=true;break;
  }
  if(!found)throw Error("PR head lacks successful dashboard CI");
  return sha;
}
async function prComments(number) {
  const comments=[];
  for(let page=1;page<=10;page++) {
    const batch=await api(`/issues/${number}/comments?per_page=100&page=${page}`);
    comments.push(...batch);
    if(batch.length<100)break;
    if(page===10)throw Error("Release authorization history exceeds validation limit");
  }
  return comments;
}
function mergedEvent() {
  const event=read(env.GITHUB_EVENT_PATH);
  if(event.action!=="closed")throw Error("Expected closed PR event");
  return requireMergedEvent(env.GITHUB_EVENT_NAME,env.GITHUB_REF,event.pull_request,repo);
}
async function authorizedMerge() {
  const snapshot=mergedEvent();
  if(!releaseOptIn(snapshot.body))return null;
  const p=requireMergedPull(await api("/pulls/"+snapshot.number),snapshot.merge_commit_sha,repo);
  if(p.head.sha!==snapshot.head.sha || p.merged_at!==snapshot.merged_at)throw Error("Merged PR changed");
  const comments=await prComments(p.number);
  const permissions={};
  for(const c of comments) {
    if(c.user?.type!=="User" || !/^\/(authorize|cancel)-production /.test(c.body??""))continue;
    const login=c.user.login.toLowerCase();
    if(permissions[login]!==undefined)continue;
    const role=await api("/collaborators/"+encodeURIComponent(login)+"/permission");
    permissions[login]=role.role_name??role.permission;
  }
  const automation=JSON.parse(env.RELEASE_AUTOMATION_LOGINS||"[]");
  if(!releaseCommand(comments,p.head.sha,p.merged_at,permissions,automation))return null;
  return p.merge_commit_sha;
}
async function preflight() {
  requireMasterRules(await api("/rules/branches/master?per_page=100"));
  let legacy=await api("/actions/workflows/461664422",undefined,true);
  if(!legacy || legacy.state==="deleted") {
    const file=await api("/contents/.github/workflows/deploy-dev-preview.yml?ref=master",undefined,true);
    if(file)throw Error("Legacy workflow state could not be verified");
    legacy={absent:true};
  }
  requirePublishingSettings(await api("/environments/github-pages"),
    await api("/environments/github-pages/deployment-branch-policies?per_page=100"),
    legacy,await api("/pages"));
}
async function liveMatches(candidate,attempts=1) {
  for(let i=0;i<attempts;i++) {
    try {
      const r=await fetch(live+"?release="+encodeURIComponent(candidate.releaseId)+"&check="+Date.now(),{cache:"no-store"});
      if(r.ok && isDeepStrictEqual(await r.json(),publicManifest(candidate)))return true;
    } catch {}
    if(i+1<attempts)await new Promise(r=>setTimeout(r,10000));
  }
  return false;
}
async function publishedFilesMatch(files,prefix) {
  try {
    const checks=await Promise.all(Object.entries(files).map(async ([name,hash])=>{
      const url="https://leweex95.github.io/psyche-monitoring/"+prefix+name.split("/").map(encodeURIComponent).join("/");
      const response=await fetch(url+"?verify="+Date.now(),{cache:"no-store"});
      if(!response.ok)return false;
      return createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex")===hash;
    }));
    return checks.every(Boolean);
  } catch {return false;}
}
async function plan() {
  const mergeEvent=env.EVENT_NAME==="pull_request_target";
  let mergeSha, autoSha;
  if(mergeEvent) {
    mergeSha=mergedEvent().merge_commit_sha;
    autoSha=await authorizedMerge();
  } else requireManualRelease(env.EVENT_NAME,env.GITHUB_REF);
  const automatic=Boolean(autoSha);
  const mode=mergeEvent?(automatic?"production":"development"):env.RELEASE_MODE;
  await preflight();
  const previous=await latest();
  assertJournalReady(previous,mode);
  if(automatic && previous && !newerOnMaster("history",previous.candidate.production,autoSha)) {
    console.log("Production already includes this merge or a newer release");
    return {skip:true};
  }
  if(mergeEvent) {
    await approvedMaster(mergeSha,false);
    const dev=previous?.candidate.development;
    if(dev?.ref==="refs/heads/master" && !newerOnMaster("history",dev.sha,mergeSha) && !automatic) {
      console.log("Development already includes this merge or a newer release");
      return {skip:true};
    }
  }
  if(mode==="recover") {
    if(!previous)throw Error("No journal entry to recover");
    const c=previous.candidate;
    await approvedMaster(c.production,false);
    return {production:c.production,development:c.development,evidence:c.evidence,
      devFiles:c.devFiles,devBuildRun:c.devBuildRun,
      prodFiles:c.prodFiles,prodBuildRun:c.prodBuildRun,
      releaseId:env.GITHUB_RUN_ID+"-"+env.GITHUB_RUN_ATTEMPT,previousId:previous.id,recoverId:previous.id};
  }
  if(mode==="recover-previous") {
    if(previous.success)throw Error("Latest release is already successful");
    const c=await lastSuccessful();
    await approvedMaster(c.production,false);
    return {production:c.production,development:c.development,evidence:c.evidence,
      devFiles:c.devFiles,devBuildRun:c.devBuildRun,
      prodFiles:c.prodFiles,prodBuildRun:c.prodBuildRun,
      releaseId:env.GITHUB_RUN_ID+"-"+env.GITHUB_RUN_ATTEMPT,previousId:previous.id,recoverPrevious:true};
  }
  if(previous && !previous.success) throw Error("Unfinished release journal. Run recover before publishing.");
  if(previous && !await liveMatches(previous.candidate,4)) throw Error("Published site differs from journal. Run recover.");
  const requested=automatic?autoSha:(env.PROD_SHA || (mode==="production"?env.GITHUB_SHA:undefined));
  const ownerDispatch=!mergeEvent && env.EVENT_NAME==="workflow_dispatch" &&
    env.GITHUB_REF==="refs/heads/master" && env.GITHUB_ACTOR_ID==="74991597" &&
    env.GITHUB_ACTOR?.toLowerCase()==="leweex95" &&
    ["production","rollback-production"].includes(mode);
  const productionSha=["production","rollback-production","initialize"].includes(mode)
    ? await approvedMaster(requireSha(requested),
        !(ownerDispatch || previous?.candidate.production===requested)) : undefined;
  let selected;
  if(mergeEvent) selected={ref:"refs/heads/master",sha:mergeSha};
  if(mode==="initialize") selected=await resolveRef(LEGACY_REF,LEGACY_SHA);
  if(mode==="development" && !mergeEvent) selected=await resolveRef(env.DEV_REF || "refs/heads/master",env.DEV_SHA||undefined);
  const pins=selectPins(mode,previous?.candidate,productionSha,selected);
  if(mergeEvent && previous?.candidate.development.ref==="refs/heads/master" &&
     newerOnMaster("history",mergeSha,previous.candidate.development.sha))
    pins.development=previous.candidate.development;
  else if(mergeEvent) pins.development=selected;
  const evidence=previous?.candidate.development.sha===pins.development.sha?previous.candidate.evidence:null;
  const sameProduction=previous?.candidate.production===pins.production;
  return {production:pins.production,development:pins.development,evidence,
    devFiles:evidence?previous.candidate.devFiles:null,devBuildRun:evidence?previous.candidate.devBuildRun:null,
    prodFiles:sameProduction?previous.candidate.prodFiles:null,prodBuildRun:sameProduction?previous.candidate.prodBuildRun:null,
    releaseId:env.GITHUB_RUN_ID+"-"+env.GITHUB_RUN_ATTEMPT,previousId:previous?.id??null,recoverId:null,automatic,mergeEvent,ownerDispatch};
}
function copyTree(from,to) {
  const st=lstatSync(from);
  if(st.isSymbolicLink())throw Error("Symlinks are forbidden in Pages artifacts");
  if(st.isDirectory()) {
    mkdirSync(to,{recursive:true});
    for(const f of readdirSync(from))copyTree(path.join(from,f),path.join(to,f));
  } else if(st.isFile()) cpSync(from,to);
  else throw Error("Unexpected artifact file");
}
function assemble() {
  const p=read("plan.json");
  const evidence=validateEvidence(read("development/ai-model-benchmark/run.json"),p.development.sha);
  if(p.evidence && !isDeepStrictEqual(evidence,p.evidence))throw Error("Pinned benchmark evidence changed");
  const devFiles=fileHashes("development");
  if(p.devFiles && !isDeepStrictEqual(devFiles,p.devFiles))throw Error("Pinned development build changed");
  const prodFiles=fileHashes("production","production");
  if(p.prodFiles && !isDeepStrictEqual(prodFiles,p.prodFiles))throw Error("Pinned production build changed");
  const c=validateCandidate({production:p.production,development:p.development,releaseId:p.releaseId,evidence,
    devFiles,devBuildRun:env.GITHUB_RUN_ID,devArtifact:env.DEV_ARTIFACT_ID,
    prodFiles,prodBuildRun:env.GITHUB_RUN_ID,prodArtifact:env.PROD_ARTIFACT_ID});
  if(!existsSync("production/index.html")||!existsSync("development/index.html"))throw Error("Missing environment entry point");
  if(existsSync("production/dev")||existsSync("production/release.json"))throw Error("Reserved production path");
  copyTree("production","site");
  rmSync("site/ai-model-benchmark",{recursive:true,force:true});
  copyTree("development","site/dev");
  write("site/release.json",publicManifest(c));
  write("candidate.json",c);
}
async function restore(production=false) {
  const p=read("plan.json"), files=validateFiles(production?p.prodFiles:p.devFiles,production?"production":"development");
  const downloaded=[];
  for(const [name,hash] of Object.entries(files)) {
    const url="https://leweex95.github.io/psyche-monitoring/"+(production?"":"dev/")+name.split("/").map(encodeURIComponent).join("/");
    const response=await fetch(url+"?verify="+Date.now(),{cache:"no-store"});
    if(!response.ok)throw Error("Cannot restore "+name);
    const bytes=Buffer.from(await response.arrayBuffer());
    if(createHash("sha256").update(bytes).digest("hex")!==hash)throw Error("Published file changed: "+name);
    downloaded.push([name,bytes]);
  }
  const root=production?"production-dist":"development-dist";
  mkdirSync(root,{recursive:true});
  for(const [name,bytes] of downloaded) {
    const dest=path.join(root,name);
    mkdirSync(path.dirname(dest),{recursive:true});
    writeFileSync(dest,bytes);
  }
}
async function begin() {
  await preflight();
  const c=validateCandidate(read("candidate.json")), p=read("plan.json");
  if(p.mergeEvent) {
    const sha=mergedEvent().merge_commit_sha;
    await approvedMaster(sha,false);
    if(p.automatic && await authorizedMerge()!==c.production)
      throw Error("Production authorization no longer valid");
    if(c.development.sha!==sha && !(c.development.ref==="refs/heads/master" &&
      newerOnMaster("history",sha,c.development.sha))) throw Error("Development merge changed");
  } else requireManualRelease(env.GITHUB_EVENT_NAME??env.EVENT_NAME,env.GITHUB_REF);
  const current=await latest();
  const ownerDispatch=p.ownerDispatch && env.GITHUB_EVENT_NAME==="workflow_dispatch" &&
    env.GITHUB_REF==="refs/heads/master" && env.GITHUB_ACTOR_ID==="74991597" &&
    env.GITHUB_ACTOR?.toLowerCase()==="leweex95" &&
    ["production","rollback-production"].includes(env.RELEASE_MODE) &&
    c.production===(env.PROD_SHA || (env.RELEASE_MODE==="production"?env.GITHUB_SHA:undefined));
  const priorAuthorized=current?.candidate.production===c.production ||
    (p.recoverPrevious && (await lastSuccessful()).production===c.production);
  await approvedMaster(c.production,!(ownerDispatch || priorAuthorized));
  assertUnchanged(p.previousId,current);
  if(p.automatic)requireForwardProduction("history",current?.candidate.production,c.production);
  if(p.recoverId) {
    if(current?.id!==p.recoverId || !isDeepStrictEqual(releaseContents(current.candidate),releaseContents(c)))
      throw Error("Recovery candidate changed");
  }
  if(current && !current.success && !p.recoverPrevious && !p.recoverId)throw Error("Unfinished release");
  const d=await api("/deployments",{ref:c.production,task:"psyche-pages-release",auto_merge:false,
    required_contexts:[],environment,description:"Pages release "+c.releaseId,transient_environment:false,payload:c});
  return d.id;
}
async function finish() {
  const current=await latest();
  if(!current || String(current.id)!==env.JOURNAL_ID)throw Error("Journal entry changed");
  let verified=false;
  for(let i=0;i<40;i++) {
    if(await liveMatches(current.candidate) &&
       await publishedFilesMatch(current.candidate.prodFiles,"") &&
       await publishedFilesMatch(current.candidate.devFiles,"dev/")) {verified=true;break;}
    await new Promise(r=>setTimeout(r,10000));
  }
  if(!verified)throw Error("Pages verification timed out; run recover");
  await api("/deployments/"+current.id+"/statuses",{state:"success",auto_inactive:false,
    description:"Both Pages paths verified",environment_url:"https://leweex95.github.io/psyche-monitoring/"});
}
const command=process.argv[2];
if(command==="plan") {
  const p=await plan();
  write("plan.json",p);
  if(env.GITHUB_OUTPUT)writeFileSync(env.GITHUB_OUTPUT,"ready="+(!p.skip)+"\n",{flag:"a"});
}
else if(command==="assemble")assemble();
else if(command==="restore")await restore();
else if(command==="restore-production")await restore(true);
else if(command==="verify-production") {
  if(!isDeepStrictEqual(fileHashes("production-dist","production"),validateFiles(read("plan.json").prodFiles,"production")))throw Error("Restored production hash mismatch");
}
else if(command==="verify-restored") {
  if(!isDeepStrictEqual(fileHashes("development-dist"),validateFiles(read("plan.json").devFiles)))throw Error("Restored artifact hash mismatch");
}
else if(command==="begin") {
  const id=await begin();
  writeFileSync(env.GITHUB_OUTPUT,"id="+id+"\n",{flag:"a"});
}
else if(command==="finish")await finish();
else throw Error("Unknown command");
