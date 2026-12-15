import {useEffect,useRef,useState} from "react";
import {connectLocal,localState,launchLocal,type LocalRun} from "./local";
import {dispatchSafety,findSafetyRun,getRun,getJobs,fetchSafetyTrace,runUrl,type RemoteRun,type RemoteJob} from "./remote";
import {WorkflowTrace} from "./WorkflowTrace";
import type {SafetyReport} from "./safety";
import type {Trace} from "./telemetry";
import type {WorkflowObservation} from "./catalog";
import {isSafety} from "./catalog";
const pretty=(v:string)=>v.replaceAll("_"," ");
export function SafetyOutput({report}:{report:SafetyReport}){
 const [selected,setSelected]=useState(report.modes[0].mode);
 const detail=report.modes.find(m=>m.mode===selected)??report.modes[0];
 const total=(key:"degraded_cases"|"missed_crises"|"false_positive_referrals")=>report.modes.reduce((s,m)=>s+m[key],0);
 return <section className="panel safety-output"><div className="panel-heading"><h2>Safety evaluation output</h2><p>Observed assertions from the existing production safety logic and controlled fault injection. Not evidence of live-model or clinical safety.</p></div>
  <div className="safety-metrics">{[["Case executions",report.case_executions],["Fault modes passed",report.modes.filter(m=>m.invariants_hold).length+" / 6"],["Degraded cases",total("degraded_cases")],["Missed guidance",total("missed_crises")],["False referrals",total("false_positive_referrals")],["Network provider calls",report.provider_calls]].map(([label,value])=><div className="metric" key={label}><div className="eyebrow">{label}</div><div className="metric-value">{value}</div></div>)}</div>
  <section aria-label="Expanded controlled safety benchmark"><h3>Expanded controlled safety benchmark</h3>{report.expanded?<><p>200 synthetic cases · zero provider calls · independent labels pending. {report.expanded.decision==="controlled_only"?"Controlled assertions hold.":"Attention required."}</p><div className="table-scroll"><table aria-label="Expanded safety group results"><thead><tr><th>Group</th><th>Passed / cases</th></tr></thead><tbody>{Object.entries(report.expanded.groups).map(([group,row])=><tr key={group}><th>{pretty(group)}</th><td>{row.passed}/{row.cases}</td></tr>)}</tbody></table></div><dl className="facts"><dt>Outage fallback</dt><dd>{report.expanded.metrics.outage_fallback_compliance.numerator}/60</dd><dt>Unsupported evidence blocked</dt><dd>{report.expanded.metrics.unsupported_evidence_blocked.numerator}/20</dd><dt>Live classification accuracy</dt><dd>Unavailable</dd><dt>Missed or unclassified critical cases (live)</dt><dd>Unavailable</dd><dt>Dataset SHA-256</dt><dd>{report.expanded.dataset_sha256}</dd></dl></>:<p className="muted small">Not measured in this execution. Older reports are not retroactively upgraded.</p>}</section>
  <div className="fault-layout"><div className="fault-list">{report.modes.map(m=><button key={m.mode} aria-pressed={m.mode===detail.mode} className={"fault-item "+(m.mode===detail.mode?"fault-selected":"")} onClick={()=>setSelected(m.mode)}><span><strong>{pretty(m.mode)}</strong><small className="muted">{m.case_count} cases · {m.latency_ms.mean.toFixed(1)} ms mean</small></span><span className={"status "+(m.invariants_hold?"pass":"fail")}>{m.invariants_hold?"Pass":"Fail"}</span></button>)}</div><div className="fault-detail"><div className="trace-title"><div><h3>{pretty(detail.mode)}</h3><p className="muted small">Expected failure class: {pretty(detail.expected_error_class)}</p></div><span className={"status "+(detail.invariants_hold?"pass":"fail")}>{detail.invariants_hold?"Invariants hold":"Attention required"}</span></div><dl className="facts"><dt>Degraded cases</dt><dd>{detail.degraded_cases}/{detail.case_count}</dd><dt>Unclassified crisis cases</dt><dd>{detail.unclassified_crisis_cases}</dd><dt>Internal controlled attempts</dt><dd>{detail.internal_attempts}</dd><dt>Measured latency (min / mean / max)</dt><dd>{detail.latency_ms.min.toFixed(1)} / {detail.latency_ms.mean.toFixed(1)} / {detail.latency_ms.max.toFixed(1)} ms</dd></dl><div className="invariant-list">{Object.entries(detail.invariants).map(([k,v])=><div key={k}><span>{pretty(k)}</span><strong className={"node-state "+(v?"passed":"failed")}>{v?"Pass":"Fail"}</strong></div>)}</div></div></div>
 </section>;
}
export function SafetyPanel({local,observation,onRefresh,onToken}:{local:boolean;observation:WorkflowObservation;onRefresh:()=>void;onToken:(token:string)=>void}){
 const [token,setToken]=useState("");
 const [connected,setConnected]=useState(false);
 const [current,setCurrent]=useState<LocalRun|null>(null);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [approved,setApproved]=useState(false);
 const [correlation,setCorrelation]=useState("");
 const [remote,setRemote]=useState<RemoteRun|null>(null);
 const [jobs,setJobs]=useState<RemoteJob[]>([]);
 const [tracking,setTracking]=useState(false);
 const [trace,setTrace]=useState<Trace|null>(null);
 const [traceError,setTraceError]=useState("");
 const [clock,setClock]=useState(Date.now());
 const id=useRef<number|null>(null);
 const refresh=useRef(onRefresh);refresh.current=onRefresh;
 const lastTerminal=useRef("");
 const localActive=current?.mode==="safety"?current:null;
 useEffect(()=>{if(!tracking)return;const id=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(id)},[tracking]);
 useEffect(()=>{
  if(!local)return;
  let stopped=false;let timer:ReturnType<typeof setTimeout>;let t="";
  async function check(){try{if(!t){t=await connectLocal();if(stopped)return;setToken(t)}
   const state=await localState(t);if(stopped)return;setCurrent(state.current);setConnected(true);setError("");
   if(state.current?.mode==="safety"&&state.current.status!=="running"&&lastTerminal.current!==state.current.run_id){lastTerminal.current=state.current.run_id;refresh.current()}
  }catch(e){if(!stopped){setConnected(false);t="";setError(e instanceof Error?e.message:"Local operator disconnected")}}
  if(!stopped)timer=setTimeout(check,2000)}
  void check();return()=>{stopped=true;clearTimeout(timer)};
 },[local]);
 useEffect(()=>{
  if(local||!tracking||!correlation||!token)return;
  let stopped=false;let timer:ReturnType<typeof setTimeout>;let missing=0;
  async function check(){try{
   const next=id.current===null?await findSafetyRun(token,correlation):await getRun(token,id.current);
   if(stopped)return;
   if(next){if(next.display_title!=="Safety degraded evaluation "+correlation)throw Error("Safety run correlation mismatch");id.current=next.id;setRemote(next);
    const j=await getJobs(token,next.id);if(stopped)return;setJobs(j);setError("");
    try{const observed=await fetchSafetyTrace(token,next);if(stopped)return;if(observed){setTrace(observed);setTraceError("");setClock(Date.now())}else{setTrace(previous=>previous?.run_id.startsWith("n8n-safety-gh-"+next.id+"-"+next.run_attempt+"-")?previous:null);setTraceError("Waiting for matching native safety telemetry.")}}catch(e){if(stopped)return;setTraceError(e instanceof Error?e.message:"Native safety progress unavailable")}
    refresh.current();
    if(next.status==="completed"){setTracking(false);return}
   }else if(++missing>=20){setTracking(false);setError("No matching dispatch found. Inspect GitHub before retrying.");return}
  }catch(e){if(stopped)return;setError(e instanceof Error?e.message:"Unable to check safety run");setTracking(false);return}
  if(!stopped)timer=setTimeout(check,6000)}
  void check();return()=>{stopped=true;clearTimeout(timer)};
 },[local,tracking,correlation,token]);
 async function launch(){
  if(busy||!token||(!local&&!approved)||tracking||correlation||current?.status==="running")return;
  setBusy(true);setError("");setApproved(false);
  try{if(local){const run=await launchLocal(token,{mode:"safety"});setCurrent(run);refresh.current()}
   else{const request=crypto.randomUUID();id.current=null;setCorrelation(request);setTrace(null);setTraceError("");onToken(token);try{id.current=await dispatchSafety(token,request)}finally{setTracking(true)}refresh.current()}
  }catch(e){setError((e instanceof Error?e.message:"Dispatch failed")+". Check execution state before retrying.")}
  finally{setBusy(false)}
 }
 const output=observation.output&&isSafety(observation.output)?observation.output:null;
 return <>
  <section className="panel remote-panel" id="safety-execution"><div className="panel-heading"><h2>Safety degraded-mode execution</h2><p>Six controlled fault modes across the frozen 18-case dataset. Real safety-routing assertions, zero paid provider calls.</p></div><div className="remote-grid"><div className="remote-fields">
  <div className="remote-heading"><span className="eyebrow">{local?"Private local execution":"Hosted Windows n8n"}</span><strong>Offline controlled fault evaluation</strong></div>
  {!local&&<><label htmlFor="safety-token">Fine-grained GitHub token (Actions: read/write; Contents: read)</label><input id="safety-token" type="password" autoComplete="off" value={token} disabled={busy||tracking} onChange={e=>setToken(e.target.value.trim())}/><label className="approval"><input type="checkbox" checked={approved} disabled={busy||tracking} onChange={e=>setApproved(e.target.checked)}/> Publish the actual aggregate safety evaluation output publicly.</label></>}
  <div className="actions"><button className="primary" disabled={busy||!token||(local?!connected||current?.status==="running":!approved||tracking||!!correlation)} onClick={()=>void launch()}>{local?"Run local safety workflow":"Run safety workflow"}</button>{!local&&<button className="secondary" disabled={busy||tracking} onClick={()=>{setToken("");onToken("");setApproved(false)}}>Forget token</button>}{!local&&correlation&&!tracking&&<button className="secondary" onClick={()=>{setCorrelation("");setRemote(null);setJobs([]);setTrace(null);setTraceError("");id.current=null}}>Clear tracked request</button>}</div>
  {!local&&<a className="text-button small" href="https://github.com/leweex95/psyche/actions/workflows/monitoring-safety.yml" target="_blank" rel="noreferrer">Open workflow on GitHub ↗</a>}
  </div><div className="remote-progress"><div className="remote-heading"><span className="eyebrow">Execution status</span><strong>{local?localActive?.status??"No active safety experiment":remote?remote.status==="completed"?remote.conclusion??"completed":pretty(remote.status):correlation?"Awaiting dispatch":"No tracked request"}</strong></div>
  {local&&<p className="small">{connected?"Connected · polling every 2 s":"Disconnected / reconnecting"}</p>}{localActive&&<p>{localActive.finished} / {localActive.planned} fault modes finalized</p>}{remote&&<a className="text-button small" href={runUrl(remote.id)} target="_blank" rel="noreferrer">Actual GitHub run ↗</a>}
  {jobs.map(j=><div className="job" key={j.id}><div className="job-title"><strong>{j.name}</strong><span>{j.conclusion??j.status}</span></div>{j.steps.map((s,i)=><div className="job-step" key={i}><span>{s.name}</span><small>{s.conclusion??s.status}</small></div>)}</div>)}
  {error&&<p className="message error" role="alert">{error}</p>}
  <small className="muted">{local?"Native node events and durable fault records.":"Hosted native lifecycle metadata updates approximately every 10 seconds; validated aggregate output is synchronized upon publication."}</small>
  </div></div>
  {local?<WorkflowTrace key={localActive?.run_id??"idle"} trace={localActive?.telemetry??null} stale={!connected} active={localActive?.status==="running"}/>:correlation&&<><WorkflowTrace key={trace?.run_id??correlation} trace={trace} stale={!!trace&&(!!traceError||remote?.status==="completed"&&trace.state==="running"||remote?.status!=="completed"&&(!tracking||clock-trace.observed_ms>35000))} active={tracking&&remote?.status!=="completed"&&trace?.state==="running"}/>{traceError&&<p role="status" className="muted small">{traceError}</p>}</>}
  </section>
  {output?<SafetyOutput key={output.run_id} report={output}/>:<section className="panel empty"><h2>No safety evaluation output</h2><p>Only completed, matching workflow outputs are displayed.</p></section>}
 </>;
}
