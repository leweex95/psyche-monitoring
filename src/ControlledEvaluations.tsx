import {useEffect,useState} from "react";
import type {DirectClient,EvaluationSuite} from "./direct";
import {controlledDelta,type ControlledHistory,type ControlledMetric,type ControlledReport} from "./controlled";

const fmt=(n:number|null)=>n===null?"Unavailable":n.toLocaleString("en-US",{maximumFractionDigits:4});
const date=(n:number|null)=>n===null?"—":new Date(n).toLocaleString();
const pretty=(s:string)=>s.replaceAll("_"," ");
function Metrics({metrics,report,baseline}:{metrics:ControlledMetric[];report?:ControlledReport;baseline?:ControlledReport|null}){
 return metrics.length?<div className="table-scroll"><table aria-label={report?"Aggregate evaluation metrics":"Case evaluation metrics"}><thead><tr><th>Metric</th><th>Value</th><th>Unit</th><th>Evidence</th><th>Measurement</th>{baseline&&<th>Change vs baseline</th>}</tr></thead><tbody>{metrics.map(m=>{const delta=report&&baseline?controlledDelta(report,baseline,m):null;return <tr key={m.name}><th>{pretty(m.name)}</th><td>{fmt(m.value)}</td><td>{m.unit??"—"}</td><td>{pretty(m.evidence_class)}</td><td>{pretty(m.status)}{m.observations!==null&&<small>{m.observations} / {m.expected_observations??"?"} observations</small>}</td>{baseline&&<td>{delta===null?"Not comparable":(delta>0?"+":"")+fmt(delta)}</td>}</tr>})}</tbody></table></div>:<p className="direct-empty muted">No observed metrics.</p>;
}
export function ControlledEvaluations({client,suites}:{client:DirectClient;suites:EvaluationSuite[]|null}){
 const [history,setHistory]=useState<ControlledHistory|null>(null),[error,setError]=useState(""),[actionError,setActionError]=useState("");
 const [chosen,setChosen]=useState(""),[authorized,setAuthorized]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const [selected,setSelected]=useState(""),[report,setReport]=useState<ControlledReport|null>(null),[detailError,setDetailError]=useState("");
 const [baselineId,setBaselineId]=useState(""),[baseline,setBaseline]=useState<ControlledReport|null>(null),[baselineError,setBaselineError]=useState("");
 const [caseIndex,setCaseIndex]=useState(1),[generation,setGeneration]=useState(0);
 useEffect(()=>{let stopped=false;let timer:ReturnType<typeof setTimeout>;
  async function load(){try{const next=await client.controlledHistory();if(!stopped){setHistory(next);setError("")}}catch(e){if(!stopped)setError(e instanceof Error?e.message:"History unavailable")}finally{if(!stopped)timer=setTimeout(load,3000)}}
  void load();return()=>{stopped=true;clearTimeout(timer)};
 },[client,generation]);
 const run=history?.runs.find(r=>r.id===selected);
 useEffect(()=>{setReport(null);setBaseline(null);setBaselineId("");setBaselineError("");setCaseIndex(1);setDetailError("");if(!run?.output_available)return;let stopped=false;client.controlledDetail(run.id).then(r=>{if(!stopped){if(!r||r.suite!==run.suite||r.run_status!==run.state)setDetailError("Result identity or status mismatch");else setReport(r)}}).catch(e=>{if(!stopped)setDetailError(e instanceof Error?e.message:"Result unavailable")});return()=>{stopped=true}},[client,run?.id,run?.state,run?.suite,run?.output_available]);
 useEffect(()=>{setBaseline(null);setBaselineError("");if(!baselineId||!report)return;let stopped=false;client.controlledDetail(baselineId).then(r=>{if(!stopped){if(!r||r.compatibility_key!==report.compatibility_key||r.suite!==report.suite||r.run_status!=="completed"||report.run_status!=="completed")setBaselineError("Baseline is incompatible with this workload/configuration.");else setBaseline(r)}}).catch(e=>{if(!stopped)setBaselineError(e instanceof Error?e.message:"Baseline unavailable")});return()=>{stopped=true}},[client,baselineId,report]);
 const available=suites?.filter(s=>s.monitor_dispatch_supported)??[];
 const suite=available.find(s=>s.id===chosen);
 const running=history?.runs.some(r=>r.state==="running")??false;
 async function launch(){if(!suite||!authorized||busy||running||!history||error)return;setBusy(true);setActionError("");setNotice("");setAuthorized(false);try{const id=await client.startControlled(suite.id);setSelected(id);setNotice("Controlled run accepted. Waiting for observed execution status.");setGeneration(n=>n+1)}catch(e){setActionError(e instanceof Error?e.message:"Dispatch unavailable")}finally{setBusy(false)}}
 const activeCase=report?.cases.find(c=>c.index===caseIndex);
 return <>
 <section className="panel direct-settings"><h2>Run a controlled evaluation</h2><p className="direct-notice">Frozen synthetic inputs and controlled providers. No live model calls. Results measure the evaluator and control flow, not clinical or model quality. Separate from n8n execution.</p>
 <label className="direct-label">Controlled suite<select value={chosen} onChange={e=>{setChosen(e.target.value);setAuthorized(false)}}><option value="">Select a supported suite</option>{available.map(s=><option key={s.id} value={s.id}>{s.id}</option>)}</select></label>
 <div className="facts"><dt>Server bounds</dt><dd>100 cases · 5,000 logical requests · 20M estimated tokens · 300s · $0 estimated budget</dd><dt>Concurrency</dt><dd>One controlled run at a time</dd></div>
 <label className="approval"><input type="checkbox" checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/>I authorize this controlled evaluation of frozen synthetic inputs.</label>
 <button className="primary" disabled={!suite||!authorized||busy||running||!history||!!error} onClick={()=>void launch()}>{busy?"Dispatching…":running?"Controlled run active":"Run controlled evaluation"}</button>
 {actionError&&<p role="alert" className="message error">{actionError}</p>}{notice&&<p role="status" className="direct-notice">{notice}</p>}</section>
 <section className="panel"><div className="trace-title"><div><h2>Controlled evaluation history</h2><p className="muted small">Local persisted execution status and validated result availability.</p></div><span className={"status "+(error||!history?"unsupported":"neutral")}>{error||!history?"Unavailable / stale":"Controlled evidence"}</span></div>
 {error&&<p role="alert" className="direct-notice">Evaluation history unavailable or stale. {error}</p>}
 {history?.runs.length?<><div className="table-scroll"><table aria-label="Controlled evaluation history"><thead><tr><th>Run</th><th>Suite</th><th>State</th><th>Started</th><th>Finished</th><th>Evidence</th></tr></thead><tbody>{history.runs.map(r=><tr key={r.id} className={r.id===selected?"selected-row":""}><th><button className="text-button" onClick={()=>setSelected(r.id)} aria-label={"Inspect controlled run "+r.id}>{r.id.slice(0,13)}…</button></th><td>{r.suite}</td><td>{pretty(r.state)}</td><td>{date(r.started_ms)}</td><td>{date(r.finished_ms)}</td><td>{r.output_available?"Validated":"Unavailable"}</td></tr>)}</tbody></table></div><p className="muted small">{history.runs.length} retained runs · limit {history.history_limit}</p></>:<p className="direct-empty muted">{history?"No observed controlled runs.":"Awaiting history."}</p>}</section>
 {run&&<section className="panel"><h2>Controlled run: {run.suite}</h2><p className="muted small">{run.id} · {pretty(run.state)}. Completed means evaluation processing finished, not that every criterion passed.</p>
 {detailError?<p role="alert" className="direct-notice">{detailError}</p>:!report?<p className="direct-empty muted">{run.output_available?"Loading validated evidence…":"No validated result for this run."}</p>:<>
 <div className="ops-metrics">{[["Planned cases",report.case_count],["Completed",report.counts.completed],["Failed",report.counts.failed],["Cancelled",report.counts.cancelled],["Unobserved",report.counts.unobserved],["Started",report.counts.started]].map(([label,value])=><article className="metric" key={label}><div className="eyebrow">{label}</div><strong className="metric-value">{value}</strong></article>)}</div>
 <details><summary>Workload provenance and estimated budget</summary><dl className="facts"><dt>Evaluator</dt><dd>{report.evaluator_version}</dd><dt>Dataset SHA-256</dt><dd>{report.dataset_sha256}</dd><dt>Compatibility key</dt><dd>{report.compatibility_key}</dd>{Object.entries(report.budget).map(([k,v])=><div className="ops-fact-pair" key={k}><dt>{pretty(k)}</dt><dd>{fmt(v)}</dd></div>)}{Object.entries(report.estimate).map(([k,v])=><div className="ops-fact-pair" key={k}><dt>Estimate: {pretty(k)}</dt><dd>{fmt(v)}</dd></div>)}</dl></details>
 <div className="direct-compare"><label className="direct-label">Compare controlled baseline<select value={baselineId} onChange={e=>setBaselineId(e.target.value)}><option value="">No baseline</option>{history?.runs.filter(r=>r.id!==selected&&r.suite===report.suite&&r.output_available&&r.state==="completed"&&report.run_status==="completed").map(r=><option key={r.id} value={r.id}>{date(r.started_ms)} · {r.id.slice(0,13)}</option>)}</select></label><p className="muted small">Only identical workload/configuration and compatible measured metrics are compared. No pass/fail thresholds are assumed.</p>{baselineError&&<p role="alert" className="direct-notice">{baselineError}</p>}</div>
 <h3>Aggregate metrics</h3><Metrics metrics={report.metrics} report={report} baseline={baseline}/>
 <h3 className="ops-case-heading">Case-level evidence</h3><label className="direct-label">Inspect case<select value={caseIndex} onChange={e=>setCaseIndex(Number(e.target.value))}>{report.cases.map(c=><option key={c.index} value={c.index}>Case {c.index} · {pretty(c.status)}</option>)}</select></label>
 {activeCase&&<><p className="muted small">Case {activeCase.index} · {pretty(activeCase.status)} · Duration {fmt(activeCase.duration_ms)} ms. Source text and raw traces are excluded.</p><Metrics metrics={activeCase.metrics}/></>}
 </>}</section>}
 </>;
}
