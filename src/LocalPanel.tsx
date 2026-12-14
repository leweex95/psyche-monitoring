import {useEffect,useRef,useState} from "react";
import {connectLocal,localState,localHistory,launchLocal,LIVE_PROFILES,type LocalPlan,type LiveProfile,type LocalRun} from "./local";
import type {Report} from "./report";
import {WorkflowTrace} from "./WorkflowTrace";
type Props={onReports:(reports:Report[],select?:string)=>void;onToken?:(token:string)=>void;onRefresh?:()=>void};
export function LocalPanel({onReports}:Props){
 const [token,setToken]=useState("");
 const [enabled,setEnabled]=useState(false);
 const [mode,setMode]=useState<"fixture"|"live">("fixture");
 const [profiles,setProfiles]=useState<LiveProfile[]>(["deepseek-flash","deepseek-pro"]);
 const [model,setModel]=useState("");
 const [reps,setReps]=useState(3);
 const [output,setOutput]=useState(128);
 const [approved,setApproved]=useState(false);
 const [current,setCurrent]=useState<LocalRun|null>(null);
 const [busy,setBusy]=useState(false);
 const [connected,setConnected]=useState(false);
 const [contact,setContact]=useState<number|null>(null);
 const [connectionError,setConnectionError]=useState("");
 const busyRef=useRef(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("Connecting to the private operator…");
 const callback=useRef(onReports);callback.current=onReports;
 const seen=useRef("");
 const planned=mode==="fixture"?18:profiles.length*3*reps;
 const running=current?.status==="running";
 const providerCurrent=current?.mode==="safety"?null:current;
 const interrupted=current?.mode==="live"&&(current.status==="failed"||current.status==="incomplete");
 async function sync(t:string,select?:string){
  const h=await localHistory(t);
  callback.current(h.reports,select&&h.reports.some(r=>r.run_id===select)?select:undefined);
  setMessage(h.reports.length+" local benchmark report"+(h.reports.length===1?"":"s")+(h.skipped?" · "+h.skipped+" invalid report(s) skipped":"")+". No reports uploaded.");
 }
 useEffect(()=>{
  let stopped=false;let timer:ReturnType<typeof setTimeout>;let t="";
  async function check(){
   try{
    if(!t){t=await connectLocal();if(stopped)return;setToken(t)}
    const state=await localState(t);if(stopped)return;
    setConnected(true);setContact(Date.now());setConnectionError("");setEnabled(state.live_enabled);
    if(!busyRef.current)setCurrent(state.current);
    const run=state.current;
    const key=run&&run.status!=="running"?run.run_id:"initial";
    if(seen.current!==key){await sync(t,run?.status!=="running"?run?.run_id:undefined);if(stopped)return;seen.current=key}
   }catch(e){if(!stopped){setConnected(false);setConnectionError(e instanceof Error?e.message:"Local operator unavailable");t="";setToken("");seen.current=""}}
   if(!stopped)timer=setTimeout(check,2000);
  }
  void check();return()=>{stopped=true;clearTimeout(timer)};
 },[]);
 async function launch(){
  if(!token||!connected||!valid||running||busy||interrupted)return;
  busyRef.current=true;setBusy(true);setError("");setApproved(false);
  try{
   const plan:LocalPlan=mode==="fixture"?{mode:"fixture"}:{mode:"live",authorized:true,profiles,openai_model:model,repetitions:reps,max_output_tokens:output};
   const run=await launchLocal(token,plan);setCurrent(run);
  }catch(e){setConnected(false);setError((e instanceof Error?e.message:"Run failed")+". Check status before retrying.")}
  finally{busyRef.current=false;setBusy(false)}
 }
 const valid=mode==="fixture"||(enabled&&approved&&profiles.length>0&&Number.isInteger(reps)&&reps>=1&&reps<=10&&Number.isInteger(output)&&output>=1&&output<=128&&planned<=120&&planned*output<=15360&&(!profiles.includes("openai")||/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/.test(model)));
 return <section className="panel remote-panel" id="execution">
  <div className="panel-heading"><h2>Private experiment execution</h2><p>Local Windows n8n engine. Reports and credentials never leave this machine through the dashboard.</p></div>
  <div className="remote-grid"><div>
   <div className="remote-heading"><span className="eyebrow">Host authorization</span><strong>{enabled?"Live execution enabled on this host":"Fixture only · live host opt-in disabled"}</strong><small className="muted">Launch with -AllowLive to enable the live option; each paid run still needs explicit approval.</small></div>
   <div className="remote-fields">
    <label className="select-label">Execution mode <select aria-label="Local execution mode" value={mode} disabled={running||busy} onChange={e=>{setMode(e.target.value as "fixture"|"live");setApproved(false)}}><option value="fixture">Fixture (zero provider calls)</option><option value="live" disabled={!enabled}>Live provider reliability</option></select></label>
    {mode==="live"&&<>
      <fieldset disabled={running||busy}><legend>Provider profiles</legend><div className="local-models">{LIVE_PROFILES.map(p=><label className="approval" key={p.id}><input type="checkbox" checked={profiles.includes(p.id)} onChange={e=>{setProfiles(old=>e.target.checked?[...old,p.id]:old.filter(x=>x!==p.id));setApproved(false)}}/>{p.name}</label>)}</div><p className="muted small">TextGenHub unavailable under required hard output-token enforcement.</p></fieldset>
      {profiles.includes("openai")&&<label>OpenAI model<input aria-label="OpenAI model" value={model} disabled={running||busy} onChange={e=>{setModel(e.target.value);setApproved(false)}} placeholder="Configured model ID"/></label>}
      <div className="local-budgets"><label>Repetitions per probe<input type="number" aria-label="Repetitions per probe" min={1} max={10} value={reps} disabled={running||busy} onChange={e=>{setReps(Number(e.target.value));setApproved(false)}}/></label><label>Output token cap per call<input type="number" aria-label="Output token cap per call" min={1} max={128} value={output} disabled={running||busy} onChange={e=>{setOutput(Number(e.target.value));setApproved(false)}}/></label></div>
      <div className="fixture-banner"><strong>{planned} maximum logical calls · {planned*output} requested output tokens</strong><span> Input tokens and provider billing may differ; this is not a monetary cap.</span></div>
      <label className="approval"><input type="checkbox" checked={approved} disabled={running||busy} onChange={e=>setApproved(e.target.checked)}/> I authorize this bounded live provider run, including potential API charges.</label>
    </>}
    {mode==="fixture"&&<p className="muted small">18 synthetic probes; no provider credentials are accessed.</p>}
    <button className="primary" disabled={!token||!connected||!valid||running||busy||interrupted} onClick={()=>void launch()}>{mode==="fixture"?"Run local n8n fixture":"Run authorized live benchmark"}</button>
   </div>
  </div><div className="remote-progress">
   <div className="remote-heading"><span className="eyebrow">Probe execution</span><strong>{providerCurrent?providerCurrent.status:running?"Safety workflow is running":"No active experiment"}</strong><span className={"node-state "+(connected?"finished":"failed")}>{connected?"Connected · polling every 2 s":"Disconnected / reconnecting"}</span><small className="muted">Last successful state refresh: {contact===null?"—":new Date(contact).toLocaleTimeString()}</small>{connectionError&&<small role="alert" className="muted">{connectionError}. Last displayed state may be stale.</small>}</div>
   {providerCurrent&&<><p className="small">{providerCurrent.finished} / {providerCurrent.planned} probe records finalized</p><div className="outcome-bar" role="progressbar" aria-valuenow={providerCurrent.finished} aria-valuemax={providerCurrent.planned} aria-valuemin={0}><div style={{background:"#37c69b",width:(100*providerCurrent.finished/providerCurrent.planned)+"%"}}/></div><div className="outcome-list">{Object.entries(providerCurrent.counts).map(([k,v])=><div className="job-step" key={k}><span>{k.replaceAll("_"," ")}</span><strong>{v}</strong></div>)}</div><small className="muted">{providerCurrent.run_id}</small>{providerCurrent.error&&<p role="alert" className="message error">{providerCurrent.error}</p>}</>}
   {interrupted&&<p role="alert" className="message error">Review the interrupted live run and restart the local operator before another launch.</p>}
   {error&&<p role="alert" className="message error">{error}</p>}
   <small className="muted">Progress comes from actual n8n connector probe records, not an estimated timer.</small>
  </div></div>
  <WorkflowTrace key={providerCurrent?.run_id??"idle"} trace={providerCurrent?.telemetry??null} stale={!connected} active={providerCurrent?.status==="running"}/>
  <div className="history-sync"><div><strong>Private local history</strong><p role="status" className="muted small">{message}</p></div><button className="secondary" disabled={!token} onClick={()=>void sync(token).catch(e=>setError(String(e)))}>Refresh local history</button></div>
 </section>;
}
