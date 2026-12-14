import {useEffect,useRef,useState} from "react";
import {dispatchFixture,findRun,getRun,getJobs,fetchHistory,fetchPublicTrace,reportForRun,runUrl,type RemoteRun,type RemoteJob} from "./remote";
import type {Report} from "./report";
import type {Trace} from "./telemetry";
import {WorkflowTrace} from "./WorkflowTrace";
type Props={onReports:(reports:Report[],select?:string)=>void;onToken?:(token:string)=>void;onRefresh?:()=>void};
function phase(status:string,conclusion:string|null){return status==="completed"?(conclusion??"completed"):status.replaceAll("_"," ")}
export function RemotePanel({onReports,onToken,onRefresh}:Props){
 const [token,setToken]=useState("");
 const [approved,setApproved]=useState(false);
 const [requestId,setRequestId]=useState("");
 const [runId,setRunId]=useState<number|null>(null);
 const [run,setRun]=useState<RemoteRun|null>(null);
 const [jobs,setJobs]=useState<RemoteJob[]>([]);
 const [lastChecked,setLastChecked]=useState<number|null>(null);
 const [trace,setTrace]=useState<Trace|null>(null);
 const [traceError,setTraceError]=useState("");
 const [clock,setClock]=useState(Date.now());
 const [busy,setBusy]=useState(false);
 const [poll,setPoll]=useState(false);
 const [syncing,setSyncing]=useState(false);
 const [syncMessage,setSyncMessage]=useState("Checking public fixture history…");
 const [status,setStatus]=useState("");
 const [error,setError]=useState("");
 const [syncError,setSyncError]=useState("");
 const generation=useRef(0);
 const callback=useRef(onReports);
 callback.current=onReports;
 async function sync(selectRun?:RemoteRun){
  setSyncing(true);setSyncError("");
  try{
   const history=await fetchHistory();
   const selected=selectRun?reportForRun(history,selectRun):undefined;
   callback.current(history,selected?.run_id);
   setSyncMessage(history.length?history.length+" verified public fixture report"+(history.length===1?"":"s"):"No published fixture reports yet.");
   return !!selected;
  }catch(e){setSyncError(e instanceof Error?e.message:"History synchronization failed");return false}
  finally{setSyncing(false)}
 }
 useEffect(()=>{void sync()},[]);
 useEffect(()=>{if(!poll)return;const id=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(id)},[poll]);
 async function launch(){
  if(!approved||!token.trim()||busy||poll||requestId)return;
  const correlation=crypto.randomUUID();
  const current=++generation.current;
  onToken?.(token.trim());onRefresh?.();setRequestId(correlation);setRunId(null);setRun(null);setJobs([]);setLastChecked(null);setTrace(null);setTraceError("");setError("");setStatus("Submitting fixture dispatch…");setBusy(true);
  try{
   const id=await dispatchFixture(token.trim(),correlation);
   if(current!==generation.current)return;
   setRunId(id);setStatus("Dispatch accepted. Waiting for GitHub execution.");
  }catch(e){
   if(current!==generation.current)return;
   // A timeout or response failure does not prove the server rejected the dispatch.
   setError((e instanceof Error?e.message:"Dispatch failed")+". Checking for the same request; no automatic retry.");
  }finally{if(current===generation.current){setBusy(false);setPoll(true)}}
 }
 useEffect(()=>{
  if(!poll||!token.trim()||!requestId)return;
  let disposed=false;let timer:ReturnType<typeof setTimeout>;
  let lookups=0;let syncAttempts=0;let id=runId;
  async function check(){
   try{
    const next=id===null?await findRun(token.trim(),requestId):await getRun(token.trim(),id);
    if(disposed)return;
    if(!next){
     if(++lookups>=20){setPoll(false);setStatus("No matching run found. Check GitHub Actions before clearing this request.");return}
     setStatus("Waiting for matching dispatch…");
    }else{
     if(next.display_title!=="Monitoring fixture "+requestId)throw Error("Run correlation mismatch");
     id=next.id;setRunId(id);setRun(next);setStatus("GitHub execution: "+phase(next.status,next.conclusion));
     const nextJobs=await getJobs(token.trim(),id);
     if(disposed)return;
     setJobs(nextJobs);setLastChecked(Date.now());setError("");onRefresh?.();
     try{
      const observed=await fetchPublicTrace(token.trim(),next);if(disposed)return;
      if(observed){setTrace(observed);setTraceError("");setClock(Date.now())}
      else{setTrace(previous=>previous?.run_id.startsWith("n8n-gh-"+next.id+"-"+next.run_attempt+"-")?previous:null);setTraceError("Waiting for matching native n8n telemetry.")}
     }catch(e){if(disposed)return;setTraceError(e instanceof Error?e.message:"Public native progress unavailable")}

     if(next.status==="completed"){
      if(next.conclusion!=="success"){setPoll(false);return}
      const found=await sync(next);
      if(disposed)return;
      if(found){setStatus("Completed. Matching verified n8n report synchronized.");setPoll(false);return}
      if(++syncAttempts>=10){setStatus("Execution succeeded, but matching published report is not visible yet. Refresh history or check the publish job.");setPoll(false);return}
     }
    }
   }catch(e){if(disposed)return;setError(e instanceof Error?e.message:"Unable to check run");setStatus("Polling stopped. Resume after checking token or connection.");setPoll(false);return}
   if(!disposed)timer=setTimeout(check,6000);
  }
  void check();
  return()=>{disposed=true;clearTimeout(timer)};
 },[poll,token,requestId]); // run ID is maintained locally within the polling session.
 function reset(){
  ++generation.current;setPoll(false);setBusy(false);setRequestId("");setRunId(null);setRun(null);setJobs([]);setLastChecked(null);setTrace(null);setTraceError("");setError("");setStatus("");
 }
 return <section className="panel remote-panel" id="execution">
  <div className="panel-heading"><h2>Experiment execution</h2><p>Authenticated GitHub dispatch → actual n8n fixture on hosted Windows → validated public report history.</p></div>
  <div className="remote-grid"><div>
   <div className="remote-heading"><span className="eyebrow">Available workflow</span><strong>Provider reliability · Fixture</strong><small className="muted">18 simulated probes · 0 provider calls · no paid inference</small></div>
   <div className="remote-fields">
    <label htmlFor="github-token">Fine-grained GitHub token (Psyche repository, Actions: read/write; Contents: read)</label>
    <input id="github-token" type="password" autoComplete="off" spellCheck={false} value={token} disabled={busy||poll} placeholder="Session-only token" onChange={e=>setToken(e.target.value)}/>
    <label className="approval"><input type="checkbox" checked={approved} disabled={busy||poll} onChange={e=>setApproved(e.target.checked)}/> Publish the validated synthetic fixture report and status metadata publicly.</label>
    <div className="actions"><button className="primary" disabled={!token.trim()||!approved||busy||poll||!!requestId} onClick={()=>void launch()}>Run n8n fixture</button>{poll?<button className="secondary" onClick={()=>setPoll(false)}>Pause tracking</button>:requestId&&<button className="secondary" disabled={!token.trim()||busy} onClick={()=>setPoll(true)}>Resume tracking</button>}<button className="secondary" disabled={busy||poll} onClick={()=>{setToken("");onToken?.("");setApproved(false)}}>Forget token</button></div>
    <small className="muted">Token stays in this tab's memory and is sent only to api.github.com. No live dispatch or provider credentials. <a className="text-button" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">Create scoped token ↗</a></small>
   </div>
  </div><div className="remote-progress">
   <div className="remote-heading"><span className="eyebrow">Execution status</span><strong>{run?phase(run.status,run.conclusion):requestId?"Tracking request":"No active request"}</strong>{runId!==null&&<a href={runUrl(runId)} target="_blank" rel="noreferrer" className="text-button">Open GitHub run ↗</a>}</div>
   {status&&<p role="status" className="small">{status}</p>}{error&&<p role="alert" className="message error">{error}</p>}
   {jobs.map(j=><div key={j.id} className="job"><div className="job-title"><strong>{j.name}</strong><span>{phase(j.status,j.conclusion)}</span></div>{j.steps.map((s,i)=><div className="job-step" key={i}><span>{s.name}</span><small>{phase(s.status,s.conclusion)}</small></div>)}</div>)}
   {requestId&&!busy&&!poll&&<button className="secondary" onClick={reset}>Clear tracked request</button>}
   <small className="muted">{poll?"Tracking GitHub every 6 s":requestId?"Tracking stopped":"Idle"} · Last successful check: {lastChecked===null?"—":new Date(lastChecked).toLocaleTimeString()}</small><small className="muted">Hosted fixture node/probe metadata is published approximately every 10 seconds. Private live experiments remain local.</small>
  </div></div>
  {requestId&&<><WorkflowTrace key={trace?.run_id??requestId} trace={trace} stale={!!trace&&(!!traceError||run?.status==="completed"&&trace.state==="running"||run?.status!=="completed"&&(!poll||clock-trace.observed_ms>35000))} active={poll&&run?.status!=="completed"&&trace?.state==="running"}/>{traceError&&<p className="muted small" role="status">{traceError}</p>}</>}
  <div className="history-sync"><div><strong>Public fixture history</strong><p role="status" className="muted small">{syncMessage}</p>{syncError&&<p role="alert" className="small">{syncError}</p>}</div><button className="secondary" disabled={syncing} onClick={()=>void sync()}>Refresh history</button></div>
 </section>;
}
