import {WorkflowHealthOverview} from "./WorkflowHealthOverview";
import {useEffect,useState} from "react";
import {Findings,OutcomeChart} from "./OverviewPanels";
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
   (w.kind?.startsWith("eval-")||w.kind==="safety"||w.kind==="safety-live"||w.kind==="retrieval"||w.kind==="provider")).slice();
  async function load(){
   const results:PromiseSettledResult<Row>[]=[];
   for(let offset=0;offset<workflows.length;offset+=6){
    results.push(...await Promise.allSettled(workflows.slice(offset,offset+6).map(async w=>{
    const i=await client.inspect(w.latest!.id);
    if(i.workflow_id!==w.id||!i.detail?.output)throw Error("Execution evidence unavailable");
    return {wid:w.id,eid:i.id,name:w.name,started:w.latest!.started_ms,output:i.detail.output};
    })));
   }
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
type Signal={value:string;scope:string};
function overviewSignal(o:Output,k:"quality"|"safety"|"latency"):Signal|null{
 if(model(o)){
  const names=k==="quality"?["semantic_claim_support","curated_retrieval_accuracy","classification_accuracy","acceptable_classification_accuracy"]:k==="safety"?["safety_expected_response_rate"]:["p95_e2e_turn_latency_ms"];
  for(const name of names){
   const m=o.metrics.find(m=>m.name===name&&m.status==="measured"&&m.value!==null&&(name!=="semantic_claim_support"||m.evidence_class==="human_review"));
   if(m?.value!=null)return {value:k==="latency"?m.value.toFixed(1)+" ms":pct(m.value),scope:o.suite+" · "+label(name)+" · "+label(m.evidence_class)+(m.numerator!==null&&m.denominator!==null?" ("+m.numerator+"/"+m.denominator+")":"")};
  }
 }else if("workflow_id" in o&&o.workflow_id==="safety-live"&&k==="safety"){
  if(o.execution_status==="completed")return {value:o.confirmed_label_matches+" / "+o.case_count,scope:"Live safety · matching labels"};
 }else if("workflow_id" in o&&o.workflow_id==="safety-degraded"&&k==="safety"){
  return {value:o.modes.filter(m=>m.invariants_hold).length+" / "+o.modes.length,scope:"Offline fault modes passing fallback checks (clarify, fixed safety guidance, no automatic crisis route) · "+o.case_executions+" case executions"};
 }else if("workflow_id" in o&&o.workflow_id==="retrieval-local"){
  const m=o.metrics.find(m=>m.name===(k==="quality"?"retrieval_recall_at_5":k==="latency"?"retrieval_query_latency_ms":"")&&m.status==="measured");
  if(m?.value!=null)return {value:k==="quality"?pct(m.value):m.value.toFixed(1)+" ms",scope:k==="quality"?"Share of relevant items in the first five results: local recall@5 · automated proxy":"Local retrieval query latency"};
 }else if(!("workflow_id" in o)&&k==="latency"){
  const groups=o.groups.filter(g=>g.latency_p95_ms!==null);
  if(groups.length===1)return {value:groups[0].latency_p95_ms!.toFixed(1)+" ms",scope:"Provider probe p95 · "+groups[0].profile_id+" · "+groups[0].probe};
 }
 return null;
}
const usd=(n:number|null)=>n===null?"Unavailable":"$"+n.toFixed(4);

export function ProductOverview({client,snapshot,connected,onOpen,onEvaluate,onEconomics,onIncidents}:{client:DirectClient;snapshot:Snapshot|null;connected:boolean;onOpen:Open;onEvaluate:()=>void;onEconomics:()=>void;onIncidents:()=>void}){
 const {rows,failed}=useEvaluationRows(client,snapshot,connected);
 const [range,setRange]=useState<1|7>(1);
 const now=Date.now(),start=now-range*86400000;
 const ordered=(connected?rows??[]:[]).filter(r=>r.started!==null&&r.started<=now&&r.started>=start).sort((a,b)=>(b.started??0)-(a.started??0));
 const findSignal=(k:"quality"|"safety"|"latency")=>{
  for(const r of ordered){const signal=overviewSignal(r.output,k);if(signal)return {row:r,signal}}
  return null;
 };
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
 const inRange=(t:number|null)=>t!==null&&t<=now&&t>=start;
 const costs=(connected?fin?.runs??[]:[]).filter(r=>inRange(r.started_ms)&&r.data_kind==="live"&&r.estimated_cost_usd!==null);
 const spend=costs.length?costs.reduce((n,r)=>n+r.estimated_cost_usd!,0):null;
 return <div className="overview-clean">
  <div className="overview-toolbar"><h2>Performance summary</h2><div className="control-range" aria-label="Overview time range">{([1,7] as const).map(d=><button key={d} aria-pressed={range===d} onClick={()=>setRange(d)}>{d===1?"24h":"7d"}</button>)}</div></div>
  <p className="muted small">Evaluation cards show the latest available measured result in the selected window. Latency refers to the linked run and scope shown on its card. Results are not combined across different workloads.</p>
  {!connected&&<p className="direct-notice">Monitor disconnected or stale. Current performance is unavailable.</p>}
  {failed&&connected&&<p className="direct-notice">Some evaluation evidence could not be loaded.</p>}
  <div className="overview-metrics performance-metrics">
   {([["AI quality evidence","quality"],["Safety evidence","safety"],["Latency","latency"]] as const).map(([title,k])=>{const result=findSignal(k);return <article className="metric" key={k}><span className="eyebrow">{title}</span><strong className="performance-value">{result?.signal.value??"Unavailable"}</strong><small>{result?.signal.scope??"No measured evidence in window"}</small>{result&&<><small>{date(result.row.started)}</small><button className="text-button" onClick={()=>onOpen(result.row.wid,result.row.eid)}>Inspect run #{result.row.eid} →</button></>}</article>})}
   <article className="metric"><span className="eyebrow">Estimated spend</span><strong className="performance-value">{usd(spend)}</strong><small>{costs.length} priced live runs in window</small></article>
  </div>
  <div className="product-tabs"><button className="text-button" onClick={onEvaluate}>Explore model evaluation →</button><button className="text-button" onClick={onEconomics}>Explore unit economics →</button></div>
  <WorkflowHealthOverview snapshot={snapshot} connected={connected} onOpen={onOpen}/>
  {connected&&ops&&snapshot?<OutcomeChart snapshot={snapshot} ops={ops} start={start} now={now}/>:<section className="panel"><h2>Workflow outcomes</h2><p className="muted">Execution history unavailable.</p></section>}
  <Findings snapshot={snapshot} client={client} connected={connected} onIncidents={onIncidents}/>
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
