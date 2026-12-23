import {CloseButton} from "./CloseButton";
import {useEffect,useRef,useState} from "react";
import type {WorkflowControlRow} from "./workflowControl";
import {money} from "./budget";
import {providerBreakdown,type FinOpsRun} from "./finops";

export function WorkflowInspectorDrawer({row,endpoint,costRuns,onClose,onHistory}:{row:WorkflowControlRow;endpoint:string;costRuns:FinOpsRun[];onClose:()=>void;onHistory:()=>void}){
 const providers=providerBreakdown(costRuns);
 const dialog=useRef<HTMLDialogElement>(null);
 const [copyState,setCopyState]=useState("");
 const [details,setDetails]=useState(false);
 const technical=useRef<HTMLElement>(null);
 useEffect(()=>{if(details)technical.current?.scrollIntoView({block:"nearest"})},[details]);
 useEffect(()=>{const el=dialog.current;if(!el)return;el.showModal();return()=>el.close()},[]);
 async function copy(value:string){try{await navigator.clipboard.writeText(value);setCopyState("Copied")}catch{setCopyState("Clipboard unavailable")}}
 return <dialog ref={dialog} className="control-drawer" aria-label={"Workflow inspector: "+row.name} onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div className="drawer-heading"><div><span className="eyebrow">Workflow inspector</span><h2>{row.displayName}</h2><p className="muted small">{row.purpose}</p></div><CloseButton onClick={onClose}/></div>
  <div className="drawer-body">
   <section><h3>Schedule</h3><dl className="facts"><dt>Scheduled</dt><dd>{row.schedule.enabled?"Yes":"No"}</dd><dt>Next run</dt><dd>{row.schedule.nextRunAt?new Date(row.schedule.nextRunAt).toLocaleString():"Unavailable"}</dd></dl></section>
   <section><h3>Cost breakdown</h3><span className="control-outcome no_data">{row.cost.source}</span><dl className="facts"><dt>Last run</dt><dd>{money(row.cost.lastRunUsd)}</dd><dt>Selected window</dt><dd>{money(row.cost.windowUsd)}</dd><dt>Attribution</dt><dd>{row.cost.source==="unavailable"?"Unattributed":"Estimated from local FinOps evidence"}</dd></dl>{providers.length>0&&<ul className="drawer-runs">{providers.map(p=><li key={JSON.stringify([p.provider,p.requested_model,p.served_model,p.evidence_kind])}><strong>{p.provider}</strong><small>Requested: {p.requested_model??"Unavailable"} · Served: {p.served_model??"Unavailable"}</small><small>{money(p.estimated)} · {p.priced}/{p.attempts} priced</small></li>)}</ul>}<p className="muted small">Known estimates only. Billing and unpriced attempts may be unavailable.</p></section>
   <section><h3>Run history</h3>{row.health.recent.length?<ol className="drawer-runs">{row.health.recent.map(r=><li key={r.id}><div><strong>#{r.id}</strong> <span className={"control-outcome "+r.outcome}>{r.outcome==="no_data"?"No data":r.outcome}</span></div><small>{r.startedAt?new Date(r.startedAt).toLocaleString():"Time unavailable"} · {r.durationMs===null?"Duration unavailable":(r.durationMs/1000).toFixed(1)+" s"}</small><small>Output {r.outputAvailable?"available":"unavailable"} · Cost {money(r.costUsd)}{r.error?" · "+r.error:""}</small><a href={endpoint+"/workflow/"+encodeURIComponent(row.id)+"/executions/"+encodeURIComponent(r.id)} target="_blank" rel="noreferrer">Open execution ↗</a></li>)}</ol>:<p className="muted">No observed executions.</p>}</section>
   {row.hygieneFlag&&<section><h3>Related workflows</h3><p>{row.hygieneFlag}</p></section>}
  {details&&<section ref={technical} className="drawer-technical" aria-label="Technical details"><h3>Technical details</h3><dl className="facts"><dt>n8n name</dt><dd>{row.name}</dd><dt>Workflow ID</dt><dd>{row.id}</dd><dt>Definition hash</dt><dd className="ops-hash">{row.definitionHash??"Unavailable"}</dd><dt>Trigger</dt><dd>{row.schedule.triggerKind}</dd><dt>Cost source</dt><dd>{row.cost.source}</dd><dt>Window cost</dt><dd>{money(row.cost.windowUsd)}</dd></dl><div className="actions"><button className="secondary" onClick={()=>void copy(row.name)}>Copy n8n name</button><button className="secondary" onClick={()=>void copy(row.id)}>Copy ID</button></div><p role="status" className="muted small">{copyState}</p></section>}
  </div>
  <div className="drawer-footer"><button className="secondary" onClick={onHistory}>Execution history</button><a className="secondary" href={endpoint+"/workflow/"+encodeURIComponent(row.id)} target="_blank" rel="noreferrer">Open in n8n ↗</a><button className="primary" aria-expanded={details} onClick={()=>setDetails(!details)}>{details?"Hide technical details":"View workflow details"}</button></div>
 </dialog>;
}
