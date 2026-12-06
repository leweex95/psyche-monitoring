import type {WorkflowId,WorkflowObservation} from "./catalog";
import {WORKFLOWS,isSafety} from "./catalog";
export const timeLabel=(v:number|null)=>v===null?"Not recorded":new Date(v).toLocaleString();
const pretty=(s:string)=>s.replaceAll("_"," ");
function stateClass(s:string){return ["success","completed"].includes(s)?"pass":["failure","failed","cancelled","interrupted","incomplete"].includes(s)?"fail":["running","in_progress","queued","waiting","pending","loading"].includes(s)?"neutral":"unsupported"}
export function WorkflowCatalog({observations,selected,onSelect,onRefresh,last,local,authenticated,loading}:{observations:WorkflowObservation[];selected:WorkflowId;onSelect:(v:WorkflowId)=>void;onRefresh:()=>void;last:number|null;local:boolean;authenticated:boolean;loading:boolean}){
 return <section className="workflow-catalog" aria-label="Workflow catalog">
  <div className="catalog-heading"><div><div className="eyebrow">VERSIONED N8N WORKFLOWS</div><h2>Workflow inventory</h2></div><div className="catalog-refresh"><small className="muted">{local?"Local polling · 2 s":authenticated?"Authenticated refresh · 12 s":"Public refresh · 5 min"} · {last===null?"Not synchronized":new Date(last).toLocaleTimeString()}</small><button className="secondary" disabled={loading} onClick={onRefresh}>Refresh workflows</button></div></div>
  <div className="workflow-cards">{WORKFLOWS.map((w,index)=>{const entry=observations.find(o=>o.id===w.id);const status=entry?.status??"loading";const output=entry?.output;return <button key={w.id} className={"workflow-card "+(selected===w.id?"workflow-selected":"")} aria-pressed={selected===w.id} aria-label={"Select "+w.name+" workflow"} onClick={()=>onSelect(w.id)}>
   <div className="workflow-card-top"><div className="workflow-icon" aria-hidden="true">{index===0?<svg width="24" height="24" viewBox="0 0 24 24"><path d="M3 12h4l3-7 4 14 3-7h4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>:<svg width="24" height="24" viewBox="0 0 24 24"><path d="M12 3 4 6v5c0 5 3 8 8 10 5-2 8-5 8-10V6l-8-3Z M9 12l2 2 4-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}</div><span className={"status "+stateClass(status)}>{pretty(status)}</span></div>
   <div><div className="eyebrow">{w.category}</div><h3>{w.name}</h3><p className="muted small">{w.description}</p></div>
   <div className="workflow-facts"><span>Latest trigger</span><strong>{timeLabel(entry?.triggered_ms??null)}</strong><span>Latest output</span><strong>{output?(isSafety(output)?(output.decision==="pass"?"Invariants hold":"Attention required"):(output.fixture_only?"Fixture report":"Live provider report")):"No matching output"}</strong></div>
   {entry?.error&&<small className="muted">Last refresh failed; retained data may be stale.</small>}
   <div className="workflow-card-bottom"><code>{w.source}</code><span>{selected===w.id?"Selected":"Inspect workflow"} →</span></div>
  </button>})}</div>
 </section>;
}
export function LatestExecution({observation}:{observation:WorkflowObservation}){
 const output=observation.output;
 return <section className="panel latest-execution" aria-label="Latest workflow execution"><div className="panel-heading"><h2>Latest trigger & output</h2><p>Output is matched to the latest recorded trigger, never substituted with an older success.</p></div>
  <div className="latest-grid"><div><span className="eyebrow">Trigger</span><strong>{timeLabel(observation.triggered_ms)}</strong><small className="muted">{observation.trigger??"No observed trigger"}</small></div><div><span className="eyebrow">Execution</span><strong>{pretty(observation.status)}</strong><small className="muted">{observation.run_id??"No run observed"}</small>{observation.run_url&&<a className="text-button small" href={observation.run_url} target="_blank" rel="noreferrer">Open actual GitHub run ↗</a>}</div><div><span className="eyebrow">Output</span><strong>{output?pretty(output.decision):"Not available"}</strong><small className="muted">{output?(isSafety(output)?"Controlled fault evaluation":output.fixture_only?"Actual fixture execution; simulated provider outcomes":"Live provider measurements"):"No validated report for this trigger"}</small></div></div>
  {observation.error&&<p role="alert" className="message error">{observation.error}. Displayed observation may be stale.</p>}
  {output&&<details><summary>Inspect actual output JSON</summary><pre className="output-json">{JSON.stringify(output,null,2)}</pre></details>}
 </section>;
}
