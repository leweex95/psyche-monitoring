export type Comparison = {status:string; ahead_by:number; behind_by:number};
export type DeploymentRun = {id:number; status:string; conclusion:string|null; updated_at:string};
export type DeploymentJob = {name:string; status:string; conclusion:string|null};

// GitHub compares base...head. ahead_by counts commits reachable only from head.
export function comparisonCounts(base:string, head:string, comparison:Comparison|null) {
  if(base===head)return {ahead:0,behind:0};
  if(!comparison)return null;
  const {status,ahead_by:a,behind_by:b}=comparison;
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||b<0)return null;
  if((status==="ahead" && a>0 && b===0) ||
     (status==="behind" && a===0 && b>0) ||
     (status==="diverged" && a>0 && b>0))return {ahead:a,behind:b};
  return null;
}

const failures=new Set(["failure","timed_out","cancelled","action_required","startup_failure"]);
// A merged PR without opt-in is a successful workflow with no deployment.
// Ignore it when determining the result of the latest release attempt.
export function deploymentResult(run:DeploymentRun,jobs:DeploymentJob[]):"success"|"failure"|null {
  if(run.status!=="completed")return null;
  const relevant=jobs.filter(j=>["plan","production","development","assemble","deploy"].includes(j.name) && j.status==="completed");
  if(relevant.some(j=>failures.has(j.conclusion??"")))return "failure";
  if(relevant.some(j=>j.name==="deploy" && j.conclusion==="success") && run.conclusion==="success")return "success";
  return null;
}
