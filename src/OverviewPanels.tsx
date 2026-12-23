import {CloseButton} from "./CloseButton";
import {useEffect,useState} from "react";
import type {Alert,DirectClient,Execution,OperationsData,Snapshot} from "./direct";
import {n8nEditorOrigin} from "./origin";
import {outcomeDays,withinWindow,type Outcome} from "./overviewData";

const names:Record<Outcome,string>={success:"Succeeded",failed:"Failed / attention",unobserved:"Incomplete / no run observed"};
const date=(t:number|null)=>t===null?"Time unavailable":new Date(t).toLocaleString();
const link=(origin:string,wid:string,eid?:string)=>origin+"/workflow/"+encodeURIComponent(wid)+(eid?"/executions/"+encodeURIComponent(eid):"");

export function OutcomeChart({snapshot,ops,start,now}:{snapshot:Snapshot;ops:OperationsData;start:number;now:number}){
 const [selected,setSelected]=useState<{day:string;outcome:Outcome}|null>(null);
 const days=outcomeDays(snapshot.workflows,ops.executions,start,now);
 const origin=n8nEditorOrigin(snapshot.endpoint);
 const chosen=days.find(d=>d.day===selected?.day);
 const matching=chosen?.workflows.filter(r=>r.outcome===selected?.outcome)??[];
 return <section className="panel"><h2>Workflow outcomes</h2>
  <p className="muted small">Each inventoried workflow counts once per UTC day, using its latest observed run in the selected window. Green requires a validated pass or measured decision. Red includes failed or attention results. Grey includes incomplete, inconclusive and unobserved runs.</p>
  {ops.discovery_limited||ops.history_at_capacity?<p className="direct-notice">Discovery or history is limited. Missing runs may fall outside retained observations.</p>:null}
  {!snapshot.workflows.length?<p className="muted">No workflows discovered.</p>:<>
   <div className="ops-legend">{(Object.keys(names) as Outcome[]).map(k=><span key={k}><i className={"legend-dot "+k}/>{names[k]}</span>)}</div>
   <div className="ops-daily outcome-days">{days.map(d=><div key={d.day}><span>{d.day}</span><div className="ops-distribution">
    {(Object.keys(names) as Outcome[]).map(k=>d.counts[k]>0&&<button key={k} className={"outcome-segment "+k} style={{width:100*d.counts[k]/d.workflows.length+"%"}} aria-label={d.day+" · "+names[k]+" · "+d.counts[k]} aria-pressed={selected?.day===d.day&&selected.outcome===k} title={names[k]+": "+d.counts[k]} onClick={()=>setSelected(selected?.day===d.day&&selected.outcome===k?null:{day:d.day,outcome:k})}/>)}
   </div><span>{d.workflows.length}</span></div>)}</div>
   {selected&&chosen&&<div className="outcome-details"><div className="trace-title"><h3>{selected.day} · {names[selected.outcome]}</h3><CloseButton label="Close selection" onClick={()=>setSelected(null)}/></div>
    {matching.length?<ul>{matching.map(({workflow:w,execution:e})=><li key={w.id}><span>{w.name} <small>· {e?(e.status+" · "+(e.decision??"No validated decision")):"No run observed"}</small></span><a href={link(origin,w.id,e?.id)} target="_blank" rel="noreferrer">{e?"Execution #"+e.id:"Workflow "+w.id} ↗</a></li>)}</ul>:<p className="muted">No matching workflows in the latest observation.</p>}
   </div>}
  </>}
 </section>;
}

function Finding({alert:a,snapshot,client}:{alert:Alert;snapshot:Snapshot;client:DirectClient}){
 const [expanded,setExpanded]=useState(false),[history,setHistory]=useState<Execution[]|null>(null),[error,setError]=useState(false);
 const origin=n8nEditorOrigin(snapshot.endpoint),w=snapshot.workflows.find(w=>w.id===a.workflow_id);
 useEffect(()=>{
  let stopped=false;setHistory(null);setError(false);
  if(expanded)client.history(a.workflow_id).then(h=>{if(!stopped)setHistory(h.sort((x,y)=>(y.started_ms??0)-(x.started_ms??0)))}).catch(()=>{if(!stopped)setError(true)});
  return()=>{stopped=true};
 },[expanded,client,a.workflow_id]);
 return <article className="finding"><div className="trace-title"><div><strong>{a.alert.kind.replaceAll("_"," ")}</strong><small>{w?.name??a.workflow_id} · <time dateTime={a.started_ms===null?undefined:new Date(a.started_ms).toISOString()}>{date(a.started_ms)}</time></small></div>
  {expanded?<CloseButton label="Close inspection" onClick={()=>setExpanded(false)}/>:<button className="text-button" aria-expanded={false} onClick={()=>setExpanded(true)}>Inspect</button>}</div>
  <p>{a.alert.message}</p>
  {expanded&&<div className="finding-history"><a href={link(origin,a.workflow_id,a.id)} target="_blank" rel="noreferrer">Open alert execution #{a.id} in n8n ↗</a>
   <h3>Past runs of this workflow</h3><p className="muted small">Retained n8n executions for this workflow. Other runs may have different outcomes.</p>
   {error?<p role="status">Run history unavailable.</p>:history===null?<p>Loading runs…</p>:history.length?<ul>{history.map(e=><li key={e.id}><a href={link(origin,e.workflow_id,e.id)} target="_blank" rel="noreferrer">#{e.id} ↗</a> · {e.status} · {date(e.started_ms)}</li>)}</ul>:<p>No retained runs observed.</p>}
  </div>}
 </article>;
}

export function Findings({snapshot,client,connected,onIncidents}:{snapshot:Snapshot|null;client:DirectClient;connected:boolean;onIncidents:()=>void}){
 const [hours,setHours]=useState(24);
 const now=Date.now();
 const alerts=connected?(snapshot?.alerts??[]).filter(a=>a.alert.status!=="resolved"&&withinWindow(a.started_ms,now-hours*3600000,now)).sort((a,b)=>(b.started_ms??0)-(a.started_ms??0)):[];
 return <section className="panel"><div className="trace-title"><h2>Actionable findings</h2><button className="text-button" onClick={onIncidents}>Incident history →</button></div>
  <label className="direct-label findings-filter">Alert window<select value={hours} onChange={e=>setHours(Number(e.target.value))}>
   {[1,6,24,168,720].map(h=><option key={h} value={h}>{h<24?"Last "+h+" hours":"Last "+h/24+" "+(h===24?"day":"days")}</option>)}
  </select></label>
  {!connected?<p className="muted">Alert state unavailable.</p>:alerts.length&&snapshot?<div className="findings-list">{alerts.map(a=><Finding key={a.id} alert={a} snapshot={snapshot} client={client}/>)}</div>:<p className="muted">No unresolved alerts observed in this window.</p>}
 </section>;
}
