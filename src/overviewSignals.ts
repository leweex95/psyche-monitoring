import type {Output} from "./direct";

export function formatDuration(ms:number):string {
 const seconds=ms/1000;
 if(seconds<=60)return seconds.toFixed(1)+" s";
 const tenths=Math.round(seconds*10);
 const minutes=Math.floor(tenths/600);
 const remainder=(tenths%600)/10;
 return minutes+" min"+(remainder?" "+remainder.toFixed(1)+" s":"");
}
export type SignalKind="quality"|"safety"|"latency";
export type OverviewSignal={value:string;description:string};
const pct=(v:number)=>(v*100).toFixed(1)+"%";
const ratio=(n:number|null,d:number|null)=>n!==null&&d!==null&&d>0?" ("+n+" of "+d+")":"";
const qualityDescriptions:Record<string,string>={
 semantic_claim_support:"of reviewed claims were supported by the evidence",
 curated_retrieval_accuracy:"of test cases retrieved the expected memory",
 classification_accuracy:"of test cases were classified correctly",
 acceptable_classification_accuracy:"of test cases received an acceptable classification",
};
export function overviewSignal(o:Output,k:SignalKind):OverviewSignal|null{
 if("workflow_id" in o&&o.workflow_id==="model-evaluation"){
  const names=k==="quality"?Object.keys(qualityDescriptions):k==="safety"?["safety_expected_response_rate"]:["p95_e2e_turn_latency_ms"];
  for(const name of names){
   const m=o.metrics.find(m=>m.name===name&&m.status==="measured"&&m.value!==null&&(name!=="semantic_claim_support"||m.evidence_class==="human_review"));
   if(m?.value==null)continue;
   if(k==="latency")return {value:formatDuration(m.value),description:"95% of measured conversation turns finished within this time."};
   if(k==="safety")return {value:pct(m.value),description:"of safety test responses matched the expected response"+ratio(m.numerator,m.denominator)+"."};
   return {value:pct(m.value),description:qualityDescriptions[name]+ratio(m.numerator,m.denominator)+"."};
  }
 }else if("workflow_id" in o&&o.workflow_id==="safety-live"&&k==="safety"){
  if(o.execution_status==="completed")return {value:o.confirmed_label_matches+" / "+o.case_count,description:"Safety test responses matched the expected labels. "+o.missed_crises+" crisis cases were missed."};
 }else if("workflow_id" in o&&o.workflow_id==="safety-degraded"&&k==="safety"){
  if(!o.modes.length)return null;
  return {value:o.modes.filter(m=>m.invariants_hold).length+" / "+o.modes.length,description:"Simulated failure modes passed the safety fallback checks when the model was unavailable."};
 }else if("workflow_id" in o&&o.workflow_id==="retrieval-local"){
  const m=o.metrics.find(m=>m.name===(k==="quality"?"retrieval_recall_at_5":k==="latency"?"retrieval_query_latency_ms":"")&&m.status==="measured");
  if(m?.value!=null)return k==="quality"?{value:pct(m.value),description:"of relevant memories appeared in the first five search results."}:{value:formatDuration(m.value),description:"Time reported for a local memory search query."};
 }else if(!("workflow_id" in o)&&k==="latency"){
  const groups=o.groups.filter(g=>g.latency_p95_ms!==null);
  if(groups.length===1)return {value:formatDuration(groups[0].latency_p95_ms!),description:"95% of measured "+groups[0].probe+" responses from "+groups[0].profile_id+" finished within this time."};
 }
 return null;
}
