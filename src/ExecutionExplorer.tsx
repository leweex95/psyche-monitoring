import {useEffect,useMemo,useState} from "react";
import type {DirectClient,OperationsData,Snapshot} from "./direct";
import {defaultExecutionFilters,evaluationOutcome,executionDuration,filterHistory,outcomeOptions,paginate,runtimeStatuses,workflowDisplay,type ExecutionFilters} from "./operations";
import {evidenceState} from "./evidenceState";

const pretty=(s:string)=>s.replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
const format=(ms:number|null)=>ms===null?"Unavailable":new Date(ms).toLocaleString();
export function ExecutionExplorer({client,snapshot,connected,onOpen}:{client:DirectClient;snapshot:Snapshot|null;connected:boolean;onOpen:(wid:string,eid?:string)=>void}){
 const [data,setData]=useState<OperationsData|null>(null),[error,setError]=useState("");
 const [filters,setFilters]=useState<ExecutionFilters>({...defaultExecutionFilters});
 const [page,setPage]=useState(0),[clock,setClock]=useState(Date.now()),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let stopped=false;let timer:ReturnType<typeof setTimeout>;
  if(!connected){setData(null);setError("");return}
  async function load(){
   try{const next=await client.operations();if(!stopped){setData(next);setError("");setClock(Date.now())}}
   catch(e){if(!stopped){setError(e instanceof Error?e.message:"Operations API unavailable");setClock(Date.now())}}
   finally{if(!stopped)timer=setTimeout(load,10000)}
  }
  void load();return()=>{stopped=true;clearTimeout(timer)};
 },[client,connected,retry]);
 const workflows=snapshot?.workflows??[];
 const byId=new Map(workflows.map(w=>[w.id,w]));
 const choices=new Map(workflows.map(w=>[w.id,workflowDisplay(w,w.id)]));
 for(const row of data?.executions??[])if(!choices.has(row.workflow_id))choices.set(row.workflow_id,workflowDisplay(undefined,row.workflow_id));
 const matching=useMemo(()=>filterHistory(data?.executions??[],filters,workflows,clock),[data,filters,workflows,clock]);
 const p=paginate(matching,page,25);
 const state=evidenceState({received:!!data,connected:connected&&!!data?.connected,lastSync:data?.last_sync_ms??null,failed:!!error,loading:connected,now:clock});
 const stale=state!=="ready";
 function change(key:keyof ExecutionFilters,value:string){setFilters(f=>({...f,[key]:value}));setPage(0)}
 function select(key:keyof ExecutionFilters,label:string,options:[string,string][]){
  return <label className="direct-label">{label}<select value={filters[key]} onChange={e=>change(key,e.target.value)}>{options.map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></label>;
 }
 return <section className="panel">
  <div className="trace-title"><div><h2>Execution history</h2><p className="muted small">Inspect retained n8n workflow executions.</p></div><span className={"status "+(stale?"unsupported":"pass")}>{!connected?"Not connected":stale?"Unavailable / stale":"Synchronized"}</span></div>
  {error&&<p role="alert" className="direct-notice">Execution history could not be loaded. {error}</p>}
  {stale&&connected&&<button className="secondary" onClick={()=>setRetry(n=>n+1)}>Retry operations data</button>}
  {!connected&&<p className="direct-notice">Connect to the local monitor to load execution history.</p>}
  {data&&(data.discovery_limited||data.history_at_capacity)&&<p className="direct-notice">Discovery or retention limits reached. History may be incomplete.</p>}
  <div className="ops-global-filters">
   {select("workflow","Workflow",[["all","All workflows"],...choices.entries()])}
   {select("status","Execution status",[["all","All"],...runtimeStatuses.map(s=>[s,pretty(s)] as [string,string])])}
   {select("outcome","Evaluation outcome",[["all","All"],...outcomeOptions.map(s=>[s,pretty(s)] as [string,string])])}
   {select("provenance","Provenance",[["all","All"],["live","Live"],["offline_evaluation","Offline evaluation"],["unavailable","Unavailable"]])}
   {select("range","Time range",[["all","All retained"],["1","Last 24 hours"],["7","Last 7 days"],["30","Last 30 days"]])}
   <label className="direct-label">Search execution<input value={filters.query} onChange={e=>change("query",e.target.value)} placeholder="ID, workflow, trigger"/></label>
  </div>
  <button className="secondary" onClick={()=>{setFilters({...defaultExecutionFilters});setPage(0)}}>Clear filters</button>
  {stale?<p className="direct-empty muted">{connected&&!data&&!error?"Loading execution history…":"Execution history unavailable or stale."}</p>:
   p.rows.length?<div className="table-scroll"><table aria-label="All execution history"><thead><tr><th>Execution</th><th>Workflow</th><th>Runtime status</th><th>Evaluation outcome</th><th>Started</th><th>Duration</th><th>Trigger</th></tr></thead>
    <tbody>{p.rows.map(e=><tr key={e.id}><th><button className="text-button" onClick={()=>onOpen(e.workflow_id,e.id)}>#{e.id}</button></th>
     <td>{workflowDisplay(byId.get(e.workflow_id),e.workflow_id)}</td><td>{pretty(e.status)}</td><td>{pretty(evaluationOutcome(e))}</td>
     <td>{format(e.started_ms)}</td><td>{executionDuration(e)}</td><td>{pretty(e.trigger)}</td></tr>)}</tbody></table></div>:
   <p className="direct-empty muted">No matching retained executions.</p>}
  <div className="ops-pagination"><span className="muted small">{!stale&&data?matching.length+" matching of "+data.executions.length+" retained · Last sync "+format(data.last_sync_ms):"Awaiting verified history"}</span>
   <div className="actions"><button className="secondary" disabled={p.current===0} onClick={()=>setPage(p.current-1)}>Previous</button><span className="muted small">{p.current+1} / {p.pages}</span><button className="secondary" disabled={p.current+1>=p.pages} onClick={()=>setPage(p.current+1)}>Next</button></div></div>
 </section>;
}
