import type {ModelEvaluation} from "./modelEvaluation";

export const sections = ["Product Overview","Model Evaluation","Unit Economics","Operations"] as const;
export type Section = typeof sections[number];
export type GateState = "pass"|"hold"|"unknown";
export type Gate = {label:string; state:GateState; detail:string};

// Proposed product policy. Only complete, measured evidence can satisfy a gate.
export function qualityGate(report:ModelEvaluation):Gate {
 const metric=report.metrics.find(m=>m.name==="semantic_claim_support");
 const label="Independent claim support";
 if(report.execution_status!=="completed"||report.source.dirty||!metric||metric.evidence_class!=="human_review"||metric.status!=="measured"||
    metric.value===null||metric.unit!=="ratio"||metric.denominator===null||metric.denominator<=0||
    metric.observations===null||metric.expected_observations===null||
    metric.observations!==metric.expected_observations||metric.missing_observations!==0)
  return {label,state:"unknown",detail:"Complete independent semantic review required. Target ≥ 95%."};
 return {label,state:metric.value>=0.95?"pass":"hold",detail:(metric.value*100).toFixed(1)+"% reviewed support · target ≥ 95%."};
}

export function evidenceIsFresh(start:number|null,now:number):boolean {
 return start!==null&&start<=now&&now-start<=24*60*60*1000;
}

export function releaseDecision(gates:Gate[]):"Hold"|"Eligible for review" {
 return gates.length>0&&gates.every(g=>g.state==="pass")?"Eligible for review":"Hold";
}

export function costPerSuccess(cost:number|null,successes:number|null,complete:boolean):number|null {
 return complete&&cost!==null&&Number.isFinite(cost)&&cost>=0&&successes!==null&&
  Number.isSafeInteger(successes)&&successes>0?cost/successes:null;
}

// Prompt changes are the experiment variable. Other evaluation contracts must match.
export function comparableCandidates(a:ModelEvaluation,b:ModelEvaluation):boolean {
 const fields=["suite","dataset_sha256","runner_sha256","evaluator_version","case_count","provider",
  "output_control","output_token_target","max_case_attempts","max_run_attempts","model_sha256"] as const;
 return [a,b].every(r=>r.execution_status==="completed"&&r.decision==="measured"&&!r.source.dirty&&
  r.counts.completed===r.case_count&&r.browser_cost.failed_invocations===0&&r.browser_cost.indeterminate_invocations===0)&&
  fields.every(k=>a[k]===b[k])&&a.historical_review?.packet_sha256===b.historical_review?.packet_sha256;
}

export function candidateDelta(a:ModelEvaluation,b:ModelEvaluation,name:string):number|null {
 if(!comparableCandidates(a,b))return null;
 const x=a.metrics.find(m=>m.name===name),y=b.metrics.find(m=>m.name===name);
 if(!x||!y||x.value===null||y.value===null||x.unit!==y.unit||x.evidence_class!==y.evidence_class||
  x.aggregation!==y.aggregation||x.status!=="measured"||y.status!=="measured"||
  x.observations===null||y.observations===null||x.observations!==x.expected_observations||
  y.observations!==y.expected_observations||x.missing_observations!==0||y.missing_observations!==0||
  x.observations!==y.observations)return null;
 return x.value-y.value;
}
