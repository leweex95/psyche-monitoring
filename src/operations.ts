import type {Execution,Snapshot} from "./direct";
import {workflowLabel} from "./workflowCatalog.ts";

const activeStates = new Set(["new","running","waiting"]);
const failureStates = new Set(["error","crashed","canceled"]);

// These are latest-per-workflow observations, not counts of all active executions.
export function summarizeInventory(snapshot:Snapshot|null) {
 if(!snapshot)return null;
 const latest=snapshot.workflows.flatMap(w=>w.latest?[w.latest]:[]);
 return {discovered:snapshot.workflows.length,published:snapshot.workflows.filter(w=>w.active).length,
  managed:snapshot.workflows.filter(w=>w.managed).length,observed:latest.length,
  latestActive:latest.filter(e=>activeStates.has(e.status)).length,
  latestSuccess:latest.filter(e=>e.status==="success").length,
  latestFailure:latest.filter(e=>failureStates.has(e.status)).length,
  latestUnknown:latest.filter(e=>e.status==="unknown").length,
  validated:latest.filter(e=>e.output_available).length,alerts:snapshot.alerts.length};
}
export function filterExecutions(rows:Execution[],filter:string,query:string,windowMs:number|null,now:number) {
 const search=query.trim().toLowerCase().replace(/^#/,"");
 return rows.filter(r=>(filter==="all"||r.status===filter||r.data_kind===filter||filter==="unavailable"&&!r.output_available)
  &&(!search||[r.id,r.trigger,r.status,r.data_kind??"",r.decision??""].some(s=>s.toLowerCase().includes(search)))
  &&(windowMs===null||r.started_ms!==null&&r.started_ms>=now-windowMs&&r.started_ms<=now));
}
export function paginate<T>(rows:T[],page:number,size:number){
 const pages=Math.max(1,Math.ceil(rows.length/size));const current=Math.max(0,Math.min(page,pages-1));
 return {rows:rows.slice(current*size,(current+1)*size),current,pages};
}

export type ExecutionFilters={workflow:string;status:string;outcome:string;provenance:string;range:string;query:string};
export const defaultExecutionFilters:ExecutionFilters={workflow:"all",status:"all",outcome:"all",provenance:"all",range:"all",query:""};
export const runtimeStatuses=["new","running","waiting","success","error","canceled","crashed","unknown"];
export const outcomeOptions=["pass","attention_required","regression","inconclusive","incomplete","measured","other","unavailable"];
export function evaluationOutcome(row:Execution):string {
 if(!row.output_available||!row.decision)return "unavailable";
 return outcomeOptions.includes(row.decision)&&row.decision!=="unavailable"?row.decision:"other";
}
export function workflowDisplay(w:Snapshot["workflows"][number]|undefined,id:string):string {
 return w?workflowLabel(w).name:"Historical workflow "+id;
}
export function executionDuration(row:Pick<Execution,"started_ms"|"stopped_ms"|"status">):string {
 if(activeStates.has(row.status))return row.status==="waiting"?"Waiting":"Running";
 const a=row.started_ms,b=row.stopped_ms;
 if(a===null||b===null||!Number.isFinite(a)||!Number.isFinite(b)||b<a)return "Unavailable";
 const ms=b-a;
 if(ms<1000)return "<1s";
 const seconds=Math.floor(ms/1000),minutes=Math.floor(seconds/60),hours=Math.floor(minutes/60);
 return hours?hours+"h "+minutes%60+"m "+seconds%60+"s":minutes?minutes+"m "+seconds%60+"s":seconds+"s";
}
export function filterHistory(rows:Execution[],f:ExecutionFilters,workflows:Snapshot["workflows"],now:number):Execution[]{
 const names=new Map(workflows.map(w=>[w.id,workflowLabel(w).name]));
 const query=f.query.trim().toLowerCase().replace(/^#/,"");
 const window=f.range==="all"?null:Number(f.range)*86400000;
 return rows.filter(r=>(f.workflow==="all"||r.workflow_id===f.workflow)
  &&(f.status==="all"||r.status===f.status)
  &&(f.outcome==="all"||evaluationOutcome(r)===f.outcome)
  &&(f.provenance==="all"||(r.data_kind??"unavailable")===f.provenance)
  &&(window===null||r.started_ms!==null&&r.started_ms>=now-window&&r.started_ms<=now)
  &&(!query||[r.id,r.trigger,names.get(r.workflow_id)??"",r.workflow_id].some(s=>s.toLowerCase().includes(query))))
  .sort((a,b)=>a.started_ms===null&&b.started_ms!==null?1:b.started_ms===null&&a.started_ms!==null?-1:
   (b.started_ms??0)-(a.started_ms??0)||(BigInt(b.id)>BigInt(a.id)?1:BigInt(b.id)<BigInt(a.id)?-1:0));
}


// UTC buckets are based on recorded start timestamps; no invented zero days.
export function observedDailyHistory(rows:Execution[]){
 const days=new Map<string,{day:string;success:number;active:number;failure:number;unknown:number}>();
 let undated=0;
 for(const row of rows){
  if(row.started_ms===null){undated++;continue}
  const day=new Date(row.started_ms).toISOString().slice(0,10);
  const bucket=days.get(day)??{day,success:0,active:0,failure:0,unknown:0};
  if(row.status==="success")bucket.success++;else if(activeStates.has(row.status))bucket.active++;else if(failureStates.has(row.status))bucket.failure++;else bucket.unknown++;
  days.set(day,bucket);
 }
 return {days:[...days.values()].sort((a,b)=>a.day.localeCompare(b.day)),undated};
}
