import {readFileSync,appendFileSync} from "node:fs";
import {requireSha,releaseOptIn,requireMergedEvent} from "./pages-release.mjs";
const env=process.env, repo="leweex95/psyche-monitoring";
const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,"utf8"));
const read=p=>JSON.parse(readFileSync(p,"utf8"));
async function api(path) {
  if(env.GITHUB_REPOSITORY!==repo || !env.GH_TOKEN)throw Error("Missing repository context");
  const res=await fetch("https://api.github.com/repos/"+repo+path,{headers:{
    Authorization:"Bearer "+env.GH_TOKEN,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"}});
  if(!res.ok)throw Error("GitHub API "+path+" returned "+res.status);
  return res.json();
}
function output(values) {
  for(const [k,v] of Object.entries(values)) {
    const value=typeof v==="string"?v:JSON.stringify(v);
    if(/[\r\n]/.test(value))throw Error("Invalid output");
    appendFileSync(env.GITHUB_OUTPUT,k+"="+value+"\n");
  }
}
async function trustedRun(file,expectedEvent) {
  const run=event.workflow_run;
  const workflow=await api("/actions/workflows/"+file);
  if(!run || run.workflow_id!==workflow.id || run.event!==expectedEvent ||
     run.conclusion!=="success" || run.repository?.full_name!==repo ||
     run.head_repository?.full_name!==repo)throw Error("Untrusted workflow request");
  return run;
}
if(env.GITHUB_REF!=="refs/heads/master")throw Error("Release controller must run on master");
if(process.argv[2]==="dev") {
  let sha,ref,pr=null,production=false;
  if(env.GITHUB_EVENT_NAME==="pull_request_target") {
    const p=requireMergedEvent(env.GITHUB_EVENT_NAME,env.GITHUB_REF,event.pull_request,repo);
    if(event.action!=="closed")throw Error("Expected merged PR");
    const current=await api("/pulls/"+p.number);
    if(!current.merged_at || current.merge_commit_sha!==p.merge_commit_sha)throw Error("PR merge changed");
    sha=requireSha(p.merge_commit_sha);ref="refs/heads/master";pr=p.number;
    production=releaseOptIn(p.body);
  } else if(env.GITHUB_EVENT_NAME==="workflow_run") {
    const run=await trustedRun("request-dev.yml","workflow_dispatch");
    sha=requireSha(run.head_sha);
    ref="refs/heads/"+run.head_branch;
    if(!/^refs\/heads\/[A-Za-z0-9_][A-Za-z0-9_./-]*$/.test(ref) || ref.includes(".."))throw Error("Invalid branch");
  } else throw Error("Unsupported DEV request");
  output({sha,ref,intent:JSON.stringify({sha,pr,production})});
} else if(process.argv[2]==="prod") {
  let mode="production",sha="",automatic=false,publish=true;
  if(env.GITHUB_EVENT_NAME==="workflow_run") {
    const run=await trustedRun("deploy-dev.yml","pull_request_target").catch(async e=>{
      // Feature requests also finish successfully but never authorize PROD.
      const r=event.workflow_run, w=await api("/actions/workflows/deploy-dev.yml");
      if(r?.workflow_id===w.id && r.event==="workflow_run" && r.conclusion==="success" &&
         r.repository?.full_name===repo && r.head_repository?.full_name===repo)return r;
      throw e;
    });
    const intent=read("intent.json");
    sha=requireSha(intent.sha);
    if(intent.production!==true || run.event!=="pull_request_target")publish=false;
    else {
      if(!Number.isInteger(intent.pr))throw Error("Invalid PR identity");
      const p=await api("/pulls/"+intent.pr);
      if(!p.merged_at || p.base?.ref!=="master" || p.base?.repo?.full_name!==repo ||
         p.merge_commit_sha!==sha)throw Error("DEV intent does not match merged PR");
      automatic=true;
    }
  } else if(env.GITHUB_EVENT_NAME==="workflow_dispatch") {
    if(env.GITHUB_ACTOR_ID!=="74991597")throw Error("Only the repository owner can dispatch PROD");
    mode=env.OPERATION||"production";
    if(!["production","recover","recover-previous"].includes(mode))throw Error("Invalid operation");
    if(mode==="production")sha=requireSha(env.GITHUB_SHA);
  } else throw Error("Unsupported PROD request");
  output({mode,sha,automatic:String(automatic),publish:String(publish)});
} else throw Error("Unknown request");
