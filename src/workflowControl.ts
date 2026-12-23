import type {Workflow,Execution} from "./direct";
import type {FinOpsHistory,FinOpsRun} from "./finops";
import {workflowLabel,type Category} from "./workflowCatalog.ts";

export type Outcome="success"|"failed"|"no_data"|"inconclusive"|"attention";
export type Suite="safety"|"eval"|"retrieval"|"reliability"|"other";
export type TriggerKind="schedule"|"webhook"|"manual"|"none";
export interface ControlRun {
 id:string; outcome:Outcome; status:string; startedAt:number|null; durationMs:number|null;
 outputAvailable:boolean; error:string|null; costUsd:number|null; source:"telemetry"|"estimated"|"unavailable";
}
export interface WorkflowControlRow {
 id:string; kind:Workflow["kind"]; definitionHash:string|null; name:string; published:boolean; readOnly:boolean; suite:Suite;
 displayName:string; purpose:string; category:Category;
 schedule:{enabled:boolean;expr?:string;nextRunAt?:number;lastRunAt?:number;triggerKind:TriggerKind};
 health:{latest:Outcome;recent:ControlRun[];successCount:number;failedCount:number};
 cost:{lastRunUsd:number|null;windowUsd:number|null;source:"telemetry"|"estimated"|"unavailable";deltaUsd:number|null};
 hygieneFlag?:string;
}
export function outcome(status:string):Outcome {
 return status==="success"?"success":["error","crashed","canceled","failed"].includes(status)?"failed":"no_data";
}
export function executionOutcome(e:Execution):Outcome {
 const transport=outcome(e.status);
 if(transport!=="success")return transport;
 if(!e.output_available||!e.decision)return "no_data";
 if(e.decision==="pass"||e.decision==="measured")return "success";
 if(e.decision==="inconclusive")return "inconclusive";
 if(e.decision==="attention_required"||e.decision==="attention")return "attention";
 return "no_data";
}
function suiteFor(w:Workflow):Suite {
 if(w.kind==="safety"||w.kind==="safety-live")return "safety";
 if(w.kind==="retrieval")return "retrieval";
 if(w.kind==="provider"||w.kind==="provider-daily")return "reliability";
 if(w.kind?.startsWith("eval-"))return "eval";
 return "other";
}
function triggerFor(w:Workflow):TriggerKind {
 if(w.schedule)return "schedule";
 const trigger=w.latest?.trigger;
 return trigger==="webhook"?"webhook":trigger==="manual"||trigger==="cli"?"manual":"none";
}
function hygiene(w:Workflow,workflows:Workflow[]):string|undefined {
 const pairs=[
  {kinds:["eval-conversation","eval-conversation-r1"],difference:"One checks general conversation quality; the other focuses on exploration state."},
  {kinds:["eval-extraction-4vd","eval-extraction-4vr"],difference:"These use the baseline and held-out extraction datasets respectively."},
  {kinds:["eval-longitudinal","eval-longitudinal-r4"],difference:"One checks memory lifecycle behavior; the other checks retrieval and prompt coverage."},
 ];
 for(const {kinds:pair,difference} of pairs)if(w.kind&&pair.includes(w.kind)){
  const peer=workflows.find(x=>x.id!==w.id&&x.kind&&x.kind!==w.kind&&pair.includes(x.kind));
  if(peer)return "Related to "+workflowLabel(peer).name+". "+difference;
 }
 if(w.name.toLowerCase()==="my workflow")return "This workflow has a default name. Its purpose has not been identified.";
 return undefined;
}
function asRun(e:Execution,c:FinOpsRun|undefined):ControlRun {
 const cost=c?.data_kind==="live"?c.estimated_cost_usd:null;
 return {id:e.id,outcome:executionOutcome(e),status:e.status,startedAt:e.started_ms,
  durationMs:e.started_ms!==null&&e.stopped_ms!==null&&e.stopped_ms>=e.started_ms?e.stopped_ms-e.started_ms:null,
  outputAvailable:e.output_available,error:["error","crashed","canceled"].includes(e.status)?e.status:null,
  costUsd:cost,source:cost===null?"unavailable":"estimated"};
}
// All joins use exact workflow and execution IDs. Missing evidence remains unknown.
export function buildWorkflowControlRows(workflows:Workflow[],executions:Execution[],finops:FinOpsHistory|null,now=Date.now(),windowMs=7*86400000):WorkflowControlRow[] {
 const costs=new Map((finops?.runs??[]).map(r=>[r.workflow_id+"/"+r.id,r]));
 const byWorkflow=new Map<string,Execution[]>();
 for(const e of [...executions,...workflows.flatMap(w=>w.latest?[w.latest]:[])]){
  if(e.data_kind==="fixture")continue;
  const list=byWorkflow.get(e.workflow_id)??[];
  if(!list.some(r=>r.id===e.id))list.push(e);
  byWorkflow.set(e.workflow_id,list);
 }
 return workflows.map((w):WorkflowControlRow=>{
  const all=(byWorkflow.get(w.id)??[]).sort((a,b)=>(b.started_ms??-1)-(a.started_ms??-1)||Number(BigInt(b.id)-BigInt(a.id)));
  // Latest metadata identifies the latest observed execution even when its timestamp is absent.
  if(w.latest){const i=all.findIndex(e=>e.id===w.latest!.id);if(i>0)all.unshift(...all.splice(i,1));}
  const runs=all.map(e=>asRun(e,costs.get(w.id+"/"+e.id)));
  const recent=runs.slice(0,20);
  const priced=(finops?.runs??[]).filter(r=>r.workflow_id===w.id&&r.data_kind==="live"&&r.estimated_cost_usd!==null&&r.started_ms!==null&&r.started_ms>=now-windowMs&&r.started_ms<=now);
  const previous=runs[1]?.costUsd??null,last=runs[0]?.costUsd??null;
  const windowUsd=priced.length?priced.reduce((n,r)=>n+r.estimated_cost_usd!,0):null;
  const label=workflowLabel(w);
  return {id:w.id,kind:w.kind,definitionHash:w.fingerprint??null,name:w.name,displayName:label.name,purpose:label.purpose,category:label.category,published:w.active,readOnly:!w.managed,suite:suiteFor(w),
   schedule:{enabled:w.active&&w.schedule,triggerKind:triggerFor(w),...(runs[0]?.startedAt!=null?{lastRunAt:runs[0].startedAt}:{})},
   health:{latest:runs[0]?.outcome??"no_data",recent,successCount:recent.filter(r=>r.outcome==="success").length,failedCount:recent.filter(r=>r.outcome==="failed").length},
   cost:{lastRunUsd:last,windowUsd,source:windowUsd!==null||last!==null?"estimated":"unavailable",deltaUsd:last!==null&&previous!==null?last-previous:null},
   hygieneFlag:hygiene(w,workflows)};
 }).sort((a,b)=>({failed:0,attention:1,inconclusive:2,no_data:3,success:4}[a.health.latest]-{failed:0,attention:1,inconclusive:2,no_data:3,success:4}[b.health.latest])||Number(b.published)-Number(a.published)||Number(a.readOnly)-Number(b.readOnly)||a.name.localeCompare(b.name));
}
export function countOutcomes(executions:Execution[],now:number,windowMs:number){
 const counts={success:0,failed:0,no_data:0,inconclusive:0,attention:0};
 for(const e of executions)if(e.data_kind!=="fixture"&&e.started_ms!==null&&e.started_ms>=now-windowMs&&e.started_ms<=now)counts[executionOutcome(e)]++;
 return counts;
}
