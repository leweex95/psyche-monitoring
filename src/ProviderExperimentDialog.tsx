import {useState} from "react";
import {DirectClient,type LivePlan,type LaunchPlan} from "./direct";
import {parseQuote,quoteReason,money,type Quote} from "./budget";

const profiles=[
 {id:"deepseek-flash",label:"DeepSeek Flash",note:"Subject to the existing paid admission policy."},
 {id:"deepseek-pro",label:"DeepSeek Pro",note:"Requires a qualified budget policy."},
 {id:"openai",label:"OpenAI",note:"Requires a configured model and qualified budget policy."},
 {id:"vio",label:"VIO",note:"Requires a qualified budget policy."}
];
export function ProviderExperimentDialog({client,liveEnabled,dispatchAvailable,busy,onClose,onBack,onRun}:{
 client:DirectClient;liveEnabled:boolean;dispatchAvailable:boolean;busy:boolean;onClose:()=>void;onBack:()=>void;onRun:(p:LaunchPlan)=>void;
}){
 const [selected,setSelected]=useState<string[]>(["deepseek-flash"]);
 const [model,setModel]=useState("");
 const [repetitions,setRepetitions]=useState(3),[tokens,setTokens]=useState(128);
 const [quality,setQuality]=useState(.9),[reliability,setReliability]=useState(.95),[p95,setP95]=useState(20);
 const [baseline,setBaseline]=useState("");
 const [quote,setQuote]=useState<Quote|null>(null),[error,setError]=useState(""),[quoting,setQuoting]=useState(false),[approved,setApproved]=useState(false);
 const reset=()=>{setQuote(null);setApproved(false);setError("")};
 const valid=selected.length>0&&(!selected.includes("openai")||/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/.test(model)&&!model.startsWith("REPLACE_"))
  &&Number.isInteger(repetitions)&&repetitions>=1&&repetitions<=20&&Number.isInteger(tokens)&&tokens>=1&&tokens<=128
  &&Number.isFinite(quality)&&quality>=0&&quality<=1&&Number.isFinite(reliability)&&reliability>=0&&reliability<=1
  &&Number.isFinite(p95)&&p95>=0&&p95<=1000&&(!baseline||/^n8n-[A-Za-z0-9_.-]{1,92}$/.test(baseline));
 const plan:LivePlan={mode:"live",authorized:true,profiles:selected,openai_model:model,repetitions,max_output_tokens:tokens,
  suite:"support-triage-v1",minimum_quality:quality,minimum_success_rate:reliability,max_p95_increase_percent:p95,baseline_run_id:baseline||null};
 async function checkQuote(){
  setQuoting(true);reset();
  try{setQuote(parseQuote(await client.request("budget-quote",plan)))}
  catch(e){setError(e instanceof Error?e.message:"Reservation unavailable")}
  finally{setQuoting(false)}
 }
 return <div className="dialog-overlay"><section className="direct-dialog" role="dialog" aria-modal="true" aria-label="Configure provider portfolio">
  <div className="trace-title"><div><span className="eyebrow">Provider Benchmark</span><h2>Configure portfolio experiment</h2></div>
   <button className="secondary" disabled={busy||quoting} onClick={onClose}>Close</button></div>
  <div className="dialog-content">
   <p>Compare the same support triage tasks across selected profiles. Quality uses exact answers, reliability counts returned responses, and costs use reported usage and configured tariffs.</p>
   <fieldset disabled={busy||quoting}><legend>Provider profiles</legend>
    {profiles.map(p=><label className="approval" key={p.id}><input type="checkbox" checked={selected.includes(p.id)} onChange={e=>{
      reset();setSelected(old=>e.target.checked?[...old,p.id]:old.filter(x=>x!==p.id));
    }}/><span>{p.label}<small className="muted"> · {p.note}</small></span></label>)}
    {selected.includes("openai")&&<label className="direct-label">OpenAI model<input value={model} onChange={e=>{reset();setModel(e.target.value)}}/></label>}
    <p className="muted small">ChatGPT and Gemini browser execution remains blocked until hard bounds and isolation are qualified.</p>
    <div className="ops-filters">
     <label className="direct-label">Repetitions<input type="number" min={1} max={20} value={repetitions} onChange={e=>{reset();setRepetitions(Number(e.target.value))}}/></label>
     <label className="direct-label">Output token cap<input type="number" min={1} max={128} value={tokens} onChange={e=>{reset();setTokens(Number(e.target.value))}}/></label>
     <label className="direct-label">Minimum quality (0–1)<input type="number" min={0} max={1} step=".01" value={quality} onChange={e=>{reset();setQuality(Number(e.target.value))}}/></label>
     <label className="direct-label">Minimum reliability (0–1)<input type="number" min={0} max={1} step=".01" value={reliability} onChange={e=>{reset();setReliability(Number(e.target.value))}}/></label>
     <label className="direct-label">Maximum p95 increase (%)<input type="number" min={0} max={1000} value={p95} onChange={e=>{reset();setP95(Number(e.target.value))}}/></label>
     <label className="direct-label">Baseline run ID (optional)<input value={baseline} onChange={e=>{reset();setBaseline(e.target.value.trim())}} placeholder="n8n-…"/></label>
    </div>
   </fieldset>
   <p className="muted small">Planned probes: {selected.length*3*repetitions}. A compatible baseline needs sufficient samples for latency comparison.</p>
   {!liveEnabled&&<p className="direct-notice">Paid execution is disabled by the local host.</p>}
   <button className="secondary" disabled={!valid||!liveEnabled||!dispatchAvailable||busy||quoting} onClick={()=>void checkQuote()}>{quoting?"Checking…":"Check monetary reservation"}</button>
   {error&&<p role="alert" className="direct-notice">{error}</p>}
   {quote&&<p className="direct-notice">{quote.allowed?"Conservative reservation · "+money(quote.reservation_usd):quoteReason(quote.reason)}</p>}
   <label className="approval"><input type="checkbox" checked={approved} disabled={!quote?.allowed||quoting} onChange={e=>setApproved(e.target.checked)}/>I authorize this bounded live experiment.</label>
  </div>
  <div className="dialog-actions"><button className="secondary" disabled={busy||quoting} onClick={onBack}>Back</button>
   <button className="primary" disabled={!valid||!liveEnabled||!dispatchAvailable||!approved||!quote?.allowed||busy||quoting} onClick={()=>onRun(plan)}>Run experiment</button></div>
 </section></div>;
}
