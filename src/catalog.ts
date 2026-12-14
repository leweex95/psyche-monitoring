import {parseReport,type Report} from "./report";
import {parseSafety,type SafetyReport} from "./safety";
import {latestDispatch,latestSafetyOutput,fetchHistory,reportForRun,runUrl} from "./remote";
import {localCatalog} from "./local";
export const WORKFLOWS=[{id:"provider-reliability",name:"Provider reliability",category:"LLM infrastructure",description:"Generation, streaming and structured-output capabilities.",source:"provider_reliability.json",workflow:"monitoring-fixture.yml"},{id:"safety-degraded",name:"Safety degraded-mode",category:"Safety & resilience",description:"Production fallback behavior under six controlled provider failures.",source:"safety_degraded.json",workflow:"monitoring-safety.yml"}] as const;
export type WorkflowId=typeof WORKFLOWS[number]["id"];
export type Output=Report|SafetyReport;
export interface WorkflowObservation {id:WorkflowId;run_id:string|null;triggered_ms:number|null;trigger:string|null;status:string;output:Output|null;run_url:string|null;error?:string}
export const emptyObservation=(id:WorkflowId,status="loading"):WorkflowObservation=>({id,run_id:null,triggered_ms:null,trigger:null,status,output:null,run_url:null});
export const isSafety=(o:Output):o is SafetyReport=>"workflow_id" in o&&o.workflow_id==="safety-degraded";
export async function readLocalCatalog(token:string):Promise<WorkflowObservation[]>{
 const raw=await localCatalog(token);
 if(!Array.isArray(raw)||raw.length!==2)throw Error("Workflow catalog requires updated Psyche backend");
 return WORKFLOWS.map(w=>{
  const v=raw.find(x=>x&&x.id===w.id) as WorkflowObservation|undefined;
  if(!v||!(v.run_id===null||typeof v.run_id==="string"&&/^n8n-[A-Za-z0-9_.-]{1,95}$/.test(v.run_id))||!(v.triggered_ms===null||Number.isSafeInteger(v.triggered_ms)&&v.triggered_ms>0&&v.triggered_ms<8.64e15)||!(v.trigger===null||v.trigger==="local operator")||!["running","completed","incomplete","failed","interrupted","output_only","never_observed"].includes(v.status))throw Error("Invalid workflow catalog entry");
  const output=v.output===null?null:w.id==="safety-degraded"?parseSafety(v.output):parseReport(v.output);
  if(output&&output.run_id!==v.run_id)throw Error("Workflow output correlation mismatch");
  return {id:w.id,run_id:v.run_id,triggered_ms:v.triggered_ms,trigger:v.trigger,status:v.status,output,run_url:null};
 });
}
export async function readPublicObservation(id:WorkflowId,token=""):Promise<WorkflowObservation>{
 const latest=await latestDispatch(id,token);
 if(!latest)return emptyObservation(id,"never_observed");
 let output:Output|null=null;
 if(latest.status==="completed"){
  if(id==="provider-reliability")output=reportForRun(await fetchHistory(),latest)??null;
  else {const report=await latestSafetyOutput();if(report?.run_id.startsWith("n8n-safety-gh-"+latest.id+"-"+latest.run_attempt+"-"))output=report}
 }
 return {id,run_id:output?.run_id??"GitHub "+latest.id+" / attempt "+latest.run_attempt,triggered_ms:latest.triggered_ms,trigger:"GitHub workflow dispatch",status:latest.status==="completed"?(latest.conclusion??"completed"):latest.status,output,run_url:runUrl(latest.id)};
}
