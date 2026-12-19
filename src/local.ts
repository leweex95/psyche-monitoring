import {parseReport,type Report} from "./report";
import {parseTrace,type Trace} from "./telemetry";
import {LOCAL_ORIGIN,monitoringApiOrigin} from "./origin";
export {LOCAL_ORIGIN,PAGES_ORIGIN,monitoringApiOrigin} from "./origin";
export function isLocalOperator(){return window.location.origin===LOCAL_ORIGIN;}
export function isMonitoringOperator(){return monitoringApiOrigin(window.location.origin)!==null;}
export const LIVE_PROFILES=[{id:"deepseek-flash",name:"DeepSeek Flash"},{id:"deepseek-pro",name:"DeepSeek Pro"},{id:"openai",name:"OpenAI"},{id:"vio",name:"VIO"}] as const;
export type LiveProfile=typeof LIVE_PROFILES[number]["id"];
export type LocalPlan={mode:"fixture"|"safety"}|{mode:"live";authorized:true;profiles:LiveProfile[];openai_model:string;repetitions:number;max_output_tokens:number};
export interface LocalRun {run_id:string;mode:"fixture"|"live"|"safety";status:"running"|"completed"|"incomplete"|"failed";planned:number;finished:number;counts:Record<string,number>;error:string|null;telemetry:Trace|null}
export interface LocalState {live_enabled:boolean;current:LocalRun|null}
async function request(path:"/api/session"|"/api/state"|"/api/reports"|"/api/run"|"/api/workflows",token:string="",body?:LocalPlan){
 if(!isLocalOperator())throw Error("Private execution is only available in the local operator.");
 const res=await fetch(path,{method:body?"POST":"GET",headers:{Accept:"application/json",...(token?{Authorization:"Bearer "+token}:{}),...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",redirect:"error",credentials:"same-origin",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(8000)});
 if(!res.ok)throw Error("Local operator request failed ("+res.status+"). Check the launcher and authorization.");
 return res.json() as Promise<unknown>;
}
export async function connectLocal():Promise<string>{
 const v=await request("/api/session") as {token:string};
 if(typeof v.token!=="string"||v.token.length<32)throw Error("Invalid local session");
 return v.token;
}
function parseRun(x:unknown):LocalRun{
 const v=x as LocalRun;
 if(!v||!/^n8n-(?:safety-)?local-[a-f0-9]{12}-[0-9]{13}$/.test(v.run_id)||!["fixture","live","safety"].includes(v.mode)||(v.mode==="safety")!==v.run_id.startsWith("n8n-safety-")||!["running","completed","incomplete","failed"].includes(v.status)||!Number.isSafeInteger(v.planned)||v.planned<1||v.planned>120||!Number.isSafeInteger(v.finished)||v.finished<0||v.finished>v.planned)throw Error("Invalid local run response");
 return {...v,telemetry:parseTrace(v.telemetry,v.run_id,v.planned)};
}
export async function localState(token:string):Promise<LocalState>{
 const v=await request("/api/state",token) as LocalState;
 if(typeof v.live_enabled!=="boolean")throw Error("Invalid local state");
 return {live_enabled:v.live_enabled,current:v.current===null?null:parseRun(v.current)};
}
export async function localHistory(token:string):Promise<{reports:Report[];skipped:number}>{
 const raw=await request("/api/reports",token);
 if(!Array.isArray(raw)||raw.length>50)throw Error("Invalid local history");
 const reports:Report[]=[];let skipped=0;
 for(const r of raw){try{reports.push(parseReport(r))}catch{skipped++}}
 return {reports,skipped};
}
export async function launchLocal(token:string,body:LocalPlan):Promise<LocalRun>{
 const raw=await request("/api/run",token,body) as LocalRun;
 return parseRun({...raw,finished:0,counts:{}});
}

export async function localCatalog(token:string):Promise<unknown>{return request("/api/workflows",token);}
