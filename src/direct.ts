import type {LlmSelection,DeepSeekModel} from "./modelSelection";
import {parseLiveSafety,type LiveSafetyReport} from "./liveSafety.ts";
import {parseReport,type Report} from "./report.ts";
import {parseSafety,type SafetyReport} from "./safety.ts";
import type {TraceNode,TraceEdge,TraceProbe} from "./telemetry";
import {parseFinOpsHistory} from "./finops.ts";
import {parseRetrieval,type RetrievalReport} from "./retrieval.ts";
import {monitoringApiOrigin} from "./origin.ts";

import {DAILY_MODEL_SUITES,isModelKind,parseModelEvaluation,type ModelKind,type ModelEvaluation} from "./modelEvaluation.ts";

export type DataKind="fixture"|"offline_evaluation"|"live";
export type WorkflowKind="memory-experiment"|"provider"|"provider-daily"|"health-daily"|"safety"|"retrieval"|"safety-live"|ModelKind;
export interface Execution {workflow_fingerprint?:string|null;id:string;workflow_id:string;status:string;trigger:string;started_ms:number|null;stopped_ms:number|null;data_kind:DataKind|null;decision:string|null;output_available:boolean}
export interface WorkflowVersion {fingerprint:string;first_seen_ms:number;last_seen_ms:number}
export interface Workflow {fingerprint?:string|null;versions?:WorkflowVersion[];scope_supported?:boolean;id:string;name:string;active:boolean;kind:WorkflowKind|null;managed:boolean;schedule:boolean;latest:Execution|null}
export interface AlertEvidence {kind:string;message:string;evidence_id:string|null;status:"open"|"acknowledged"|"resolved"|"unavailable";acknowledged_ms:number|null;resolved_ms:number|null}
export interface Alert extends Execution {alert:AlertEvidence}
export interface Launch {workflow_id:string;mode:string;created_ms:number;status:string;execution_id:string|null}
export interface BrowserLease {state:"unclaimed"|"claimed"|"unavailable";run_id:string|null}
export interface Snapshot {browser_session_lock:"present"|"none_observed"|"unavailable"|null;browser_lease:BrowserLease|null;connected:boolean;endpoint:string;last_sync_ms:number|null;error:string|null;limited:boolean;live_enabled:boolean;deepseek_evaluation?:{ready:boolean;reason:string|null};workflows:Workflow[];alerts:Alert[];launches:Launch[]}
// Recheck current discovery and connection before dispatching from an open dialog.
export function workflowLaunchAvailable(snapshot:Snapshot|null,workflow:Workflow,connected:boolean,busy:boolean):boolean{
 if(!connected||busy||!snapshot?.connected)return false;
 const current=snapshot.workflows.find(w=>w.id===workflow.id);
 return !!current&&current.active&&current.managed&&current.kind===workflow.kind&&current.kind!=="health-daily";
}
export interface OperationsData {schema_version:1;connected:boolean;last_sync_ms:number|null;discovery_limited:boolean;history_limit:number;history_at_capacity:boolean;executions:Execution[];daily_acceptance?:DailyAcceptance|null}
export interface DailyAcceptance {window_start_ms:number;window_end_ms:number;last_sync_ms:number|null;discovery_complete:boolean;completed_suites:number;expected_suites:number;completed_suite_cases:number;expected_cases:number;decision:"pass"|"not_verified";suites:{suite:string;expected_cases:number;workflow_id:string|null;scheduled_executions:string[];status:string}[]}
export interface EvaluationSuite {id:string;operation:string;evaluator_version:string;engine_live_supported:boolean;monitor_dispatch_supported:boolean}
export type Output=Report|SafetyReport|RetrievalReport|LiveSafetyReport|ModelEvaluation;
export interface NodeIterations {node_id:string;total:number;truncated:boolean;iterations:{index:number;status:TraceNode["status"];started_ms:number|null;finished_ms:number|null}[]}
export interface DailyProviderProjection {schema_version:1;workflow_id:"provider-daily";execution_id:string;execution_status:"completed";decision:"pass"|"attention_required"}
export interface Detail {nodes:TraceNode[];edges:TraceEdge[];probes:TraceProbe[];source:string;observed_ms:number;output_state:string;output:Output|null;node_iterations?:NodeIterations[];daily_provider?:DailyProviderProjection|null;last_event_ms?:number|null;evaluation_progress?:RetrievalReport|null;model_evaluation_progress?:ModelEvaluation|null;live_safety_progress?:LiveSafetyReport|null}
export interface Inspection extends Omit<Execution,"data_kind"|"decision"|"output_available">{detail:Detail|null;alert:AlertEvidence|null}
export type LivePlan={mode:"live";authorized:true;profiles:string[];openai_model:string;repetitions:number;max_output_tokens:number};
export type VerificationScope="reduced"|"full";
export type LaunchPlan={mode:"deepseek-pilot"|"deepseek-full";authorized:true;model?:DeepSeekModel}|{mode:"provider-daily";authorized:true;scope?:VerificationScope}|{mode:"safety"|"retrieval";scope?:VerificationScope}|LivePlan|{mode:ModelKind|"safety-live";authorized:true;scope?:VerificationScope;model_selection?:LlmSelection};
const idPattern=/^[A-Za-z0-9_-]{1,96}$/;
const statusSet=new Set(["new","running","waiting","success","error","canceled","crashed","unknown"]);
const triggerSet=new Set(["cli","error","integrated","internal","manual","retry","trigger","webhook","evaluation","chat","unknown"]);
const kinds=new Set(["fixture","offline_evaluation","live"]);
const require=(ok:unknown,message:string)=>{if(!ok)throw Error(message)};
function obj(v:unknown):Record<string,unknown>{require(v&&typeof v==="object"&&!Array.isArray(v),"Invalid local API object");return v as Record<string,unknown>}
function str(v:unknown,max=180):string{require(typeof v==="string"&&v.length>0&&v.length<=max,"Invalid local API string");return v as string}
function id(v:unknown):string{const s=str(v,96);require(idPattern.test(s),"Invalid workflow ID");return s}
function eid(v:unknown):string{const s=id(v);require(/^\d{1,20}$/.test(s),"Invalid execution ID");return s}
function bool(v:unknown):boolean{require(typeof v==="boolean","Invalid boolean");return v as boolean}
function time(v:unknown):number|null{if(v===null)return null;require(typeof v==="number"&&Number.isSafeInteger(v)&&v>0&&v<8.64e15,"Invalid timestamp");return v as number}
function arr(v:unknown,max:number):unknown[]{require(Array.isArray(v)&&v.length<=max,"Invalid local API list");return v as unknown[]}
function optional(v:unknown):string|null{return v===null?null:str(v,200)}
function base(v:unknown):Omit<Execution,"data_kind"|"decision"|"output_available">{
 const o=obj(v);const status=str(o.status),trigger=str(o.trigger);
 require(statusSet.has(status)&&triggerSet.has(trigger),"Invalid execution state");
 return {id:eid(o.id),workflow_id:id(o.workflow_id),status,trigger,started_ms:time(o.started_ms),stopped_ms:time(o.stopped_ms)};
}
function fingerprint(v:unknown):string|null{
 if(v==null)return null;
 const s=str(v,64);require(/^[a-f0-9]{64}$/.test(s),"Invalid workflow fingerprint");return s;
}
function execution(v:unknown):Execution{
 const o=obj(v);const kind=optional(o.data_kind);require(kind===null||kinds.has(kind),"Invalid data provenance");
 return {...base(o),workflow_fingerprint:fingerprint(o.workflow_fingerprint),data_kind:kind as DataKind|null,decision:optional(o.decision),output_available:bool(o.output_available)};
}
function alert(v:unknown):AlertEvidence{
 const o=obj(v),common={kind:str(o.kind),message:str(o.message,300)};
 if(o.evidence_id===undefined&&o.status===undefined)return {...common,evidence_id:null,status:"unavailable",acknowledged_ms:null,resolved_ms:null};
 const evidence_id=str(o.evidence_id,64),status=str(o.status),acknowledged_ms=time(o.acknowledged_ms),resolved_ms=time(o.resolved_ms);
 require(/^[a-f0-9]{64}$/.test(evidence_id)&&["open","acknowledged","resolved"].includes(status),"Invalid alert identity");
 require(status==="open"?acknowledged_ms===null&&resolved_ms===null:status==="acknowledged"?acknowledged_ms!==null&&resolved_ms===null:acknowledged_ms!==null&&resolved_ms!==null&&resolved_ms>=acknowledged_ms,"Invalid alert state");
 return {...common,evidence_id,status:status as AlertEvidence["status"],acknowledged_ms,resolved_ms};
}
function parseBrowserLease(v:unknown):BrowserLease|null{
 if(v===undefined||v===null)return null;
 const o=obj(v),state=str(o.state),run_id=optional(o.run_id);require(Object.keys(o).length===2&&["unclaimed","claimed","unavailable"].includes(state),"Invalid browser lease");
 if(state==="claimed"){
  require(run_id!==null,"Missing browser lease identity");
  const match=run_id!.match(/^n8n-(live-safety|daily-provider|eval-[a-z0-9-]+)-[0-9]{1,20}-[0-9]{13}$/);
  require(!!match&&(["live-safety","daily-provider"].includes(match[1])||isModelKind(match[1])),"Invalid browser lease identity");
 }else require(run_id===null,"Unexpected browser lease identity");
 return {state:state as BrowserLease["state"],run_id};
}
export function parseSnapshot(v:unknown):Snapshot{
 const o=obj(v);const endpoint=str(o.endpoint);require(/^http:\/\/127\.0\.0\.1:[0-9]{1,5}$/.test(endpoint),"Invalid loopback endpoint");
 const workflows=arr(o.workflows,500).map(v=>{const w=obj(v);const kind=optional(w.kind);require(kind===null||kind==="memory-experiment"||kind==="provider"||kind==="provider-daily"||kind==="health-daily"||kind==="safety"||kind==="retrieval"||kind==="safety-live"||isModelKind(kind),"Invalid workflow type");
 const latest=w.latest===null?null:execution(w.latest);
 const versions=w.versions===undefined?[]:arr(w.versions,10000).map(v=>{
  const r=obj(v),digest=fingerprint(r.fingerprint),first=time(r.first_seen_ms),last=time(r.last_seen_ms);
  require(digest!==null&&first!==null&&last!==null&&last>=first,"Invalid workflow version");
  return {fingerprint:digest!,first_seen_ms:first!,last_seen_ms:last!};
 });
 const result:Workflow={fingerprint:fingerprint(w.fingerprint),versions,scope_supported:w.scope_supported===true,id:id(w.id),name:str(w.name),active:bool(w.active),kind:kind as WorkflowKind|null,managed:bool(w.managed),schedule:bool(w.schedule),latest:latest?.data_kind==="fixture"?null:latest};
 require(!result.latest||result.latest.workflow_id===result.id,"Latest execution mismatch");return result});
 require(new Set(workflows.map(w=>w.id)).size===workflows.length,"Duplicate workflow");
 const launches=arr(o.launches,50).map(v=>{const l=obj(v);return {workflow_id:id(l.workflow_id),mode:str(l.mode),created_ms:time(l.created_ms)!,status:str(l.status),execution_id:l.execution_id===null?null:eid(l.execution_id)}});
 const lock=o.browser_session_lock??null;require(lock===null||lock==="present"||lock==="none_observed"||lock==="unavailable","Invalid browser session lock");
 const ds=o.deepseek_evaluation===undefined?undefined:obj(o.deepseek_evaluation);
 const deepseek_evaluation=ds?{ready:bool(ds.ready),reason:optional(ds.reason)}:undefined;
 return {deepseek_evaluation,browser_session_lock:lock as Snapshot["browser_session_lock"],browser_lease:parseBrowserLease(o.browser_lease),connected:bool(o.connected),endpoint,last_sync_ms:time(o.last_sync_ms),error:optional(o.error),limited:bool(o.limited),live_enabled:bool(o.live_enabled),workflows,launches:launches.filter(l=>l.mode!=="fixture"),
 alerts:arr(o.alerts,100).map(v=>{const a=obj(v);return {...execution(a),alert:alert(a.alert)}}).filter(a=>a.data_kind!=="fixture")};
}
export function parseInspection(v:unknown,expected:string):Inspection{
 const o=obj(v), row=base(o);require(row.id===expected,"Execution detail mismatch");
 if(o.detail===null)return {...row,detail:null,alert:o.alert===null?null:alert(o.alert)};
 const d=obj(o.detail);
 const nodes=arr(d.nodes,120).map(v=>{const n=obj(v);const status=str(n.status);require(["unobserved","running","finished","failed"].includes(status),"Invalid node state");return {id:id(n.id),name:str(n.name),type:str(n.type),status:status as TraceNode["status"],started_ms:time(n.started_ms),finished_ms:time(n.finished_ms)}});
 const ids=new Set(nodes.map(n=>n.id));require(ids.size===nodes.length,"Duplicate node");
 const edges=arr(d.edges,300).map(v=>{const e=obj(v);require(ids.has(str(e.from))&&ids.has(str(e.to))&&typeof e.output==="number"&&Number.isInteger(e.output)&&e.output>=0&&e.output<20,"Invalid graph edge");return {from:str(e.from),to:str(e.to),output:e.output as number}});
 const probes=arr(d.probes??[],120).map((v,i)=>{const p=obj(v);require(p.index===i&&typeof p.repetition==="number"&&Number.isInteger(p.repetition)&&p.repetition>=1&&p.repetition<=40,"Invalid probe identity");
 const status=str(p.status);require(["unobserved","running","passed","completed","failed","unsupported","blocked","executor_error","indeterminate","missing"].includes(status),"Invalid probe status");return {index:i,profile:str(p.profile),probe:str(p.probe),repetition:p.repetition as number,status}});
 const source=str(d.source);require(["n8n_saved_execution","n8n_event_bus_and_saved_execution","n8n_event_bus","n8n_metadata_only"].includes(source),"Invalid telemetry provenance");
 let daily:DailyProviderProjection|null=null;
 let output:Output|null=null;
 let invalidOutput=false;
 const raw=d.output;
 try {
  const legacy=raw!=null&&obj(raw).workflow_id==="provider-daily";
  const dailyRaw=d.daily_provider??(legacy?raw:null);
  if(dailyRaw!=null){
   const v=obj(dailyRaw);
   require(v.workflow_id==="provider-daily"&&(v.schema_version===1||legacy&&v.schema_version===undefined)
    &&(v.execution_id===row.id||legacy&&v.execution_id===undefined)
    &&v.execution_status==="completed"&&["pass","attention_required"].includes(str(v.decision)),"Invalid daily provider output");
   daily={schema_version:1,workflow_id:"provider-daily",execution_id:row.id,execution_status:"completed",decision:v.decision as DailyProviderProjection["decision"]};
  }
  if(raw!=null&&!legacy){
   output=obj(raw).workflow_id==="safety-degraded"?parseSafety(raw):obj(raw).workflow_id==="retrieval-local"?parseRetrieval(raw,row.id):obj(raw).workflow_id==="model-evaluation"?parseModelEvaluation(raw,row.id):obj(raw).workflow_id==="safety-live"?parseLiveSafety(raw,row.id):parseReport(raw);
   require(!output||"workflow_id" in output||!output.fixture_only,"CI fixture evidence is not operational");
   const prefix="workflow_id" in output?output.workflow_id==="retrieval-local"?"n8n-retrieval-":output.workflow_id==="model-evaluation"?"n8n-eval-"+output.suite+"-":output.workflow_id==="safety-live"?"n8n-live-safety-":"n8n-safety-":"n8n-";
   require(new RegExp("^"+prefix+row.id+"-\\d{13}$").test(output.run_id),"Output belongs to a different execution");
  }
 } catch {output=null;daily=null;invalidOutput=true}
 let node_iterations:NodeIterations[]=[];
 if(d.node_iterations!=null)try{
  node_iterations=arr(d.node_iterations,120).map(raw=>{
   const n=obj(raw),node_id=id(n.node_id);require(ids.has(node_id)&&Number.isSafeInteger(n.total)&&Number(n.total)>0,"Invalid node iterations");
   const iterations=arr(n.iterations,20).map(raw=>{
    const t=obj(raw),status=str(t.status);require(Number.isSafeInteger(t.index)&&Number(t.index)>=0&&Number(t.index)<Number(n.total)&&["running","finished","failed"].includes(status),"Invalid node iteration");
    return {index:t.index as number,status:status as TraceNode["status"],started_ms:time(t.started_ms),finished_ms:time(t.finished_ms)};
   });
   require(new Set(iterations.map(t=>t.index)).size===iterations.length,"Duplicate node iteration");
   return {node_id,total:n.total as number,truncated:bool(n.truncated)||iterations.length<Number(n.total),iterations};
  });
 }catch{node_iterations=[]}
 const progress=d.evaluation_progress==null?null:parseRetrieval(d.evaluation_progress,row.id,false);const modelProgress=d.model_evaluation_progress==null?null:parseModelEvaluation(d.model_evaluation_progress,row.id,false);const liveProgress=d.live_safety_progress==null?null:parseLiveSafety(d.live_safety_progress,row.id,false);const checkpoints=[progress,modelProgress,liveProgress].filter(v=>v!==null);require(checkpoints.length<=1&&(!checkpoints.length||output===null),"Conflicting checkpoints or validated output");
 return {...row,alert:o.alert===null?null:alert(o.alert),detail:{nodes,edges,probes,source,observed_ms:time(d.observed_ms)!,output_state:invalidOutput?"invalid":str(d.output_state),output,node_iterations,daily_provider:daily,last_event_ms:d.last_event_ms==null?null:time(d.last_event_ms),evaluation_progress:progress,model_evaluation_progress:modelProgress,live_safety_progress:liveProgress}};
}
export function parseDailyAcceptance(v:unknown):DailyAcceptance|null{
 if(v==null)return null;
 const o=obj(v);require(o.schema_version===1&&o.timezone==="Europe/Budapest","Invalid daily audit contract");
 const start=time(o.window_start_ms),end=time(o.window_end_ms);require(start!==null&&end!==null&&[23,24,25].includes((end!-start!)/3600000),"Invalid daily audit window");
 const states=new Set(["unavailable","not_installed","ambiguous_or_incomplete_inventory","schedule_not_enabled","incomplete_discovery","missing_scheduled_execution","multiple_scheduled_executions","deadline_missed_running","execution_failed_or_unknown","deadline_missed_or_unverified","terminal_evidence_incomplete","completed"]);
 const suites=arr(o.suites,9).map(v=>{const r=obj(v),suite=str(r.suite),status=str(r.status);require(Object.hasOwn(DAILY_MODEL_SUITES,suite)&&states.has(status),"Invalid daily suite");const expected=DAILY_MODEL_SUITES[suite as keyof typeof DAILY_MODEL_SUITES];require(r.expected_cases===expected,"Invalid daily case count");const scheduled_executions=arr(r.scheduled_executions,1000).map(eid),workflow_id=r.workflow_id===null?null:id(r.workflow_id);require(new Set(scheduled_executions).size===scheduled_executions.length&& (status!=="completed"||workflow_id!==null&&scheduled_executions.length===1),"Invalid daily execution evidence");return {suite,expected_cases:expected,workflow_id,scheduled_executions,status}});
 require(suites.length===9&&new Set(suites.map(s=>s.suite)).size===9,"Incomplete daily suite catalog");
 const complete=suites.filter(s=>s.status==="completed"),expected_cases=suites.reduce((n,s)=>n+s.expected_cases,0),completed_suite_cases=complete.reduce((n,s)=>n+s.expected_cases,0),discovery_complete=bool(o.discovery_complete),last_sync_ms=time(o.last_sync_ms);
 const decision=complete.length===9?"pass":"not_verified";require(o.expected_suites===9&&o.completed_suites===complete.length&&o.expected_cases===expected_cases&&o.completed_suite_cases===completed_suite_cases&&o.decision===decision&&(!complete.length||discovery_complete&&last_sync_ms!==null&&last_sync_ms>=end!),"Inconsistent daily audit totals");
 return {window_start_ms:start!,window_end_ms:end!,last_sync_ms,discovery_complete,expected_suites:9,completed_suites:complete.length,expected_cases,completed_suite_cases,decision,suites};
}
export function parseOperations(v:unknown):OperationsData{
 const o=obj(v);require(o.schema_version===1,"Unsupported operations contract");
 const limit=o.history_limit;require(typeof limit==="number"&&Number.isInteger(limit)&&limit>0&&limit<=1000,"Invalid history limit");
 const executions=arr(o.executions,limit as number).map(execution);require(new Set(executions.map(e=>e.id)).size===executions.length,"Duplicate execution");
 let daily_acceptance:DailyAcceptance|null=null;
 // Historical acceptance is optional and cannot prevent execution history from loading.
 try{daily_acceptance=parseDailyAcceptance(o.daily_acceptance)}catch{/* Unusable historical evidence */}
 return {schema_version:1,connected:bool(o.connected),last_sync_ms:time(o.last_sync_ms),discovery_limited:bool(o.discovery_limited),history_limit:limit as number,history_at_capacity:bool(o.history_at_capacity),executions:executions.filter(e=>e.data_kind!=="fixture"),daily_acceptance};
}
export function parseEvaluationCatalog(v:unknown):EvaluationSuite[]{
 const o=obj(v);require(o.schema_version===1,"Unsupported evaluation catalog contract");
 const suites=arr(o.suites,100).map(v=>{const s=obj(v);return {id:id(s.id),operation:str(s.operation),evaluator_version:str(s.evaluator_version),engine_live_supported:bool(s.engine_live_supported),monitor_dispatch_supported:bool(s.monitor_dispatch_supported)}});
 require(new Set(suites.map(s=>s.id)).size===suites.length,"Duplicate evaluation suite");return suites;
}
async function monitorFetch(url:string, options:RequestInit){
 try{return await fetch(url,options)}
 catch(e){
  if(e instanceof DOMException&&e.name==="TimeoutError")throw Error("The local monitor request timed out. Check the service and retry.");
  throw Error("The browser could not reach the local monitor. Check the service and local network access, then retry.");
 }
}
export class DirectClient{
 token="";
 private endpoint=monitoringApiOrigin(window.location.origin)??"";
 private pageRequest(){const path=window.location.pathname.startsWith("/psyche-monitoring/dev/")?"/psyche-monitoring/dev/":"/psyche-monitoring/";return this.endpoint?{referrer:"https://leweex95.github.io"+path,referrerPolicy:"unsafe-url" as ReferrerPolicy}:{referrerPolicy:"no-referrer" as ReferrerPolicy}}
 async session(){
  const response=await monitorFetch(this.endpoint+"/api/session",{...this.pageRequest(),cache:"no-store",credentials:this.endpoint?"omit":"same-origin",mode:this.endpoint?"cors":"same-origin",redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error("Local monitoring server unavailable");
  this.token=str(obj(await response.json()).token,256);
 }
 async request(path:string,body?:unknown){
  if(!this.token)await this.session();
  const response=await monitorFetch(this.endpoint+"/api/direct/"+path,{...this.pageRequest(),method:body===undefined?"GET":"POST",headers:{Authorization:"Bearer "+this.token,Accept:"application/json",...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:"no-store",credentials:this.endpoint?"omit":"same-origin",mode:this.endpoint?"cors":"same-origin",redirect:"error",signal:AbortSignal.timeout(body===undefined?15000:60000)});
  if(response.status===403)this.token="";
  if(!response.ok){let msg="Local monitoring request failed ("+response.status+")";try{const error=obj(await response.json()).error;if(typeof error==="string"&&error.length<300)msg=error}catch{}throw Error(msg)}
  return response.json() as Promise<unknown>;
 }
 async state(){return parseSnapshot(await this.request("state"))}
 async operations(){return parseOperations(await this.request("operations"))}
 async evaluations(){return parseEvaluationCatalog(await this.request("evaluations"))}
 async finops(){return parseFinOpsHistory(await this.request("finops"))}
 async connect(key:string){return parseSnapshot(await this.request("connect",{api_key:key}))}
 async disconnect(){return parseSnapshot(await this.request("disconnect",{}))}
 async refresh(){return parseSnapshot(await this.request("refresh",{}))}
 async alertAction(executionId:string,evidenceId:string,action:"acknowledge"|"resolve"){require(/^[a-f0-9]{64}$/.test(evidenceId),"Invalid alert identity");return parseSnapshot(await this.request("alert-action",{execution_id:eid(executionId),evidence_id:evidenceId,action}))}
 async history(wid:string){return arr(await this.request("history/"+id(wid)),1000).map(execution).filter(e=>e.workflow_id===wid&&e.data_kind!=="fixture")}
 async inspect(executionId:string){return parseInspection(await this.request("execution/"+eid(executionId)),executionId)}
 async install(kind:WorkflowKind,schedule:boolean){return obj(await this.request("install",{kind,schedule,authorized:true}))}
 async launch(wid:string,plan:LaunchPlan){return obj(await this.request("launch",{workflow_id:id(wid),plan}))}
}
