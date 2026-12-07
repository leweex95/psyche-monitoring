import {parseImport, type Report} from "./report";
import {parseTrace,type Trace} from "./telemetry";
import {parseSafety,type SafetyReport} from "./safety";
const API="https://api.github.com/repos/leweex95/psyche";
const WORKFLOW="/actions/workflows/monitoring-fixture.yml";
export interface RemoteRun {id:number;run_attempt:number;display_title:string;status:string;conclusion:string|null}
export interface RemoteJob {id:number;name:string;status:string;conclusion:string|null;steps:{name:string;status:string;conclusion:string|null}[]}
export type Request = typeof fetch;

function validId(id:number){if(!Number.isSafeInteger(id)||id<1)throw Error("Invalid GitHub run ID");return id}
async function request(path:string,token:string,init:RequestInit={},send:Request=fetch){
 const res=await send(API+path,{...init,cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(10000),
  headers:{Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2026-03-10",...(token?{Authorization:"Bearer "+token}:{}),...init.headers}});
 return res;
}
function checked(res:Response){if(!res.ok)throw Error("GitHub request failed ("+res.status+"). Check repository access, workflow availability and token permissions.");return res;}
function parseRun(x:unknown):RemoteRun{
 const v=x as RemoteRun;
 if(!v||typeof v!=="object"||typeof v.display_title!=="string"||typeof v.status!=="string"||!(v.conclusion===null||typeof v.conclusion==="string"))throw Error("Invalid run response");
 validId(v.id);validId(v.run_attempt);return {id:v.id,run_attempt:v.run_attempt,display_title:v.display_title,status:v.status,conclusion:v.conclusion};
}
export function runUrl(id:number){return "https://github.com/leweex95/psyche/actions/runs/"+validId(id);}
export async function dispatchFixture(token:string,requestId:string,send:Request=fetch):Promise<number|null>{
 if(!token.trim())throw Error("A repository-scoped GitHub token is required.");
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requestId))throw Error("Invalid request ID");
 const res=checked(await request(WORKFLOW+"/dispatches",token,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ref:"main",inputs:{request_id:requestId},return_run_details:true})},send));
 if(res.status===204)return null;
 const x=await res.json() as {workflow_run_id?:number};
 return x.workflow_run_id===undefined?null:validId(x.workflow_run_id);
}
export async function findRun(token:string,requestId:string,send:Request=fetch):Promise<RemoteRun|null>{
 const res=checked(await request(WORKFLOW+"/runs?event=workflow_dispatch&branch=main&per_page=30",token,{},send));
 const x=await res.json() as {workflow_runs:unknown[]};
 if(!Array.isArray(x.workflow_runs))throw Error("Invalid run list");
 return x.workflow_runs.map(parseRun).find(r=>r.display_title==="Monitoring fixture "+requestId)??null;
}
export async function getRun(token:string,id:number,send:Request=fetch):Promise<RemoteRun>{
 const r=parseRun(await checked(await request("/actions/runs/"+validId(id),token,{},send)).json());
 if(r.id!==id)throw Error("GitHub run identity mismatch");
 return r;
}
export async function getJobs(token:string,id:number,send:Request=fetch):Promise<RemoteJob[]>{
 const res=checked(await request("/actions/runs/"+validId(id)+"/jobs?filter=latest&per_page=30",token,{},send));
 const v=await res.json() as {jobs:RemoteJob[]};
 if(!Array.isArray(v.jobs))throw Error("Invalid jobs response");
 return v.jobs.map(j=>({id:validId(j.id),name:String(j.name),status:String(j.status),conclusion:j.conclusion??null,steps:Array.isArray(j.steps)?j.steps.map(s=>({name:String(s.name),status:String(s.status),conclusion:s.conclusion??null})):[]}));
}
export async function fetchHistory(send:Request=fetch):Promise<Report[]>{
 // Public fixture history is the only automatically synchronized data. Never send the operator token.
 const res=await request("/contents/history.json?ref=monitoring-results","",{headers:{Accept:"application/vnd.github.raw+json"}},send);
 if(res.status===404)return [];
 const reports=parseImport(await checked(res).text());
 if(reports.length>50||reports.some(r=>!r.fixture_only||r.mode!=="fixture"||r.logical_calls_observed!==0||r.workflow_transport?.observed!==18||r.workflow_transport.errors!==0||!/^n8n-gh-\d+-\d+-\d{13}$/.test(r.run_id)))throw Error("Unexpected public history contract");
 return reports;
}
export function reportForRun(reports:Report[],run:RemoteRun){
 return reports.find(r=>r.run_id.startsWith("n8n-gh-"+run.id+"-"+run.run_attempt+"-"));
}

export async function fetchPublicTrace(token:string,run:RemoteRun,send:Request=fetch):Promise<Trace|null>{
 const res=await request("/contents/progress.json?ref=monitoring-progress",token,{headers:{Accept:"application/vnd.github.raw+json"}},send);
 if(res.status===404)return null;
 const raw=await checked(res).text();if(raw.length>64000)throw Error("Public progress exceeds size limit");
 const value=JSON.parse(raw) as {run_id?:string};
 const prefix="n8n-gh-"+validId(run.id)+"-"+validId(run.run_attempt)+"-";
 if(typeof value?.run_id!=="string"||!value.run_id.startsWith(prefix)||!/^n8n-gh-\d+-\d+-\d{13}$/.test(value.run_id))return null;
 return parseTrace(value,value.run_id,18);
}

export const SAFETY_WORKFLOW="/actions/workflows/monitoring-safety.yml";
export async function latestDispatch(workflow:"provider-reliability"|"safety-degraded",token="",send:Request=fetch){
 const path=workflow==="provider-reliability"?WORKFLOW:SAFETY_WORKFLOW;
 const response=await request(path+"/runs?event=workflow_dispatch&branch=main&per_page=1",token,{},send);
 if(response.status===404)throw Error("Workflow not available on main");
 const x=await checked(response).json() as {workflow_runs:unknown[]};
 if(!Array.isArray(x.workflow_runs))throw Error("Invalid workflow list");
 if(!x.workflow_runs.length)return null;
 const item=x.workflow_runs[0] as RemoteRun&{created_at:string;event:string;head_branch:string};
 const run=parseRun(item);const time=Date.parse(item.created_at);
 if(item.event!=="workflow_dispatch"||item.head_branch!=="main"||!Number.isFinite(time))throw Error("Unexpected latest workflow trigger");
 return {...run,triggered_ms:time};
}
export async function latestSafetyOutput(send:Request=fetch):Promise<SafetyReport|null>{
 const res=await request("/contents/latest.json?ref=monitoring-safety-results","",{headers:{Accept:"application/vnd.github.raw+json"}},send);
 if(res.status===404)return null;
 const raw=await checked(res).text();if(raw.length>64000)throw Error("Safety report exceeds size limit");
 const report=parseSafety(JSON.parse(raw));
 if(!/^n8n-safety-gh-\d+-\d+-\d{13}$/.test(report.run_id)||report.source.dirty)throw Error("Unexpected public safety report");
 return report;
}
export async function dispatchSafety(token:string,requestId:string,send:Request=fetch):Promise<number|null>{
 if(!token.trim()||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requestId))throw Error("Invalid authorized dispatch");
 const res=checked(await request(SAFETY_WORKFLOW+"/dispatches",token,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ref:"main",inputs:{request_id:requestId},return_run_details:true})},send));
 if(res.status===204)return null;
 const x=await res.json() as {workflow_run_id?:number};return x.workflow_run_id===undefined?null:validId(x.workflow_run_id);
}
export async function findSafetyRun(token:string,requestId:string,send:Request=fetch):Promise<RemoteRun|null>{
 const res=checked(await request(SAFETY_WORKFLOW+"/runs?event=workflow_dispatch&branch=main&per_page=30",token,{},send));
 const x=await res.json() as {workflow_runs:unknown[]};
 if(!Array.isArray(x.workflow_runs))throw Error("Invalid safety run list");
 return x.workflow_runs.map(parseRun).find(r=>r.display_title==="Safety degraded evaluation "+requestId)??null;
}

export async function fetchSafetyTrace(token:string,run:RemoteRun,send:Request=fetch):Promise<Trace|null>{
 const res=await request("/contents/progress.json?ref=monitoring-safety-progress",token,{headers:{Accept:"application/vnd.github.raw+json"}},send);
 if(res.status===404)return null;
 const raw=await checked(res).text();if(raw.length>64000)throw Error("Safety progress exceeds size limit");
 const value=JSON.parse(raw) as {run_id?:string};
 const prefix="n8n-safety-gh-"+validId(run.id)+"-"+validId(run.run_attempt)+"-";
 if(typeof value?.run_id!=="string"||!value.run_id.startsWith(prefix)||!/^n8n-safety-gh-\d+-\d+-\d{13}$/.test(value.run_id))return null;
 return parseTrace(value,value.run_id,6);
}
