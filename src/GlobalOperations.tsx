import {useEffect,useState} from "react";
import type {DirectClient,OperationsData,Snapshot,EvaluationSuite} from "./direct";
import {filterExecutions,paginate,observedDailyHistory} from "./operations";
import {evidenceState} from "./evidenceState";

const format=(ms:number|null)=>ms===null?"Not observed":new Date(ms).toLocaleString();
const pretty=(s:string)=>s.replaceAll("_"," ");
const states=["new","running","waiting","success","error","canceled","crashed","unknown","offline_evaluation","live","unavailable"];

export function GlobalOperations({client,snapshot,connected,onOpen}:{client:DirectClient;snapshot:Snapshot|null;connected:boolean;onOpen:(wid:string,eid?:string)=>void}){
 const [data,setData]=useState<OperationsData|null>(null);
 const [error,setError]=useState("");
 const [query,setQuery]=useState("");const [workflow,setWorkflow]=useState("all");const [status,setStatus]=useState("all");
 const [range,setRange]=useState("all");const [page,setPage]=useState(0);const [clock,setClock]=useState(Date.now());
 const [retry,setRetry]=useState(0);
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
 const names=new Map(snapshot?.workflows.map(w=>[w.id,w.name])??[]);
 const observed=(data?.executions??[]).filter(e=>names.has(e.workflow_id));
 const matching=filterExecutions(observed.filter(e=>workflow==="all"||e.workflow_id===workflow),status,query,range==="all"?null:Number(range)*86400000,clock);
 const p=paginate(matching,page,25);
 const daily=observedDailyHistory(matching);
 const peak=Math.max(1,...daily.days.map(d=>d.success+d.active+d.failure+d.unknown));
 const audit=data?.daily_acceptance;
 const state=evidenceState({received:!!data,connected:connected&&!!data?.connected,lastSync:data?.last_sync_ms??null,failed:!!error,loading:connected,now:clock});
 const stale=state!=="ready";
 return <>
 <section className="panel"><div className="trace-title"><div><h2>Daily scheduled evaluation acceptance</h2><p className="muted small">Latest closed 03:00–03:00 Europe/Budapest window. Manual runs do not count.</p></div><span className={"status "+(!stale&&audit?.decision==="pass"?"pass":"unsupported")}>{!connected?"Not connected":stale?"Unavailable / stale":!audit?"Unavailable":audit.decision==="pass"?"Verified":"Not verified"}</span></div>{!audit?<p className="direct-notice">{!connected?"Connect to n8n above to load this scheduled audit.":error?"The audit request failed; see the service error below.":"No daily audit data was returned by the local monitoring service."}</p>:<><p className="muted small">{format(audit.window_start_ms)} – {format(audit.window_end_ms)} · {audit.completed_suites}/{audit.expected_suites} suites · {audit.completed_suite_cases}/{audit.expected_cases} cases in completed suites</p>{(!audit.discovery_complete||stale)&&<p role="alert" className="direct-notice">Evidence is incomplete or stale. Do not treat this as operational acceptance.</p>}{audit.decision!=="pass"&&!stale&&<p role="alert" className="direct-notice">Daily acceptance not verified. Review the unresolved suites below; do not automatically replay uncertain requests.</p>}<div className="table-scroll"><table aria-label="Daily evaluation acceptance"><thead><tr><th>Suite</th><th>Expected cases</th><th>Scheduled executions</th><th>Disposition</th></tr></thead><tbody>{audit.suites.map(s=><tr key={s.suite}><th>{s.suite}</th><td>{s.expected_cases}</td><td>{s.scheduled_executions.length?s.scheduled_executions.map(e=><button key={e} className="text-button" disabled={!s.workflow_id} onClick={()=>s.workflow_id&&onOpen(s.workflow_id,e)}>#{e} </button>):"None observed"}</td><td>{pretty(s.status)}</td></tr>)}</tbody></table></div></>}</section>
 <section className="panel"><div className="trace-title"><div><h2>Cross-pipeline execution explorer</h2><p className="muted small">Observed retained history, across currently discovered workflows.</p></div><span className={"status "+(stale?"unsupported":"pass")}>{!connected?"Not connected":stale?"Unavailable / stale":"Synchronized"}</span></div>
 {error&&<p role="alert" className="direct-notice">Operations evidence could not be loaded. Check the local monitor connection and retry. {error}</p>}
 {stale&&connected&&<button className="secondary" onClick={()=>setRetry(n=>n+1)}>Retry operations data</button>}
 {!connected&&<p className="direct-notice">Connect to the local n8n instance to load execution history.</p>}
 {data&&(data.discovery_limited||data.history_at_capacity)&&<p className="direct-notice">History or discovery limit reached. Results are not exhaustive.</p>}
 <div className="ops-global-filters">
 <label className="direct-label">Pipeline<select value={workflow} onChange={e=>{setWorkflow(e.target.value);setPage(0)}}><option value="all">All discovered pipelines</option>{[...names].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
 <label className="direct-label">Status / provenance<select value={status} onChange={e=>{setStatus(e.target.value);setPage(0)}}><option value="all">All</option>{states.map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select></label>
 <label className="direct-label">Search execution<input value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} placeholder="Execution ID, trigger, decision"/></label>
 <label className="direct-label">Time range<select value={range} onChange={e=>{setRange(e.target.value);setPage(0)}}><option value="all">All retained</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label>
 </div>
 {stale?<p className="direct-empty muted">{connected&&!data&&!error?"Loading execution history…":"Execution history unavailable or stale."}</p>:p.rows.length?<div className="table-scroll"><table aria-label="All execution history"><thead><tr><th>Execution</th><th>Pipeline</th><th>Status</th><th>Trigger</th><th>Started</th><th>Provenance</th><th>Decision</th></tr></thead><tbody>{p.rows.map(e=><tr key={e.id}><th><button className="text-button" onClick={()=>onOpen(e.workflow_id,e.id)}>#{e.id}</button></th><td>{names.get(e.workflow_id)}</td><td>{pretty(e.status)}</td><td>{pretty(e.trigger)}</td><td>{format(e.started_ms)}</td><td>{e.data_kind?pretty(e.data_kind):"Unavailable"}</td><td>{e.output_available?pretty(e.decision??"available"):"Unavailable"}</td></tr>)}</tbody></table></div>:<p className="direct-empty muted">{data?"No matching retained executions.":"Execution history unavailable."}</p>}
 <div className="ops-pagination"><span className="muted small">{!stale&&data?matching.length+" matching of "+observed.length+" retained · Last sync "+format(data.last_sync_ms):"Awaiting verified history"}</span><div className="actions"><button className="secondary" disabled={p.current===0} onClick={()=>setPage(p.current-1)}>Previous</button><span className="muted small">{p.current+1} / {p.pages}</span><button className="secondary" disabled={p.current+1>=p.pages} onClick={()=>setPage(p.current+1)}>Next</button></div></div></section>
 <section className="panel"><h2>Observed execution trends</h2><p className="muted small">UTC start dates · selected filters · no inference for missing days · latest recorded status, not daily completion throughput</p>
 {stale?<p className="direct-empty muted">Trend evidence unavailable or stale.</p>:daily.days.length?<div className="ops-daily" role="list" aria-label="Observed execution trends">{daily.days.map(d=><div role="listitem" key={d.day}><span>{d.day}</span><div className="ops-distribution">{(["success","active","failure","unknown"] as const).map(s=><span key={s} className={"ops-segment "+s} style={{width:100*d[s]/peak+"%"}} title={s+": "+d[s]}/>)}</div><span>{d.success+d.active+d.failure+d.unknown}</span></div>)}</div>:<p className="direct-empty muted">No dated observations to chart.</p>}
 {daily.undated>0&&<p className="muted small">{daily.undated} undated observations excluded from chart.</p>}
 </section>
 </>;
}
export function EvaluationCatalog({client}:{client:DirectClient}){
 const [suites,setSuites]=useState<EvaluationSuite[]|null>(null);const [error,setError]=useState("");
 useEffect(()=>{let stopped=false;client.evaluations().then(rows=>{if(!stopped)setSuites(rows)}).catch(e=>{if(!stopped)setError(e instanceof Error?e.message:"Evaluation catalog unavailable")});return()=>{stopped=true}},[client]);
 return <section className="panel"><h2>Registered evaluation suites</h2><p className="muted small">Engine capabilities, not installed n8n workflows or observed results. Live capability never grants execution authorization.</p>
 {error?<p role="alert" className="direct-notice">Catalog unavailable. Check the local monitor connection and reopen this view to retry. {error}</p>:suites===null?<p className="direct-empty muted">Loading registered suites…</p>:suites.length?<div className="table-scroll"><table aria-label="Evaluation suite catalog"><thead><tr><th>Suite</th><th>Operation</th><th>Evaluator version</th><th>Unified CLI live support</th><th>Monitoring dispatch</th></tr></thead><tbody>{suites.map(s=><tr key={s.id}><th>{s.id}</th><td>{s.operation}</td><td>{s.evaluator_version}</td><td>{s.engine_live_supported?"Supported; requires separate authorization":"Not supported"}</td><td>{s.monitor_dispatch_supported?"Native workflow available; installation and model required":"Adapter not available"}</td></tr>)}</tbody></table></div>:<p className="direct-empty muted">No registered suites returned.</p>}
 <p className="muted small">Native provider, degraded-mode safety, TextGenHub live safety, local retrieval and model evaluation workflows are managed through Workflows and Connection & settings. Registry entries without an adapter are not executable here.</p></section>;
}
