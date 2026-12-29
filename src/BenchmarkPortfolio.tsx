import {useEffect,useState} from "react";
import {dashboardBase} from "./dashboardRoutes";
import {DirectClient,type Snapshot} from "./direct";
import {n8nEditorOrigin} from "./origin";

export function BenchmarkPortfolio({client,snapshot,connected,onRefresh}:{client:DirectClient;snapshot:Snapshot|null;connected:boolean;onRefresh:(s:Snapshot)=>void}){
 const href=dashboardBase(window.location.pathname)+"ai-model-benchmark/";
 const matches=connected?snapshot?.workflows.filter(w=>w.kind==="portfolio-benchmark")??[]:[];
 const workflow=matches.length===1?matches[0]:null;
 const [approved,setApproved]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [result,setResult]=useState<{scenario:string;recommended_profile:string|null}|null>(null);
 const execution=workflow?.latest?.id;
 useEffect(()=>{let current=true;setResult(null);
  if(connected&&execution)client.inspect(execution).then(v=>{if(current)setResult(v.detail?.portfolio_projection??null)}).catch(()=>{});
  return()=>{current=false};
 },[client,connected,execution]);
 async function install(){
  if(!connected||!approved||busy||matches.length)return;
  setBusy(true);setMessage("");
  try{await client.install("portfolio-benchmark",false);setApproved(false);onRefresh(await client.refresh());setMessage("Installed inactive. Open the editor to run the manual benchmark.")}
  catch(e){setMessage(e instanceof Error?e.message:"Installation failed. Refresh before retrying.")}
  finally{setBusy(false)}
 }
 return <section className="panel direct-settings" aria-labelledby="ai-model-benchmark-title">
  <div className="trace-title"><div><h2 id="ai-model-benchmark-title">AI Model Benchmark</h2><p className="muted small">Model selection · Portable n8n portfolio workflow</p></div><span className="source-pill fixture">Synthetic demo</span></div>
  <p>Compare model profiles on identical tasks with quality, reliability, latency and estimated cost gates.</p>
  <div className="actions"><a className="primary" href={href}>Explore AI Model Benchmark</a></div>
  <p className="muted small">Simulated inference and prices are separate from operational metrics.</p>
  {!connected?<p className="muted small">Connect the local monitor to install or inspect the workflow. Portfolio resources remain available.</p>:
   matches.length>1?<p role="alert">Multiple matching workflows found. Resolve the duplicate in n8n before installing.</p>:
   workflow&&snapshot?<div>
    <p>Installed workflow · {workflow.active?"Active in n8n":"Inactive"} · {workflow.latest?"Latest execution "+workflow.latest.status:"No execution observed"}</p>
    <a className="secondary" href={n8nEditorOrigin(snapshot.endpoint)+"/workflow/"+encodeURIComponent(workflow.id)} target="_blank" rel="noreferrer">Open installed workflow ↗</a>
    <p className="muted small">Run Manual Benchmark in the n8n editor. {result?"Recorded scenario: "+result.scenario+". Recommendation: "+(result.recommended_profile??"none")+".":"No matching synthetic result verified yet."}</p>
   </div>:<div>
    <label className="approval"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>Create a separate inactive workflow in n8n.</label>
    <button className="secondary" disabled={!approved||busy||!!snapshot?.limited} onClick={()=>void install()}>Install portfolio workflow</button>
   </div>}
  {message&&<p role="status">{message}</p>}
 </section>;
}
