import React, {useEffect,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import {BarChart,Bar,XAxis,YAxis,Tooltip,ResponsiveContainer,Legend,LineChart,Line} from "recharts";
import {RemotePanel} from "./RemotePanel";
import {LocalPanel} from "./LocalPanel";
import {isLocalOperator} from "./local";
import {parseImport,mergeReports,eligibleRate,displayDecision,compatible,runTime,type Report,type Group} from "./report";
import {connectLocal} from "./local";
import {WORKFLOWS,emptyObservation,readLocalCatalog,readPublicObservation,type WorkflowId,type WorkflowObservation} from "./catalog";
import {WorkflowCatalog,LatestExecution} from "./WorkflowCatalog";
import {SafetyPanel} from "./SafetyPanel";
import {DirectConsole} from "./DirectConsole";
import "./style.css";

const palette:Record<string,string>={passed:"#37c69b",failed:"#fa777b",unsupported:"#e9b65f",blocked:"#a98beb",missing:"#788499",executor_error:"#fa777b",indeterminate:"#a98beb"};
const fmt=(n:number|null,digits=0)=>n===null?"—":n.toLocaleString("en-US",{maximumFractionDigits:digits});
const pct=(n:number|null)=>n===null?"—":(n*100).toFixed(1)+"%";
const date=(r:Report)=>runTime(r)?new Date(runTime(r)).toLocaleString():"Unknown time";
const probeName=(s:string)=>(({generation:"Generation",streaming:"Streaming",structured:"Structured output"} as Record<string,string>)[s]??s);
const groupStatus=(g:Group)=>g.statuses.passed===g.planned?"pass":g.statuses.unsupported===g.planned?"unsupported":(g.statuses.failed??0)>0?"fail":"mixed";
const label=(s:string)=>s.replaceAll("_"," ");
function Metric({name,value,detail}:{name:string;value:string;detail:string}){return <article className="metric"><div className="eyebrow">{name}</div><div className="metric-value">{value}</div><div className="muted small">{detail}</div></article>}
function Status({status,children}:{status:string;children:React.ReactNode}){return <span className={"status "+status}>{children}</span>}
function Panel({id,title,sub,children}:{id?:string;title:string;sub?:string;children:React.ReactNode}){return <section className="panel" id={id}><div className="panel-heading"><h2>{title}</h2>{sub&&<p>{sub}</p>}</div>{children}</section>}
function Dashboard(){
 const privateLocal=isLocalOperator();
 const ExecutionPanel=privateLocal?LocalPanel:RemotePanel;
 const [reports,setReports]=useState<Report[]>([]);
 const reportsRef=useRef<Report[]>([]);
 const replaceReports=(next:Report[])=>{reportsRef.current=next;setReports(next)};
 const [selected,setSelected]=useState("");
 const [compareId,setCompareId]=useState("");
 const [modeFilter,setModeFilter]=useState("all");
 const [workflow,setWorkflow]=useState<WorkflowId>("provider-reliability");
 const [safetyVisited,setSafetyVisited]=useState(false);
 function chooseWorkflow(id:WorkflowId){if(id==="safety-degraded")setSafetyVisited(true);setWorkflow(id)}
 const [observations,setObservations]=useState<WorkflowObservation[]>(WORKFLOWS.map(w=>emptyObservation(w.id)));
 const [catalogToken,setCatalogToken]=useState("");
 const [catalogLoading,setCatalogLoading]=useState(false);
 const [catalogLast,setCatalogLast]=useState<number|null>(null);
 const refreshRef=useRef<()=>void>(()=>{});
 const observation=observations.find(o=>o.id===workflow)??emptyObservation(workflow);
 useEffect(()=>{
  let stopped=false;let timer:ReturnType<typeof setTimeout>;let inFlight=false;let session="";
  async function check(){
   if(stopped||inFlight)return;inFlight=true;clearTimeout(timer);setCatalogLoading(true);
   try{
    if(privateLocal){if(!session)session=await connectLocal();const next=await readLocalCatalog(session);if(!stopped)setObservations(next)}
    else{const next=await Promise.allSettled(WORKFLOWS.map(w=>readPublicObservation(w.id,catalogToken)));if(!stopped)setObservations(old=>WORKFLOWS.map((w,i)=>{const result=next[i];return result.status==="fulfilled"?result.value:{...(old.find(o=>o.id===w.id)??emptyObservation(w.id,"unavailable")),status:old.find(o=>o.id===w.id)?.status==="loading"?"unavailable":old.find(o=>o.id===w.id)?.status??"unavailable",error:result.reason instanceof Error?result.reason.message:"Workflow unavailable"}}))}
    if(!stopped)setCatalogLast(Date.now());
   }catch(e){session="";if(!stopped)setObservations(old=>old.map(o=>({...o,status:o.status==="loading"?"unavailable":o.status,error:e instanceof Error?e.message:"Catalog unavailable"})))}
   finally{inFlight=false;if(!stopped){setCatalogLoading(false);timer=setTimeout(check,privateLocal?2000:catalogToken?12000:300000)}}
  }
  refreshRef.current=()=>void check();void check();return()=>{stopped=true;clearTimeout(timer)};
 },[privateLocal,catalogToken]);
 const [paste,setPaste]=useState("");
 const [pasteOpen,setPasteOpen]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const input=useRef<HTMLInputElement>(null);
 const active=reports.find(r=>r.run_id===selected)??reports[0]??null;
 const peers=active?reports.filter(r=>r.run_id!==active.run_id&&compatible(active,r)):[];
 const baseline=peers.find(r=>r.run_id===compareId);
 const history=reports.filter(r=>modeFilter==="all"||r.mode===modeFilter);
 const trend=active?reports.filter(r=>compatible(active,r)).slice().sort((a,b)=>runTime(a)-runTime(b)).map(r=>({name:r.run_id,success:eligibleRate(r)===null?null:eligibleRate(r)!*100})):[];
 const add=(incoming:Report[])=>{
   const merged=mergeReports(reportsRef.current,incoming);
   replaceReports(merged);setSelected(incoming[0].run_id);setCompareId("");setError("");setNotice("Imported "+incoming.length+" report"+(incoming.length===1?"":"s")+". Data stays in this browser session.");setPasteOpen(false);setPaste("");
 };
 const loadFiles=async(files:FileList|null)=>{
   if(!files?.length)return;
   try{if(files.length>100)throw Error("Select at most 100 files");const list:Report[]=[];for(const f of Array.from(files)){if(f.size>2_000_000)throw Error("Report exceeds 2 MB limit");list.push(...parseImport(await f.text()))}add(list)}catch(e){setError(e instanceof Error?e.message:"Import failed");setNotice("")}finally{if(input.current)input.current.value=""}
 };
 const importPaste=()=>{try{add(parseImport(paste))}catch(e){setError(e instanceof Error?e.message:"Import failed");setNotice("")}};
 const clear=()=>{replaceReports([]);setSelected("");setCompareId("");setNotice("Imported history cleared.");setError("")};
 const profiles=active?[...new Set(active.groups.map(g=>g.profile_id))]:[];
 const probes=active?[...new Set(active.groups.map(g=>g.probe))]:[];
 const charts=active?.groups.map(g=>({name:g.profile_id+" / "+probeName(g.probe),p50:g.latency_p50_ms,p95:g.latency_p95_ms}))??[];
 const measured=charts.filter(g=>g.p50!==null||g.p95!==null);
 return <div className="shell">
  <aside className="sidebar">
   <div className="brand"><div className="brandmark" aria-hidden="true"><svg viewBox="0 0 32 32" width="30" height="30"><path d="M4 17h6l4-9 5 17 4-8h5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg></div><div><strong>PSYCHE</strong><span>MONITORING</span></div></div>
   <div className="nav-label">WORKSPACE</div>
   <nav aria-label="Dashboard navigation"><a href="#workflows">Workflows</a>{WORKFLOWS.map(w=><button key={w.id} className={"nav-workflow "+(workflow===w.id?"nav-current":"")} onClick={()=>chooseWorkflow(w.id)}>{w.name}</button>)}{workflow==="provider-reliability"&&<><a href="#providers">Provider capabilities</a><a href="#performance">Performance</a><a href="#history">Run history</a><a href="#evidence">Evidence & gates</a></>}</nav>
   <div className="nav-label">EXECUTION</div><nav aria-label="Execution navigation"><a href={workflow==="safety-degraded"?"#safety-execution":"#execution"}>Launch experiment</a></nav>
   <div className="side-foot"><span className="privacy-dot"/> {privateLocal?"Private local operator":"Connected fixture viewer"} <p>{privateLocal?<>Loopback only.<br/>Local reports remain on this machine.</>:<>Private imports stay in memory.<br/>Only approved synthetic history is public.</>}</p><a href="https://github.com/leweex95/psyche-monitoring" target="_blank" rel="noreferrer">Source repository ↗</a></div>
  </aside>
  <main>
   <header className="top"><div><div className="eyebrow top-kicker">ENGINEERING / OBSERVABILITY</div><h1>Workflow monitoring</h1><p className="muted">Actual n8n triggers, execution state and validated outputs.</p></div><div className="actions" hidden={workflow!=="provider-reliability"}><input ref={input} type="file" accept=".json,application/json" multiple hidden onChange={e=>void loadFiles(e.target.files)}/><button className="secondary" onClick={()=>setPasteOpen(v=>!v)} aria-expanded={pasteOpen}>Paste JSON</button><button className="primary" onClick={()=>input.current?.click()}>Import reports</button></div></header>
   <section className="public-portfolio-notice"><div><strong>Public portfolio / hosted offline demonstration</strong><p>This site does not connect to your local n8n. Use the private monitor for actual instance discovery, manual executions and live provider benchmarks.</p></div><a className="secondary" href="http://127.0.0.1:8765/psyche-monitoring/" target="_blank" rel="noreferrer">Open private console ↗</a></section>
   <div id="workflows"><WorkflowCatalog observations={observations} selected={workflow} onSelect={chooseWorkflow} onRefresh={()=>refreshRef.current()} last={catalogLast} local={privateLocal} authenticated={!!catalogToken} loading={catalogLoading}/></div>
   <div className="selected-workflow-heading"><div className="eyebrow">SELECTED WORKFLOW</div><h2>{WORKFLOWS.find(w=>w.id===workflow)?.name}</h2></div>
   <LatestExecution observation={observation}/>
   <div hidden={workflow!=="provider-reliability"}>
   {pasteOpen&&<section className="paste-panel"><label htmlFor="paste">Paste report.json or n8n output array</label><textarea id="paste" value={paste} onChange={e=>setPaste(e.target.value)} placeholder="Paste benchmark JSON here" rows={6}/><div className="actions"><button className="secondary" onClick={()=>{setPasteOpen(false);setPaste("")}}>Cancel</button><button className="primary" disabled={!paste.trim()} onClick={importPaste}>Import JSON</button></div></section>}
   {error&&<div role="alert" className="message error">{error}</div>}
   {notice&&<div role="status" className="message notice">{notice}</div>}
   <ExecutionPanel onToken={setCatalogToken} onRefresh={()=>refreshRef.current()} onReports={(incoming,id)=>{if(!incoming.length)return;try{replaceReports(mergeReports(reportsRef.current,incoming));if(id){setSelected(id);refreshRef.current()}}catch(e){setError(e instanceof Error?e.message:"Could not merge synchronized reports")}}}/>
   {active?<><section id="overview" className="overview">
    <div className="runline"><div className="run-meta"><Status status={active.fixture_only?"unsupported":"neutral"}>{active.fixture_only?"ACTUAL FIXTURE · SIMULATED PROVIDER":"LIVE · CONTROLLED PROBES"}</Status><Status status={active.execution_status==="completed"?"pass":"mixed"}>{label(active.execution_status)}</Status><span className="muted small">{date(active)}</span></div>{reports.length>0&&<label className="select-label">Selected run <select aria-label="Selected run" value={active.run_id} onChange={e=>{setSelected(e.target.value);setCompareId("")}}>{reports.map(r=><option key={r.run_id} value={r.run_id}>{r.run_id}</option>)}</select></label>}</div>
    {active.fixture_only&&<div className="fixture-banner"><strong>Recorded fixture execution</strong><span> The run is real; provider outcomes are controlled simulations. No live provider calls or measured provider latency.</span></div>}
    <div className="metric-grid">
      <Metric name="Observed probes" value={active.workflow_transport?active.workflow_transport.observed+" / "+active.planned_probes:"— / "+active.planned_probes} detail={active.workflow_transport?"n8n transport coverage":"Transport not included in report"}/>
      <Metric name="Eligible success rate" value={pct(eligibleRate(active))} detail="Passed / eligible observed probes"/>
      <Metric name="Transport errors" value={fmt(active.workflow_transport?.errors??null)} detail={active.workflow_transport?"n8n execution errors":"Unavailable without n8n envelope"}/>
      <Metric name="Provider calls" value={fmt(active.logical_calls_observed)} detail={active.fixture_only?"No network calls in fixture":"Observed logical calls"}/>
      <Metric name="Actual cost" value={active.actual_cost_usd===null?"—":"$"+fmt(active.actual_cost_usd,6)} detail="Unknown is not zero"/>
    </div>
    <div className="two-col">
     <Panel title="Probe outcomes" sub="All planned probes, including unsupported or missing outcomes.">
      <div className="outcome-bar" role="img" aria-label="Probe outcome distribution">{Object.entries(active.status_counts).filter(([,n])=>n>0).map(([k,n])=><div key={k} style={{width:(n/active.planned_probes*100)+"%",background:palette[k]??"#788499"}} title={label(k)+": "+n}/>)}</div>
      <div className="outcome-list">{Object.entries(active.status_counts).map(([k,n])=><div className="outcome-row" key={k}><span className="dot" style={{background:palette[k]??"#788499"}}/><span>{label(k)}</span><strong>{n}</strong><span className="muted">{(n/active.planned_probes*100).toFixed(1)}%</span></div>)}</div>
     </Panel>
     <Panel title="Decision & evidence" sub="Execution completion and model acceptance are separate.">
      <div className="decision"><Status status={active.fixture_only?"unsupported":active.decision==="pass"?"pass":"fail"}>{displayDecision(active)}</Status><span className="muted small">Raw decision: {active.decision}</span></div>
      <dl className="facts"><dt>Baseline</dt><dd>{active.comparison.baseline_run_id??"None selected"}</dd><dt>Threshold / regression flags</dt><dd>{active.comparison.regressions.length}</dd><dt>Missing evidence flags</dt><dd>{active.comparison.missing_evidence.length}</dd><dt>Indeterminate calls</dt><dd>{active.indeterminate_call_count}</dd></dl>
     </Panel>
    </div>
   </section>
   <Panel id="providers" title="Provider capability matrix" sub="Each cell is derived from the selected report; unsupported is not a failed request.">
    <div className="table-scroll"><table><thead><tr><th>Profile / model</th>{probes.map(p=><th key={p}>{probeName(p)}</th>)}</tr></thead><tbody>{profiles.map(p=>{const gs=active.groups.filter(g=>g.profile_id===p);return <tr key={p}><th scope="row"><strong>{p}</strong><small className="muted">{gs[0].provider} · {gs[0].requested_model??"configured model"} · thinking {gs[0].thinking?"on":"off"}</small></th>{probes.map(q=>{const g=gs.find(g=>g.probe===q);return <td key={q}>{g?<><Status status={groupStatus(g)}>{g.statuses.unsupported===g.planned?"Unsupported":(g.statuses.passed??0)+" / "+g.planned}</Status><small className="muted">{pct(g.success_rate)} eligible</small></>:<span className="muted">Not tested</span>}</td>})}</tr>})}</tbody></table></div>
   </Panel>
   <Panel id="performance" title="Performance & usage" sub={active.latency_method}>
    {measured.length?<div className="chart" aria-label="Latency comparison in milliseconds"><ResponsiveContainer width="100%" height="100%"><BarChart data={measured} margin={{top:8,right:12,bottom:10,left:0}}><XAxis dataKey="name" tick={{fill:"#a8b5c7",fontSize:11}} hide/><YAxis tick={{fill:"#a8b5c7",fontSize:11}} unit=" ms"/><Tooltip contentStyle={{background:"#172231",border:"1px solid #344256",color:"#eef4ff"}}/><Legend/><Bar name="p50 ms" dataKey="p50" fill="#37c69b" radius={[4,4,0,0]} isAnimationActive={false}/><Bar name="p95 ms" dataKey="p95" fill="#9ca9f5" radius={[4,4,0,0]} isAnimationActive={false}/></BarChart></ResponsiveContainer></div>:<div className="empty-chart">No measured latency in this report.<span>Metrics will appear when live probes return observations.</span></div>}
    <div className="table-scroll"><table><thead><tr><th>Profile / probe</th><th>p50 ms</th><th>p95 ms</th><th>TTFT p50 / p95</th><th>Latency samples</th><th>Input / output tokens</th></tr></thead><tbody>{active.groups.map(g=><tr key={g.profile_id+"/"+g.probe}><th scope="row">{g.profile_id}<small className="muted">{probeName(g.probe)}</small></th><td>{fmt(g.latency_p50_ms,1)}</td><td>{fmt(g.latency_p95_ms,1)}</td><td>{fmt(g.ttft_p50_ms,1)} / {fmt(g.ttft_p95_ms,1)}</td><td>{g.latency_samples}</td><td>{fmt(g.input_tokens.reported_sum)} / {fmt(g.output_tokens.reported_sum)}<small className="muted">Reported: {g.input_tokens.observed_count}/{g.input_tokens.attempted_count} input · {g.output_tokens.observed_count}/{g.output_tokens.attempted_count} output</small></td></tr>)}</tbody></table></div>
   </Panel>
   <Panel id="evidence" title="Evidence & acceptance gates" sub="Flags are reported by Psyche, not inferred from UI styling.">
    <div className="two-col flags"><div><h3>Threshold / regression flags</h3>{active.comparison.regressions.length?active.comparison.regressions.map(x=><p className="flag" key={x}>{x}</p>):<p className="muted">No reported flags.</p>}</div><div><h3>Missing evidence</h3>{active.comparison.missing_evidence.length?active.comparison.missing_evidence.map(x=><p className="flag" key={x}>{x}</p>):<p className="muted">None reported.</p>}</div></div>
    <details><summary>Run provenance and contract</summary><dl className="facts"><dt>Run ID</dt><dd>{active.run_id}</dd><dt>Commit</dt><dd>{active.source.commit} {active.source.dirty?"(dirty)":"(clean)"}</dd><dt>Runner hash</dt><dd>{active.runner_sha256}</dd><dt>Probe version</dt><dd>{active.contract.probe_version}</dd><dt>Repetitions</dt><dd>{active.contract.repetitions}</dd><dt>Timeout / output limit</dt><dd>{active.contract.timeout_seconds}s / {active.contract.max_output_tokens} tokens</dd></dl></details>
   </Panel>
   </>:<section className="panel empty"><h2>No imported reports</h2><p>No validated provider reports are available. Run a workflow or import an actual n8n output.</p></section>}
   <Panel id="history" title="Run history & comparison" sub={privateLocal?"Persistent benchmark history from your local results directory. Only observed reports.":"Automatically synchronized public fixtures and session-only private imports. Only observed reports."}>
    <div className="history-tools"><label className="select-label">Mode <select aria-label="History mode" value={modeFilter} onChange={e=>setModeFilter(e.target.value)}><option value="all">All modes</option><option value="fixture">Fixture</option><option value="live">Live</option></select></label><button className="secondary" disabled={!reports.length} onClick={clear}>Clear history</button></div>
    {history.length?<div className="table-scroll"><table><thead><tr><th>Run</th><th>Mode</th><th>Eligible success</th><th>Decision</th></tr></thead><tbody>{history.map(r=><tr key={r.run_id} className={r.run_id===active?.run_id?"selected":""}><th scope="row"><button className="text-button" onClick={()=>{setSelected(r.run_id);setCompareId("")}}>{r.run_id}</button><small className="muted">{date(r)}</small></th><td>{r.mode}</td><td>{pct(eligibleRate(r))}</td><td>{displayDecision(r)}</td></tr>)}</tbody></table></div>:<p className="muted">No imported reports in this view.</p>}
    {trend.length>=2&&<div className="trend"><h3>Compatible-run success trend</h3><p className="muted small">Only identical workload and runner contracts; fixture and live never mix.</p><div className="chart" aria-label="Historical eligible success rate"><ResponsiveContainer width="100%" height="100%"><LineChart data={trend}><XAxis dataKey="name" hide/><YAxis domain={[0,100]} unit="%" tick={{fill:"#a8b5c7",fontSize:11}}/><Tooltip contentStyle={{background:"#172231",border:"1px solid #344256",color:"#eef4ff"}}/><Line dataKey="success" name="Eligible success %" stroke="#37c69b" strokeWidth={2} isAnimationActive={false} connectNulls={false}/></LineChart></ResponsiveContainer></div></div>}
    {active&&reports.length>0&&<div className="compare"><label className="select-label">Compare with compatible run <select aria-label="Comparison baseline" value={compareId} onChange={e=>setCompareId(e.target.value)}><option value="">Select baseline</option>{peers.map(r=><option key={r.run_id} value={r.run_id}>{r.run_id}</option>)}</select></label>{!peers.length&&<p className="muted small">Import another report with the same mode, contract, group configuration and runner hash.</p>}{baseline&&<div className="table-scroll"><table aria-label="Historical comparison"><thead><tr><th>Profile / probe</th><th>Selected success</th><th>Baseline success</th><th>Change (pp)</th></tr></thead><tbody>{active.groups.map(g=>{const b=baseline.groups.find(x=>x.profile_id===g.profile_id&&x.probe===g.probe);const delta=g.success_rate===null||b?.success_rate==null?null:(g.success_rate-b.success_rate)*100;return <tr key={g.profile_id+"/"+g.probe}><th scope="row">{g.profile_id}<small className="muted">{probeName(g.probe)}</small></th><td>{pct(g.success_rate)}</td><td>{pct(b?.success_rate??null)}</td><td>{delta===null?"—":(delta>0?"+":"")+delta.toFixed(1)}</td></tr>})}</tbody></table></div>}</div>}
   </Panel>
   </div>
   {safetyVisited&&<div hidden={workflow!=="safety-degraded"}><SafetyPanel local={privateLocal} observation={observations.find(o=>o.id==="safety-degraded")??emptyObservation("safety-degraded")} onRefresh={()=>refreshRef.current()} onToken={setCatalogToken}/></div>}
   <footer>PSYCHE MONITORING · Actual execution evidence · Not clinical validation.</footer>
  </main>
 </div>
}
createRoot(document.getElementById("root")!).render(<React.StrictMode>{isLocalOperator()?<DirectConsole/>:<Dashboard/>}</React.StrictMode>);
