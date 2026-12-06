export type NodeStatus="unobserved"|"running"|"finished"|"failed";
export interface TraceNode {id:string;name:string;type:string;status:NodeStatus;started_ms:number|null;finished_ms:number|null}
export interface TraceEdge {from:string;to:string;output:number}
export interface TraceProbe {index:number;profile:string;probe:string;repetition:number;status:string}
export interface Trace {schema_version:1;run_id:string;observed_ms:number;source:"n8n_event_bus";available:boolean;execution_id:string|null;state:"unobserved"|"running"|"completed"|"failed";last_event_ms:number|null;nodes:TraceNode[];edges:TraceEdge[];probes:TraceProbe[]}
const nodeStatuses=["unobserved","running","finished","failed"];
const probeStatuses=["unobserved","running","passed","failed","unsupported","blocked","executor_error","indeterminate"];
function validTime(x:unknown):x is number{return typeof x==="number"&&Number.isSafeInteger(x)&&x>0&&x<8.64e15}
function label(x:unknown):x is string{return typeof x==="string"&&x.length>0&&x.length<=160}
export function parseTrace(x:unknown,runId:string,planned:number):Trace|null{
 if(x==null)return null;
 const v=x as Trace;
 if(!v||v.schema_version!==1||v.run_id!==runId||v.source!=="n8n_event_bus"||!validTime(v.observed_ms)||typeof v.available!=="boolean"||!["unobserved","running","completed","failed"].includes(v.state)||!(v.execution_id===null||typeof v.execution_id==="string"&&/^\d{1,20}$/.test(v.execution_id))||!(v.last_event_ms===null||validTime(v.last_event_ms))||!Array.isArray(v.nodes)||v.nodes.length>80||!v.nodes.length||!Array.isArray(v.edges)||v.edges.length>200||!Array.isArray(v.probes)||v.probes.length!==planned)throw Error("Invalid native n8n telemetry");
 const nodes=v.nodes.map(n=>{
  if(!n||!label(n.id)||!label(n.name)||!label(n.type)||!nodeStatuses.includes(n.status)||!(n.started_ms===null||validTime(n.started_ms))||!(n.finished_ms===null||validTime(n.finished_ms)))throw Error("Invalid n8n node");
  return {id:n.id,name:n.name,type:n.type,status:n.status,started_ms:n.started_ms,finished_ms:n.finished_ms};
 });
 const ids=new Set(nodes.map(n=>n.id));if(ids.size!==nodes.length)throw Error("Duplicate n8n node");
 const edges=v.edges.map(e=>{if(!e||!ids.has(e.from)||!ids.has(e.to)||!Number.isSafeInteger(e.output)||e.output<0||e.output>20)throw Error("Invalid n8n edge");return {from:e.from,to:e.to,output:e.output}});
 const probes=v.probes.map((p,i)=>{if(!p||p.index!==i||!label(p.profile)||!label(p.probe)||!Number.isSafeInteger(p.repetition)||p.repetition<1||p.repetition>40||!probeStatuses.includes(p.status))throw Error("Invalid probe telemetry");return {index:p.index,profile:p.profile,probe:p.probe,repetition:p.repetition,status:p.status}});
 return {schema_version:1,run_id:runId,source:"n8n_event_bus",observed_ms:v.observed_ms,available:v.available,execution_id:v.execution_id,state:v.state,last_event_ms:v.last_event_ms,nodes,edges,probes};
}
