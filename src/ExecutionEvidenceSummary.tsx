import type {Execution,Inspection,Workflow} from "./direct";
import {evaluationOutcome,executionDuration} from "./operations";

export function ExecutionEvidenceSummary({row,inspection,workflow}:{row:Execution;inspection:Inspection|null;workflow:Workflow}){
 const detail=inspection?.detail;
 const failed=[...(detail?.nodes??[])].filter(n=>n.status==="failed")
  .sort((a,b)=>(b.finished_ms??b.started_ms??0)-(a.finished_ms??a.started_ms??0))[0];
 const output=detail?.output??detail?.model_evaluation_progress;
 const model=output&&"workflow_id" in output&&output.workflow_id==="model-evaluation"?output:null;
 const incomplete=model?.execution_status==="incomplete"||row.decision==="inconclusive";
 const stamp=(n:number|null)=>n===null?"Unavailable":new Date(n).toLocaleString();
 const available=!!detail&&(detail.output!==null||!!detail.daily_provider);
 return <>
  {([ "error","crashed","canceled"].includes(row.status)||incomplete||failed)&&<section className="panel" aria-label="Failure and incomplete evidence">
   <h2>Failure and incomplete evidence</h2>
   <p>{failed?"Last observed failed node: "+failed.name: "No failed node was observed."}</p>
   {incomplete&&<p>Evaluation incomplete or inconclusive. {model&&model.counts.completed+" / "+model.case_count+" cases completed."}</p>}
   {!available&&<p className="muted small">Validated output unavailable.</p>}
  </section>}
  <section className="panel"><h2>Evidence availability</h2>
   <dl className="facts"><dt>Runtime metadata</dt><dd>Available</dd>
    <dt>Node evidence</dt><dd>{detail?.nodes.some(n=>n.status!=="unobserved")?"Observed":"Not observed"}</dd>
    <dt>Native events</dt><dd>{detail?.source.includes("event_bus")?"Observed":"Unavailable"}</dd>
    <dt>Validated output</dt><dd>{available?"Available":"Unavailable"}</dd>
    <dt>Definition fingerprint</dt><dd>{row.workflow_fingerprint?"Available":"Unavailable"}</dd>
   </dl>
   {detail?.daily_provider&&<p>Daily provider outcome: <strong>{detail.daily_provider.decision.replaceAll("_"," ")}</strong></p>}
   {detail?.output_state==="invalid"&&<p className="direct-notice">Output could not be validated. Runtime metadata remains available.</p>}
   <details><summary>Technical metadata</summary><dl className="facts">
    <dt>Workflow name</dt><dd>{workflow.name}</dd><dt>Workflow ID</dt><dd>{row.workflow_id}</dd>
    <dt>Kind</dt><dd>{workflow.kind??"Unrecognized"}</dd><dt>Execution ID</dt><dd>{row.id}</dd>
    <dt>Definition fingerprint</dt><dd>{row.workflow_fingerprint??"Unavailable"}</dd>
    <dt>Evaluation outcome</dt><dd>{row.decision??"Unavailable"} · {evaluationOutcome(row)}</dd>
    <dt>Duration</dt><dd>{executionDuration(row)}</dd><dt>Started</dt><dd>{stamp(row.started_ms)}</dd>
    <dt>Finished</dt><dd>{stamp(row.stopped_ms)}</dd><dt>Source</dt><dd>{detail?.source??"Unavailable"}</dd>
   </dl></details>
  </section>
 </>;
}
