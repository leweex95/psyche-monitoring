import type {Execution,Workflow} from "./direct";
import {executionOutcome} from "./workflowControl.ts";

export type Outcome="success"|"failed"|"unobserved";
export type WorkflowDay={workflow:Workflow;execution:Execution|null;outcome:Outcome};
export type OutcomeDay={day:string;workflows:WorkflowDay[];counts:Record<Outcome,number>};
export function outcomeOf(e:Execution|null):Outcome{
 if(!e)return "unobserved";
 const result=executionOutcome(e);
 return result==="success"?"success":result==="failed"||result==="attention"?"failed":"unobserved";
}
export const withinWindow=(t:number|null,start:number,now:number)=>t!==null&&t>=start&&t<=now;

// Each inventoried workflow contributes once per UTC day, using its latest observed execution.
export function outcomeDays(workflows:Workflow[],executions:Execution[],start:number,now:number):OutcomeDay[]{
 const dayMs=86400000,first=Math.floor(start/dayMs)*dayMs,last=Math.floor(now/dayMs)*dayMs;
 const latest=new Map<string,Execution>();
 const ids=new Set(workflows.map(w=>w.id));
 for(const e of executions){
  if(!ids.has(e.workflow_id)||!withinWindow(e.started_ms,start,now))continue;
  const key=Math.floor(e.started_ms!/dayMs)*dayMs+"|"+e.workflow_id,old=latest.get(key);
  if(!old||e.started_ms!>old.started_ms!||(e.started_ms===old.started_ms&&BigInt(e.id)>BigInt(old.id)))latest.set(key,e);
 }
 const days:OutcomeDay[]=[];
 for(let day=first;day<=last;day+=dayMs){
  const rows=workflows.map(workflow=>{
   const execution=latest.get(day+"|"+workflow.id)??null;
   return {workflow,execution,outcome:outcomeOf(execution)};
  });
  const counts={success:0,failed:0,unobserved:0};
  rows.forEach(r=>counts[r.outcome]++);
  days.push({day:new Date(day).toISOString().slice(0,10),workflows:rows,counts});
 }
 return days;
}
