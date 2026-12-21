import {useEffect,useState} from "react";
import {WorkflowHealthOverview} from "./WorkflowHealthOverview";
import type {DirectClient,Snapshot,Output} from "./direct";
import {compatibleModelEvaluation,modelMetricDelta,type ModelEvaluation} from "./modelEvaluation";

export const sections=["Product Overview","Model Evaluation","Unit Economics","Operations"] as const;
export type Section=typeof sections[number];
type Row={wid:string;eid:string;name:string;started:number|null;output:Output};
type Open=(wid:string,eid?:string)=>void;
const model=(o:Output):o is ModelEvaluation=>"workflow_id" in o&&o.workflow_id==="model-evaluation";
const pct=(v:number)=>(v*100).toFixed(1)+"%";
const date=(v:number|null)=>v===null?"Time unavailable":new Date(v).toLocaleString();
const label=(s:string)=>s.replaceAll("_"," ");

function useEvaluationRows(client:DirectClient,snapshot:Snapshot|null,connected:boolean){
 const [rows,setRows]=useState<Row[]|null>(null),[failed,setFailed]=useState(false);
 const key=JSON.stringify((snapshot?.workflows??[]).map(w=>[w.id,w.latest?.id,w.latest?.output_available,w.latest?.data_kind]));
 useEffect(()=>{
  let stopped=false;let timer:ReturnType<typeof setTimeout>;
  setRows(null);setFailed(false);
  if(!connected||!snapshot)return;
  const workflows=snapshot.workflows.filter(w=>w.latest?.output_available&&w.latest.data_kind!=="fixture"&&
   (w.kind?.startsWith("eval-")||w.kind==="safety"||w.kind==="safety-live"||w.kind==="retrieval"||w.kind==="provider")).slice(0,30);
  async function load(){
   const results=await Promise.allSettled(workflows.map(async w=>{
    const i=await client.inspect(w.latest!.id);
    if(i.workflow_id!==w.id||!i.detail?.output)throw Error("Execution evidence unavailable");
    return {wid:w.id,eid:i.id,name:w.name,started:w.latest!.started_ms,output:i.detail.output};
   }));
   if(stopped)return;
   setFailed(results.some(r=>r.status==="rejected"));
   setRows(results.flatMap(r=>r.status==="fulfilled"?[r.value]:[]));
   timer=setTimeout(load,15000);
  }
  void load();return()=>{stopped=true;clearTimeout(timer)};
 },[client,connected,key]);
 return {rows,failed};
}
function signals(o:Output){
 let quality="Unavailable",safety="Unavailable",latency="Unavailable";
 if(model(o)){
  const q=o.metrics.find(m=>m.name==="semantic_claim_support"&&m.evidence_class==="human_review"&&m.status==="measured");
  const proxy=o.metrics.find(m=>["curated_retrieval_accuracy","classification_accuracy","acceptable_classification_accuracy"].includes(m.name)&&m.status==="measured"&&m.value!==null);
  if(q?.value!=null)quality=pct(q.value)+" · reviewed";
  else if(proxy?.value!=null)quality=pct(proxy.value)+" · "+label(proxy.name)+" (proxy)";
  const l=o.metrics.find(m=>m.name==="p95_e2e_turn_latency_ms"&&m.status==="measured"&&m.value!==null);
  if(l?.value!=null)latency=l.value.toFixed(1)+" ms";
  const s=o.metrics.find(m=>m.name==="safety_expected_response_rate"&&m.status==="measured"&&m.value!==null);
  if(s?.value!=null)safety=pct(s.value)+" · expected responses";
 }else if("workflow_id" in o&&o.workflow_id==="safety-live"){
  safety=o.execution_status==="completed"?o.confirmed_label_matches+" / "+o.case_count+" label matches · "+o.missed_crises+" missed crises":"Incomplete";
 }else if("workflow_id" in o&&o.workflow_id==="safety-degraded"){
  safety=o.modes.filter(m=>m.invariants_hold).length+" / "+o.modes.length+" controlled modes";
 }else if("workflow_id" in o&&o.workflow_id==="retrieval-local"){
  const q=o.metrics.find(m=>m.name==="retrieval_recall_at_5"&&m.status==="measured");
  if(q?.value!=null)quality=pct(q.value)+" · recall@5 proxy";
  const l=o.metrics.find(m=>m.name==="retrieval_query_latency_ms"&&m.status==="measured");
  if(l?.value!=null)latency=l.value.toFixed(1)+" ms · retrieval";
 }else if(!("workflow_id" in o)){
  const samples=o.groups.filter(g=>g.latency_p95_ms!==null);
  if(samples.length===1)latency=samples[0].latency_p95_ms!.toFixed(1)+" ms · probe";
 }
 return {quality,safety,latency};
}
const usd=(n:number|null)=>n===null?"Unavailable":"$"+n.toFixed(4);

export function ProductOverview({client,snapshot,connected,onOpen,onEvaluate,onEconomics,onIncidents}:{client:DirectClient;snapshot:Snapshot|null;connected:boolean;onOpen:Open;onEvaluate:()=>void;onEconomics:()=>void;onIncidents:()=>void}){
 const {rows,failed}=useEvaluationRows(client,snapshot,connected);
 const [range,setRange]=useState<1|7>(1);
 const recent=(rows??[]).filter(r=>r.started!==null&&r.started<=Date.now()&&r.started>=Date.now()-range*86400000);
 const ordered=[...recent].sort((a,b)=>(b.started??0)-(a.started??0));
 const findSignal=(k:"quality"|"safety"|"latency")=>ordered.find(r=>signals(r.output)[k]!=="Unavailable");
 const quality=findSignal("quality"),safety=findSignal("safety"),latency=findSignal("latency");
 const [fin,setFin]=useState<Awaited<ReturnType<DirectClient["finops"]>>|null>(null);
 const [ops,setOps]=useState<Awaited<ReturnType<DirectClient["operations"]>>|null>(null);
 useEffect(()=>{
  let stopped=false;let timer:ReturnType<typeof setTimeout>;setFin(null);setOps(null);
  if(!connected)return;
  async function load(){
   const [f,o]=await Promise.allSettled([client.finops(),client.operations()]);
   const fresh=(v:{connected:boolean;last_sync_ms:number|null})=>v.connected&&v.last_sync_ms!==null&&Date.now()-v.last_sync_ms<25000;
   if(stopped)return;
   setFin(f.status==="fulfilled"&&fresh(f.value)?f.value:null);
   setOps(o.status==="fulfilled"&&fresh(o.value)?o.value:null);
   timer=setTimeout(load,10000);
  }
  void load();return()=>{stopped=true;clearTimeout(timer)};
 },[client,connected]);
 const inRange=(t:number|null)=>t!==null&&t<=Date.now()&&t>=Date.now()-range*86400000;
 const costs=(fin?.runs??[]).filter(r=>inRange(r.started_ms)&&r.data_kind==="live"&&r.estimated_cost_usd!==null);
 const spend=costs.length?costs.reduce((n,r)=>n+r.estimated_cost_usd!,0):null;
 const days=new Map<string,{success:number;failed:number;other:number}>();
 for(const e of ops?.executions??[]){
  if(!inRange(e.started_ms))continue;
  const day=new Date(e.started_ms!).toISOString().slice(0,10),v=days.get(day)??{success:0,failed:0,other:0};
  if(e.status==="success")v.success++;else if(["error","crashed","canceled"].includes(e.status))v.failed++;else v.other++;
  days.set(day,v);
 }
 const peak=Math.max(1,...[...days.values()].map(d=>d.success+d.failed+d.other));
 const alerts=connected?(snapshot?.alerts??[]).filter(a=>a.alert.status!=="resolved"):[];
 return <div className="overview-clean">
  <div className="overview-toolbar"><h2>Performance summary</h2><div className="control-range" aria-label="Overview time range">{([1,7] as const).map(d=><button key={d} aria-pressed={range===d} onClick={()=>setRange(d)}>{d===1?"24h":"7d"}</button>)}</div></div>
  {!connected&&<p className="direct-notice">Monitor disconnected or stale. Current performance is unavailable.</p>}
  {failed&&connected&&<p className="direct-notice">Some evaluation evidence could not be loaded.</p>}
  <div className="overview-metrics performance-metrics">
   {([["AI quality","quality",quality],["Safety","safety",safety],["Latency","latency",latency]] as const).map(([title,k,r])=><article className="metric" key={k}><span className="eyebrow">{title}</span><strong className="performance-value">{r?signals(r.output)[k]:"Unavailable"}</strong>{r?<button className="text-button" onClick={()=>onOpen(r.wid,r.eid)}>Run #{r.eid}</button>:<small>No matched evidence</small>}</article>)}
   <article className="metric"><span className="eyebrow">Estimated spend</span><strong className="performance-value">{usd(spend)}</strong><small>{costs.length} priced runs</small></article>
  </div>
  <div className="product-tabs"><button className="text-button" onClick={onEvaluate}>Explore model evaluation →</button><button className="text-button" onClick={onEconomics}>Explore unit economics →</button></div>
  <WorkflowHealthOverview snapshot={snapshot} connected={connected} onOpen={onOpen}/>
  <section className="panel"><h2>Observed execution outcomes</h2><p className="muted small">Recorded workflow outcomes by UTC start date.</p>
   {days.size?<div className="ops-daily">{[...days].sort(([a],[b])=>a.localeCompare(b)).map(([day,d])=><div key={day}><span>{day}</span><div className="ops-distribution">{(["success","failed","other"] as const).map(k=><span key={k} className={"ops-segment "+(k==="failed"?"failure":k==="other"?"unknown":"success")} style={{width:100*d[k]/peak+"%"}} title={k+": "+d[k]}/>)}</div><span>{d.success+d.failed+d.other}</span></div>)}</div>:<p className="muted">Execution trend unavailable.</p>}
  </section>
  <section className="panel"><div className="trace-title"><h2>Actionable findings</h2><button className="text-button" onClick={onIncidents}>Incident history →</button></div>
   {alerts.length?<div className="overview-failures">{alerts.slice(0,5).map(a=><button key={a.id} onClick={()=>onOpen(a.workflow_id,a.id)}><span><strong>{label(a.alert.kind)}</strong><small>{a.alert.message}</small></span><span>Inspect →</span></button>)}</div>:<p className="muted">{connected?"No open alerts observed.":"Alert state unavailable."}</p>}
  </section>
 </div>;
}

export function EvaluationResults({client,snapshot,connected,onOpen}:{client:DirectClient;snapshot:Snapshot|null;connected:boolean;onOpen:Open}){
 const {rows,failed}=useEvaluationRows(client,snapshot,connected);
 const [selected,setSelected]=useState(""),[baseline,setBaseline]=useState(""),[metric,setMetric]=useState("");
 const current=rows?.find(r=>r.eid===selected);
 const [history,setHistory]=useState<Awaited<ReturnType<DirectClient["history"]>>>([]);
 const [old,setOld]=useState<ModelEvaluation|null>(null),[error,setError]=useState("");
 useEffect(()=>{
  let stopped=false;setHistory([]);setBaseline("");setOld(null);setError("");
  if(!current||!connected)return;
  client.history(current.wid).then(items=>{
   if(stopped)return;
   const fingerprint=items.find(e=>e.id===current.eid)?.workflow_fingerprint;
   setHistory(items.filter(e=>e.id!==current.eid&&e.output_available&&e.data_kind==="live"&&e.status==="success"&&!!fingerprint&&e.workflow_fingerprint===fingerprint));
  }).catch(()=>{if(!stopped)setError("Historical executions unavailable.")});
  return()=>{stopped=true};
 },[client,current?.wid,current?.eid,connected]);
 useEffect(()=>{
  let stopped=false;setOld(null);setError("");
  if(!baseline)return;
  client.inspect(baseline).then(i=>{
   if(stopped)return;
   const o=i.detail?.output;
   if(!o||!model(o)){setError("Baseline output unavailable.");return}
   setOld(o);
  }).catch(()=>{if(!stopped)setError("Baseline output unavailable.")});
  return()=>{stopped=true};
 },[client,baseline]);
 const candidate=current&&model(current.output)?current.output:null;
 const compatible=!!candidate&&!!old&&compatibleModelEvaluation(candidate,old);
 const metrics=compatible?candidate!.metrics:[];
 const chosen=metrics.find(m=>m.name===metric)??metrics[0];
 const delta=compatible&&chosen?modelMetricDelta(candidate!,old!,chosen):null;
 return <div className="overview-clean">
  <section className="panel"><h2>Evaluation results</h2><p className="muted small">Latest validated execution per discovered evaluation workflow.</p>
   {!connected?<p className="direct-notice">Evaluation evidence unavailable while disconnected.</p>:rows===null?<p className="muted">Loading evaluation evidence…</p>:rows.length?<div className="table-scroll"><table aria-label="Evaluation results"><thead><tr><th>Evaluation</th><th>Quality</th><th>Safety</th><th>Latency</th><th>Observed</th><th>Evidence</th></tr></thead><tbody>{rows.map(r=>{const s=signals(r.output);return <tr key={r.eid}><th>{r.name}<small>#{r.eid}</small></th><td>{s.quality}</td><td>{s.safety}</td><td>{s.latency}</td><td>{date(r.started)}</td><td><button className="text-button" onClick={()=>onOpen(r.wid,r.eid)}>Inspect →</button>{model(r.output)&&<button className="text-button" onClick={()=>setSelected(r.eid)}>Compare</button>}</td></tr>})}</tbody></table></div>:<p className="muted">No validated evaluation outputs observed.</p>}
   {failed&&<p role="status" className="direct-notice">Some execution evidence is unavailable.</p>}
  </section>
  {current&&candidate&&<section className="panel"><div className="trace-title"><h2>Compare run #{current.eid}</h2><button className="secondary" onClick={()=>setSelected("")}>Close comparison</button></div>
   <label className="direct-label">Historical baseline<select value={baseline} onChange={e=>setBaseline(e.target.value)}><option value="">Select execution</option>{history.map(e=><option key={e.id} value={e.id}>#{e.id} · {date(e.started_ms)}</option>)}</select></label>
   {!history.length&&<p className="muted">No matching historical definitions observed.</p>}
   {old&&!compatible&&<p className="direct-notice">Existing evaluation contracts differ. Inspect the runs for provenance.</p>}
   {error&&<p role="status">{error}</p>}
   {compatible&&chosen&&<><label className="direct-label">Metric<select value={chosen.name} onChange={e=>setMetric(e.target.value)}>{metrics.map(m=><option key={m.name} value={m.name}>{label(m.name)}</option>)}</select></label><p>{delta===null?"Change unavailable · matching measured coverage required":"Candidate change: "+delta.toFixed(4)+" "+chosen.unit}</p></>}
  </section>}
 </div>;
}
