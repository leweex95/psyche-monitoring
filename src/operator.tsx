import {useEffect,useRef,useState} from "react";
import {parseReport,type Report} from "./report";
const PREFIX="/psyche-monitoring/api/";
const LOCAL_URL="http://127.0.0.1:8765/psyche-monitoring/";
const local=window.location.hostname==="127.0.0.1";
type Probe={index:number;profile:string;probe:string;repetition:number;status:string};
type Job={run_id:string;state:"queued"|"importing"|"running"|"completed"|"failed";planned:number;observed?:number;statuses?:Record<string,number>;probes?:Probe[];error:string|null};
type State={job:Job|null;history_version:string};
async function request<T>(route:string,token?:string,body?:object):Promise<T>{
  const response=await fetch(PREFIX+route,{method:body?"POST":"GET",headers:{...(token?{"X-Psyche-Token":token}:{}),...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error("Operator request failed ("+response.status+")");
  if(!response.headers.get("content-type")?.includes("application/json"))throw Error("Local operator is not running");
  return response.json();
}
export function useOperator(onReports:(reports:Report[],completedRun?:string)=>void){
  const [connected,setConnected]=useState(false),[job,setJob]=useState<Job|null>(null),[error,setError]=useState(""),[submitting,setSubmitting]=useState(false),[invalid,setInvalid]=useState(0);
  const token=useRef(""),callback=useRef(onReports),lastJob=useRef(""),history=useRef("");
  callback.current=onReports;
  useEffect(()=>{
    if(!local)return;
    let cancelled=false,timer:ReturnType<typeof setTimeout>;
    async function poll(){
      try{
        if(!token.current){const session=await request<{token:string;experiment:string}>("session");if(session.experiment!=="provider-reliability-fixture"||typeof session.token!=="string")throw Error("Incompatible operator");token.current=session.token;history.current="";}
        const state=await request<State>("status",token.current);
        if(cancelled)return;
        setConnected(true);setError("");setJob(state.job);
        const completed=state.job?.state==="completed"?state.job.run_id:undefined;
        const newlyCompleted=completed&&lastJob.current!==completed;
        if(history.current!==state.history_version||newlyCompleted){
          const result=await request<{reports:unknown[]}>("reports",token.current);
          if(cancelled)return;
          if(!Array.isArray(result.reports)||result.reports.length>200)throw Error("Invalid operator history");
          const valid:Report[]=[];let skipped=0;
          for(const row of result.reports){try{valid.push(parseReport(row))}catch{skipped++}}
          setInvalid(skipped);
          callback.current(valid,newlyCompleted?completed:undefined);
          history.current=state.history_version;
          if(completed)lastJob.current=completed;
        }
      }catch(e){if(!cancelled){setConnected(false);token.current="";setError(e instanceof Error?e.message:"Operator disconnected")}}
      if(!cancelled)timer=setTimeout(poll,1500);
    }
    void poll();return()=>{cancelled=true;clearTimeout(timer);token.current="";history.current="";};
  },[]);
  const start=async()=>{
    if(!token.current||submitting||!connected||job&&["queued","importing","running"].includes(job.state))return;
    setSubmitting(true);setError("");
    try{const response=await request<{job:Job}>("run",token.current,{experiment:"provider-reliability-fixture"});setJob(response.job)}
    catch(e){setError(e instanceof Error?e.message:"Unable to start")}
    finally{setSubmitting(false)}
  };
  return {local,connected,job,error,submitting,invalid,start};
}
export function OperatorPanel({operator}:{operator:ReturnType<typeof useOperator>}){
  const {job,connected,local,error,submitting,invalid,start}=operator;
  const busy=!!job&&["queued","importing","running"].includes(job.state);
  const count=job?.observed??0;
  return <section className="panel operator-panel" id="execution">
    <div className="operator-heading"><div><div className="eyebrow">EXECUTION CONTROL</div><h2>Provider benchmark</h2><p className="muted small">Actual n8n orchestration · fixture mode · no provider API calls</p></div>
    <span className={"status "+(connected?"pass":"neutral")}>{connected?"Local operator connected":local?"Operator unavailable":"Public read-only"}</span></div>
    {!local?<div className="operator-actions"><p className="muted small">The public site cannot execute workflows. Start the local console from the repository, then open it on your Windows PC.</p><a className="secondary" href={LOCAL_URL}>Open local operator</a></div>:<><div className="operator-actions"><div><strong>Provider reliability fixture</strong><p className="muted small">18 probes across generation, streaming and structured output. Live providers are disabled.</p></div><button className="primary" disabled={!connected||busy||submitting} onClick={()=>void start()}>{busy?"Benchmark running":submitting?"Submitting…":"Run fixture benchmark"}</button></div>
    {error&&<p className="operator-error small">{error}</p>}
    {invalid>0&&<p className="muted small">{invalid} incompatible local report(s) skipped.</p>}
    {job&&<div className="operator-progress"><div className="operator-heading"><strong>{job.state==="completed"?"Execution completed":job.state==="failed"?"Execution failed":job.state==="importing"?"Importing workflow":job.state==="running"?"Executing n8n workflow":"Queued"}</strong><span>{count} / {job.planned} recorded probes</span></div><progress aria-label="Recorded probe progress" value={count} max={job.planned}/><div className="operator-heading"><span className="muted small">{job.run_id}</span><span className={"status "+(job.state==="failed"?"fail":job.state==="completed"?"pass":"neutral")}>{job.state}</span></div>
      {job.error&&<p className="operator-error small">{job.error}</p>}
      {job.probes&&job.probes.length>0&&<details><summary>Individual probe outcomes ({job.probes.length})</summary><div className="table-scroll"><table><thead><tr><th>Profile</th><th>Probe</th><th>Repetition</th><th>Status</th></tr></thead><tbody>{job.probes.map(p=><tr key={p.index}><td>{p.profile}</td><td>{p.probe}</td><td>{p.repetition}</td><td><span className={"status "+(p.status==="passed"?"pass":p.status==="failed"?"fail":"unsupported")}>{p.status}</span></td></tr>)}</tbody></table></div></details>}
    </div>}</>}
  </section>
}
