import {CloseButton} from "./CloseButton";
import {useEscapeClose} from "./useEscapeClose";

import {VerificationScopeSelect} from "./VerificationScopeSelect";
import type {VerificationScope} from "./direct";
import {ProductOverview,EvaluationResults,sections,type Section} from "./MonitoringScreens";
import {sectionFromPath,sectionPath,operationsView,operationsPath} from "./dashboardRoutes";
import {BenchmarkPortfolio} from "./BenchmarkPortfolio";
import {n8nEditorOrigin} from "./origin";
import {useEffect,useRef,useState} from "react";
import {DeploymentStatus} from "./DeploymentStatus";
import {DirectClient,workflowLaunchAvailable,type Snapshot,type Workflow,type Execution,type Inspection,type Output,type DataKind,type LaunchPlan,type WorkflowKind} from "./direct";
import {eligibleRate,compatible,compareRunCost,type Report} from "./report";
import {WorkflowTrace} from "./WorkflowTrace";
import {FinOpsPage,RunCost} from "./FinOpsPage";
import {ProviderConfiguration} from "./ProviderConfiguration";
import type {DeepSeekModel} from "./modelSelection";
import {RetrievalOutput} from "./RetrievalOutput";
import {LiveSafetyOutput} from "./LiveSafetyOutput";
import {MODEL_SUITES,isModelKind,type ModelEvaluation} from "./modelEvaluation";
import {ModelEvaluationOutput} from "./ModelEvaluationOutput";
import {GlobalOperations,EvaluationCatalog} from "./GlobalOperations";
import {HumanMemoryReview} from "./HumanMemoryReview";
import {SafetyLabelReview} from "./SafetyLabelReview";
import {filterExecutions,paginate} from "./operations";
import {SafetyOutput} from "./SafetyPanel";
import {LIVE_PROFILES,isLocalOperator} from "./local";
import type {Trace} from "./telemetry";
import {WorkflowControlPanel} from "./WorkflowControlPanel";
import {WorkflowBatchDialog} from "./WorkflowBatchDialog";
import {workflowLabel} from "./workflowCatalog";
import {WorkflowRunSettings,defaultEvaluationSettings,evaluationPlan,validEvaluationSettings} from "./WorkflowRunSettings";
import {evidenceState} from "./evidenceState";
const fmt=(ms:number|null|undefined)=>ms==null?"—":new Date(ms).toLocaleString();
const short=(ms:number|null|undefined)=>ms==null?"—":new Date(ms).toLocaleTimeString();
const pretty=(s:string)=>s.replaceAll("_"," ");
function DailyProviderSetup({enabled,installed,onInstall}:{enabled:boolean;installed:boolean;onInstall:()=>void}){
 const [approved,setApproved]=useState(false);
 return <section className="panel direct-settings"><h2>Daily provider reliability</h2><p>Creates a separate n8n workflow scheduled for 03:00 Budapest time. Each day it checks TextGenHub and DeepSeek once using short synthetic prompts. TextGenHub token counts are local estimates.</p>
  {installed?<p className="muted">A daily provider workflow is already present.</p>:<><label className="approval"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>Authorize daily live checks for both providers.</label><button className="primary" disabled={!enabled||!approved} onClick={()=>{setApproved(false);onInstall()}}>Install daily workflow</button><small className="muted">The local monitor and n8n host must have live and unattended provider authorization enabled.</small></>}
 </section>;
}
const active=(s:string)=>["running","new","waiting"].includes(s);
const cls=(s:string)=>s==="success"?"pass":active(s)?"neutral":["error","crashed","canceled"].includes(s)?"fail":"unsupported";
const isSafety=(o:Output):o is import("./safety").SafetyReport=>"workflow_id" in o&&o.workflow_id==="safety-degraded";
const isRetrieval=(o:Output):o is import("./retrieval").RetrievalReport=>"workflow_id" in o&&o.workflow_id==="retrieval-local";
const isLiveSafety=(o:Output):o is import("./liveSafety").LiveSafetyReport=>"workflow_id" in o&&o.workflow_id==="safety-live";
const kindText=(k:DataKind|null)=>k==="fixture"?"Fixture · simulated providers":k==="offline_evaluation"?"Offline · actual evaluation":k==="live"?"Live · actual provider calls":"Not yet verified";
function Badge({status}:{status:string}){return <span className={"status "+cls(status)}>{pretty(status)}</span>}
function Provenance({kind}:{kind:DataKind|null}){return <span className={"source-pill "+(kind??"unknown")}><span className="source-dot"/>{kindText(kind)}</span>}
function BrowserClaimReview({snapshot,enabled,onRecover}:{snapshot:Snapshot|null;enabled:boolean;onRecover:(id:string)=>void}){
 const id=snapshot?.browser_lease?.state==="claimed"?snapshot.browser_lease.run_id:null;
 const [idle,setIdle]=useState(false),[abandon,setAbandon]=useState(false);
 if(!id)return null;
 return <section className="panel direct-settings"><h2>Browser claim review</h2>
  <p>Retained claim <code>{id}</code> blocks browser evaluations. Check the original n8n execution and independently verify the dedicated browser is idle before recovery.</p>
  <a className="secondary" href={n8nEditorOrigin(snapshot!.endpoint)+"/executions"} target="_blank" rel="noreferrer">Open n8n executions ↗</a>
  <label className="approval"><input type="checkbox" checked={idle} onChange={e=>setIdle(e.target.checked)}/>I verified the browser is idle and old workers have stopped.</label>
  <label className="approval"><input type="checkbox" checked={abandon} onChange={e=>setAbandon(e.target.checked)}/>I accept marking this run inconclusive without replay.</label>
  <button className="secondary" disabled={!enabled||!idle||!abandon} onClick={()=>{setIdle(false);setAbandon(false);onRecover(id)}}>Reconcile retained claim</button>
  <small className="muted">Recovery checks terminal execution and local locks before releasing the matching claim.</small>
 </section>;
}
function Glyph({type}:{type:string}){return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{type==="finops"?<><path d="M12 2v20M17 6H9a4 4 0 0 0 0 8h6a4 4 0 0 1 0 8H6" transform="translate(0 -2) scale(1 .95)"/></>:type==="evaluations"?<><path d="M9 3h6M10 3v6l-6 10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2L14 9V3M7 16h10"/></>:type==="workflows"?<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><path d="M10 6h7v8M6 10v7h8"/></>:type==="alerts"?<><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>:type==="settings"?<><path d="m9 3 1 3h4l1-3 3 2-1 3 2 3 3 1-1 4-3 0-2 3 0 3h-4l-1-3-3-1-3 1-2-3 2-3-1-3-2-2 2-3 3 1 2-2 0-3z" transform="translate(2 1) scale(.85)"/><circle cx="12" cy="12" r="3"/></>:<><path d="M3 12h4l3-7 4 14 3-7h4"/></>}</svg>}
function ProviderOutput({report,baseline}:{report:Report;baseline:Report|null}){
 const rate=eligibleRate(report);const peers=baseline&&compatible(report,baseline)?baseline:null;
 return <section className="panel direct-output"><div className="trace-title"><div><h2>Validated benchmark output</h2><p className="muted small">Actual n8n terminal report, matched to local benchmark artifact.</p></div><Provenance kind={report.fixture_only?"fixture":"live"}/></div>
 {report.fixture_only&&<p className="direct-notice">Real n8n execution. Provider responses are simulated; no provider latency, token usage or cost measurements.</p>}
 <div className="direct-kpis">{[["Eligible success",rate===null?"—":(rate*100).toFixed(1)+"%"],["Planned probes",report.planned_probes],["Provider calls",report.logical_calls_observed],["Unknown calls",report.indeterminate_call_count],["Actual cost",report.actual_cost_usd===null?"Not reported":"$"+report.actual_cost_usd.toFixed(4)]].map(([label,value])=><div key={label} className="metric"><span className="eyebrow">{label}</span><strong className="metric-value">{value}</strong></div>)}</div>
 <div className="table-scroll"><table aria-label="Provider output"><thead><tr><th>Profile / probe</th><th>Passed / planned</th><th>Success</th><th>p50 / p95 ms</th><th>Input / output tokens</th>{peers&&<th>Change (pp)</th>}</tr></thead><tbody>{report.groups.map(g=>{const old=peers?.groups.find(b=>b.profile_id===g.profile_id&&b.probe===g.probe);const delta=g.success_rate===null||old?.success_rate==null?null:(g.success_rate-old.success_rate)*100;return <tr key={g.profile_id+"/"+g.probe}><th>{g.profile_id}<small className="muted">{pretty(g.probe)}</small></th><td>{g.statuses.passed??0} / {g.planned}</td><td>{g.success_rate===null?"—":(100*g.success_rate).toFixed(1)+"%"}</td><td>{g.latency_p50_ms?.toFixed(1)??"—"} / {g.latency_p95_ms?.toFixed(1)??"—"}</td><td>{g.input_tokens.reported_sum??"—"} / {g.output_tokens.reported_sum??"—"}</td>{peers&&<td>{delta===null?"—":(delta>0?"+":"")+delta.toFixed(1)}</td>}</tr>})}</tbody></table></div>
 <div className="direct-evidence"><strong>Evaluation verdict: {pretty(report.decision)}</strong>{!report.fixture_only&&[...report.comparison.regressions,...report.comparison.missing_evidence].map((x,i)=><div className="muted small" key={i}>{x}</div>)}{baseline&&!peers&&<p className="muted small">Baseline is incompatible; no comparison calculated.</p>}</div>
 </section>;
}
function TraceView({inspection,stale}:{inspection:Inspection;stale:boolean}){
 const d=inspection.detail;
 if(!d?.nodes.length)return <section className="panel"><h2>Node progression</h2><p className="muted">No node evidence is available for this execution. Open its n8n execution to inspect it directly.</p></section>;
 const trace:Trace={schema_version:1,run_id:"execution-"+inspection.id,source:"n8n_event_bus",available:d.source!=="n8n_metadata_only",execution_id:inspection.id,state:inspection.status==="success"?"completed":active(inspection.status)?"running":inspection.status==="unknown"?"unobserved":"failed",observed_ms:d.observed_ms,last_event_ms:null,nodes:d.nodes,edges:d.edges,probes:d.probes};
 return <section className="panel direct-trace"><div className="trace-title"><div><h2>Execution graph</h2><p className="muted small">Source: {d.source==="n8n_event_bus_and_saved_execution"?"Native events + saved execution":d.source==="n8n_event_bus"?"Native n8n events":d.source==="n8n_saved_execution"?"Saved n8n execution data":"Discovered workflow metadata only"}</p></div><span className="muted small">Observed {short(d.observed_ms)}</span></div><WorkflowTrace trace={trace} stale={stale} active={active(inspection.status)} directSource={d.source}/></section>;
}
const browserKind=(kind:WorkflowKind|null)=>kind==="safety-live"||kind==="provider-daily"||isModelKind(kind);
const blockedBrowser=(snapshot:Snapshot|null)=>!!snapshot&&(!!snapshot.browser_lease&&snapshot.browser_lease.state!=="unclaimed"||snapshot.browser_session_lock==="present"||snapshot.browser_session_lock==="unavailable");
const isModelEvaluation=(o:Output):o is ModelEvaluation=>"workflow_id" in o&&o.workflow_id==="model-evaluation";
function RunDialog({workflow,liveEnabled,browserBlocked,deepseekStatus,dispatchAvailable,onClose,onRun,busy}:{workflow:Workflow;liveEnabled:boolean;browserBlocked:boolean;deepseekStatus?:import("./WorkflowRunSettings").DeepSeekStatus;dispatchAvailable:boolean;onClose:()=>void;onRun:(p:LaunchPlan)=>void;busy:boolean}){
 useEscapeClose(onClose);
 const [approved,setApproved]=useState(false);
 const [scope,setScope]=useState<VerificationScope>("reduced");
 const [settings,setSettings]=useState(defaultEvaluationSettings);
 const {provider}=settings;
 const validModel=validEvaluationSettings(settings);
 const [deepModel,setDeepModel]=useState<DeepSeekModel|null>("deepseek-flash");
 const browser=browserKind(workflow.kind),pilot=workflow.kind==="provider";
 const modelKind=isModelKind(workflow.kind)?workflow.kind:null;
 if(workflow.kind==="provider-daily")return <div className="dialog-overlay"><section className="direct-dialog" role="dialog" aria-modal="true" aria-label="Run workflow">
  <div className="trace-title"><h2>Provider reliability</h2><CloseButton onClick={onClose}/></div>
  <VerificationScopeSelect scope={scope} disabled={busy} onChange={next=>{setScope(next);setApproved(false)}}/>
  <p>{scope==="reduced"?"Checks one provider, alternating by UTC day.":"Checks one short response from each provider."} Only one run per UTC day is allowed.</p>
  {workflow.scope_supported!==true&&<p role="alert" className="direct-notice">This workflow needs the bounded verification graph upgrade.</p>}
  {(!liveEnabled||browserBlocked)&&<p className="direct-notice">{!liveEnabled?"Live provider execution is disabled on this host.":"TextGenHub is currently unavailable. Review the local session."}</p>}
  <label className="approval"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>Authorize {scope==="reduced"?"one provider check":"one check per provider"}.</label>
  <div className="dialog-actions"><button className="primary" disabled={!approved||busy||!liveEnabled||browserBlocked||!dispatchAvailable||workflow.scope_supported!==true} onClick={()=>onRun({mode:"provider-daily",authorized:true,scope})}>Run checks</button></div>
 </section></div>;

 const scopeRequired=workflow.kind==="safety"||workflow.kind==="retrieval"||browser;
 const canRun=!busy&&dispatchAvailable&&(!scopeRequired||workflow.scope_supported===true)&&(!browser||validModel&&(provider==="deepseek"?deepseekStatus?.ready===true:!browserBlocked))&&(!pilot||liveEnabled&&approved&&!!deepModel);
 return <div className="dialog-overlay" role="presentation"><section className="direct-dialog" role="dialog" aria-modal="true" aria-label="Run workflow">
  <div className="trace-title"><div><span className="eyebrow">Run configuration</span><h2>{workflowLabel(workflow).name}</h2></div><CloseButton disabled={busy} onClick={onClose}/></div>
  <div className="dialog-content">
   {!browser&&<VerificationScopeSelect scope={scope} disabled={busy} onChange={next=>{setScope(next);setApproved(false)}}/>}
   {scopeRequired&&workflow.scope_supported!==true&&<p role="alert" className="direct-notice">This workflow needs the bounded verification backend and n8n graph upgrade before it can run.</p>}
   {!dispatchAvailable&&<p role="alert" className="direct-notice">Workflow dispatch unavailable. Reconnect or wait for current workflow state.</p>}
   {browserBlocked&&(!browser||provider==="chatgpt")&&<p role="alert" className="direct-notice">TextGenHub browser admission is blocked. Review the local session before running.</p>}
   {browser&&<WorkflowRunSettings value={{...settings,scope}} deepseekStatus={deepseekStatus} disabled={busy} onChange={s=>{setSettings(s);setScope(s.scope)}}/>}
   {pilot&&<ProviderConfiguration key={scope} scope={scope} enabled={liveEnabled&&dispatchAvailable&&!busy} onChange={(m,a)=>{setDeepModel(m);setApproved(a)}}/>}
   {browser?<><p className="direct-notice">{scope==="reduced"?"Runs one frozen case with at most eight browser calls for model evaluations.":workflow.kind==="safety-live"?"Runs 18 frozen safety cases.":modelKind==="eval-memory-review-4vr"?"Reviews 12 blind batches of frozen historical synthetic results.":"Runs the frozen evaluation cases for this suite."} {provider==="deepseek"?"DeepSeek requests may incur API charges.":"Browser usage and billing may be unavailable. No paid fallback."}</p>
    <p className="muted small">Trigger workflow starts the configured evaluation.</p></>
   :pilot?<><p className="direct-notice">{scope==="reduced"?"One diagnostic call, up to 64 output tokens.":"Three benchmark probes, up to 64 output tokens each."} This checks the DeepSeek endpoint.</p>
    {!liveEnabled&&<p className="direct-notice">Paid execution is disabled by the local host.</p>}
    </>
   :<p className="direct-notice">{workflow.kind==="safety"?"Checks the safety fallback with predefined examples. This workflow does not use a language model.":"Checks local memory retrieval with predefined examples. This workflow does not use a language model."}</p>}
  </div>
  <div className="dialog-actions"><button className="primary" disabled={!canRun} onClick={()=>onRun(pilot&&deepModel?{mode:scope==="reduced"?"deepseek-pilot":"deepseek-full",authorized:true,model:deepModel}:workflow.kind==="safety"?{mode:"safety",scope}:workflow.kind==="retrieval"?{mode:"retrieval",scope}:evaluationPlan(workflow.kind as import("./modelEvaluation").ModelKind|"safety-live",{...settings,scope}))}>{busy?"Submitting…":pilot?(scope==="reduced"?"Run diagnostic":"Run benchmark"):"Trigger workflow"}</button></div>
 </section></div>;
}
export function DirectConsole({showDeploymentStatus=false}:{showDeploymentStatus?:boolean}){
 const client=useRef(new DirectClient()).current;
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const destinations:Record<Section,"overview"|"evaluations"|"finops"|"workflows">={"Product Overview":"overview","Model Evaluation":"evaluations","Unit Economics":"finops","Operations":"workflows"};
 type View="overview"|"workflows"|"detail"|"executions"|"evaluations"|"finops"|"alerts"|"settings"|"eval-tools";
 const locationView=():View=>sectionFromPath(window.location.pathname)==="Operations"?operationsView(window.location.search):destinations[sectionFromPath(window.location.pathname)];
 const [view,setRenderedView]=useState<View>(locationView);
 function setView(next:View){
  if(next==="workflows"||next==="executions"||next==="alerts"){
   const path=operationsPath(next,window.location.pathname);
   if(window.location.pathname+window.location.search!==path)window.history.pushState(null,"",path);
  }
  setRenderedView(next);
 }
 useEffect(()=>{
  const restore=()=>setRenderedView(locationView());
  window.addEventListener("popstate",restore);
  return()=>window.removeEventListener("popstate",restore);
 },[]);
 function navigateSection(section:Section){
  const path=sectionPath(section,window.location.pathname);
  if(window.location.pathname+window.location.search!==path)window.history.pushState(null,"",path);
  setRenderedView(destinations[section]);
 }
 const [theme,setTheme]=useState<"dark"|"light">("dark");
 const [collapsed,setCollapsed]=useState(false);
 const previousView=useRef<typeof view>("overview");
 function toggleSettings(){
  if(view==="settings"){setView(previousView.current);return}
  previousView.current=view;setView("settings");
 }
 useEffect(()=>{window.scrollTo({top:0,behavior:"instant"})},[view]);
 const [selected,setSelected]=useState("");const [selectedExecution,setSelectedExecution]=useState("");
 const [history,setHistory]=useState<Execution[]>([]);const [inspection,setInspection]=useState<Inspection|null>(null);
 const [baselineId,setBaselineId]=useState("");const [baseline,setBaseline]=useState<Report|null>(null);
 const [key,setKey]=useState("");const [filter,setFilter]=useState("all");
 const [error,setError]=useState("");const [connectionError,setConnectionError]=useState("");const [notice,setNotice]=useState("");const [alertFilter,setAlertFilter]=useState("all");
 const [busy,setBusy]=useState(false);const [action,setAction]=useState<Workflow|null>(null);const [installKind,setInstallKind]=useState<WorkflowKind>("provider");const [schedule,setSchedule]=useState(false);const [installApproved,setInstallApproved]=useState(false);
 const [batchIds,setBatchIds]=useState<string[]|null>(null);
 const [clock,setClock]=useState(Date.now());
 const [executionSearch,setExecutionSearch]=useState("");const [range,setRange]=useState("all");const [page,setPage]=useState(0);
 const [detailSection,setDetailSection]=useState<Section>("Operations");
 const selection=useRef({selected,selectedExecution});selection.current={selected,selectedExecution};
 const revision=useRef(0);const polling=useRef(false);const actionBusy=useRef(false);
 const lastContact=useRef(0);
 const [attempted,setAttempted]=useState(false),[retrying,setRetrying]=useState(false);
 const [detailError,setDetailError]=useState("");
 async function check(){
  if(polling.current||actionBusy.current)return;polling.current=true;const generation=revision.current;
  try{
   const next=await client.state();if(generation!==revision.current)return;
   setSnapshot(next);lastContact.current=Date.now();setClock(Date.now());setConnectionError("");
   const existing=selection.current.selected;const wid=next.workflows.some(w=>w.id===existing)?existing:"";
   if(wid!==existing){setSelected(wid);setSelectedExecution("");setInspection(null);setBaseline(null);setBaselineId("");}
   if(!wid){setHistory([]);setInspection(null);return}
   try{const rows=await client.history(wid);if(generation!==revision.current)return;setHistory(rows);
   const preferred=wid===existing?selection.current.selectedExecution:"";const eid=rows.some(r=>r.id===preferred)?preferred:rows[0]?.id??"";
   if(eid){const detail=await client.inspect(eid);if(generation===revision.current)setInspection(detail)}
   else setInspection(null);
   setDetailError("");
   }catch{if(generation===revision.current)setDetailError("Execution evidence could not be loaded. Retry the connection to refresh it.");}
  }catch(e){if(generation===revision.current)setConnectionError(e instanceof Error?e.message:"Private monitoring server unavailable")}
  finally{polling.current=false;setAttempted(true)}
 }
 const checkRef=useRef(check);checkRef.current=check;
 useEffect(()=>{let stopped=false;let timer:ReturnType<typeof setTimeout>;async function cycle(){await checkRef.current();if(!stopped)timer=setTimeout(cycle,2000)}void cycle();const c=setInterval(()=>setClock(Date.now()),1000);return()=>{stopped=true;clearTimeout(timer);clearInterval(c)}},[]);
 function choose(wid:string,eid=""){setDetailSection(view==="overview"?"Product Overview":view==="evaluations"||view==="eval-tools"?"Model Evaluation":view==="finops"?"Unit Economics":"Operations");setPage(0);setExecutionSearch("");setRange("all");setFilter("all");revision.current++;setSelected(wid);setSelectedExecution(eid);setInspection(null);setHistory([]);setBaseline(null);setBaselineId("");setView("detail");setTimeout(()=>void checkRef.current(),0)}
 async function perform(task:()=>Promise<void>){if(actionBusy.current)return;revision.current++;actionBusy.current=true;setBusy(true);setError("");setNotice("");try{await task()}catch(e){setError(e instanceof Error?e.message:"Operation failed")}finally{actionBusy.current=false;setBusy(false);void checkRef.current()}}
 const connectionState=evidenceState({received:!!snapshot,connected:!!snapshot?.connected,lastSync:snapshot?.last_sync_ms??null,failed:!!connectionError,loading:!attempted,now:clock});
 const connected=connectionState==="ready"&&clock>=lastContact.current&&clock-lastContact.current<25000;
 async function retryConnection(){
  if(retrying)return;
  setRetrying(true);
  try{
   while(polling.current&&!actionBusy.current)await new Promise(resolve=>setTimeout(resolve,100));
   client.token="";
   // Refresh the monitor's n8n inventory when the monitor itself is reachable.
   if(snapshot&&!connectionError){
    try{await client.refresh()}catch{/* The next state request reports the current connection. */}
   }
   await checkRef.current();
  }finally{setRetrying(false)}
 }
 const needsKey=snapshot&&!snapshot.connected&&!connectionError&&(
  !snapshot.error||snapshot.error==="Connect using an n8n API key"||snapshot.error==="Disconnected"||
  /^n8n API HTTP (401|403)\b/.test(snapshot.error)||snapshot.error.startsWith("Cannot load saved n8n settings")
 );
 const workflow=snapshot?.workflows.find(w=>w.id===selected);
 const selectedRow=history.find(r=>r.id===selectedExecution)??history[0];
 const current=inspection&&inspection.id===selectedRow?.id&&inspection.workflow_id===selected?inspection:null;
 const output=current?.detail?.output??null;const progress=current?.detail?.evaluation_progress??null;const liveProgress=current?.detail?.live_safety_progress??null;const modelProgress=current?.detail?.model_evaluation_progress??null;const dataKind:DataKind|null=output?(isSafety(output)||isRetrieval(output)?"offline_evaluation":output.fixture_only?"fixture":"live"):selectedRow?.data_kind??null;
 const matching=filterExecutions(history,filter,executionSearch,range==="all"?null:Number(range)*86400000,clock);
 const pagination=paginate(matching,page,25);const rows=pagination.rows;
 const busyWorkflow=!!snapshot?.workflows.some(w=>w.managed&&w.latest&&active(w.latest.status));
 const pending=!!snapshot?.launches.some(l=>!l.execution_id&&["submitted","accepted","uncertain"].includes(l.status)&&clock-l.created_ms<300000);
 function runReason(wid:string):string|null{
  const w=snapshot?.workflows.find(x=>x.id===wid);
  if(!w)return "Workflow unavailable";
  if(!connected)return "Monitor disconnected";
  if(!w.active)return "Inactive in n8n";
  if(!w.managed)return "Read-only in console";
  if(!w.kind)return "No supported launch";
  if(busy||busyWorkflow||pending)return "Another run is pending";
  if(browserKind(w.kind)&&blockedBrowser(snapshot)&&(w.kind==="provider-daily"||!snapshot?.deepseek_evaluation?.ready)){
   if(snapshot?.browser_lease?.state==="claimed")return "Retained browser claim needs review";
   if(snapshot?.browser_session_lock==="present")return "All browser sessions busy";
   return "Browser availability unknown";
  }
  return null;
 }
 function batchReason(wid:string):string|null{
  return runReason(wid);
 }
 const endpoint=snapshot?.endpoint??"http://127.0.0.1:5678";
 const editorEndpoint=n8nEditorOrigin(endpoint);
 const editor=(w:Workflow,e?:string)=>editorEndpoint+"/workflow/"+encodeURIComponent(w.id)+(e?"/executions/"+encodeURIComponent(e):"");
 function selectExecution(eid:string){revision.current++;setSelectedExecution(eid);setInspection(null);setBaseline(null);setBaselineId("");setTimeout(()=>void checkRef.current(),0)}
 async function compare(eid:string){setBaselineId(eid);setBaseline(null);if(!eid)return;try{
 const candidate=history.find(e=>e.id===eid);
 if(!selectedRow?.workflow_fingerprint||candidate?.workflow_fingerprint!==selectedRow.workflow_fingerprint)throw Error("Workflow versions differ or are unknown");
 const result=await client.inspect(eid);const report=result.detail?.output;if(report&&!isSafety(report)&&!isRetrieval(report)&&!isModelEvaluation(report)&&!isLiveSafety(report))setBaseline(report)}catch(e){setError(e instanceof Error?e.message:"Baseline unavailable")}}
 const section:Section=view==="settings"?sectionFromPath(window.location.pathname):view==="overview"?"Product Overview":view==="evaluations"||view==="eval-tools"?"Model Evaluation":view==="finops"?"Unit Economics":view==="detail"?detailSection:"Operations";
 return <div className={"direct-shell"+(collapsed?" sidebar-collapsed":"")+" sidebar-layout"+(showDeploymentStatus?" dev-sidebar-layout":"")} data-theme={theme}><aside className="direct-sidebar" aria-label="Product navigation"><div className="direct-brand"><div className="brandmark"><Glyph type="workflows"/></div><div><strong>PSYCHE</strong><small>PRODUCT GOVERNANCE</small></div></div>
 <div className="eyebrow">PRODUCT WORKSPACE</div><nav aria-label="Product navigation">{sections.map(s=><a key={s} href={sectionPath(s,window.location.pathname)} aria-label={s} title={s} className={"direct-nav "+(section===s?"chosen":"")} aria-current={section===s?"page":undefined} onClick={e=>{if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();navigateSection(s)}}><Glyph type={s==="Operations"?"workflows":s==="Unit Economics"?"finops":s==="Model Evaluation"?"evaluations":"overview"}/><span className="nav-label">{s}</span></a>)}</nav>

 <div className="direct-side-bottom"><span className="telemetry-help" tabIndex={0} aria-describedby="telemetry-explanation"><small>Telemetry stays on this device</small><span id="telemetry-explanation" role="tooltip">Monitoring history and cost evidence are stored by the local monitor. Provider checks still contact the configured providers, and n8n runs on the configured instance.</span></span><a className="text-button" href={editorEndpoint} target="_blank" rel="noreferrer">Open n8n ↗</a></div>{showDeploymentStatus&&<DeploymentStatus collapsed={collapsed} onExpand={()=>setCollapsed(false)}/>}<button type="button" className="sidebar-toggle" aria-label={collapsed?"Expand navigation":"Collapse navigation"} aria-expanded={!collapsed} title={collapsed?"Expand navigation":"Collapse navigation"} onClick={()=>setCollapsed(v=>!v)}><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/><path d={collapsed?"m13 9 3 3-3 3":"m16 9-3 3 3 3"}/></svg>{!collapsed&&<span>Collapse navigation</span>}</button></aside>
 <main className="direct-main"><header className="direct-header"><div><div className="eyebrow top-kicker">PRIVATE PRODUCT WORKSPACE</div><h1>{view==="settings"?"Connection & settings":view==="detail"?"Execution evidence":section}</h1><p className="muted">AI Product Performance & Governance · Observed local evidence</p></div><div className="direct-header-tools"><button className={"theme-switch settings-toggle"+(view==="settings"?" is-on":"")} aria-label="Connection and settings" aria-pressed={view==="settings"} title={view==="settings"?"Return to previous page":"Connection and settings"} onClick={toggleSettings}><Glyph type="settings"/></button><button className="theme-switch" aria-label={theme==="dark"?"Switch to light theme":"Switch to dark theme"} title={theme==="dark"?"Light theme":"Dark theme"} onClick={()=>setTheme(t=>t==="dark"?"light":"dark")}>{theme==="dark"?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></svg>:<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M20 15.5A9 9 0 0 1 8.5 4a9 9 0 1 0 11.5 11.5Z"/></svg>}</button><div className="monitor-status-help"><button type="button" className="connection-card" aria-describedby="monitor-status-tip" onClick={toggleSettings}><span className={"connection-dot "+(connected?"online":"offline")}/><strong>{connected?"Connected":!attempted?"Connecting…":connectionError?"Monitor unreachable":snapshot?.connected?"Stale connection":"Disconnected"}</strong></button><span id="monitor-status-tip" role="tooltip">{view==="settings"?"Select to return to the dashboard.":connected?"Monitoring is connected. Select for connection settings.":connectionError?"Select this status for the startup command and browser permission steps. Then select Retry connection.":"Select for connection settings and check that n8n is running."}</span></div></div></header>
 {!connected&&attempted&&<section className="direct-notice connection-recovery" aria-label="Connection recovery" role="status">
  <div><strong>{connectionError?"Local monitor is unreachable":needsKey?"Connect to n8n":"Monitoring connection needs attention"}</strong>
  <p>{connectionError?"Start Psyche monitoring on this computer. On GitHub Pages, allow local network access in your browser’s site settings, then retry.":needsKey?"Open connection settings and enter your existing n8n API key.":"Check that n8n is running, then retry. Displayed evidence may be stale."}</p></div>
  <div className="actions"><button className="secondary" disabled={retrying||busy} onClick={()=>void retryConnection()}>{retrying?"Retrying…":"Retry connection"}</button>{view!=="settings"&&<button className="text-button" onClick={toggleSettings}>Connection settings</button>}</div>
 </section>}
 {detailError&&view==="detail"&&connected&&<p role="status" className="direct-notice">{detailError}</p>}
 {(error||connected&&snapshot?.error&&snapshot.error!=="Connect using an n8n API key"&&snapshot.error!=="Disconnected")&&<p role="alert" className="message error">{error||snapshot?.error}</p>}
 {notice&&<p role="status" className="direct-notice">{notice}</p>}
 {snapshot?.browser_lease?.state==="claimed"&&view!=="settings"&&<p className="direct-notice" role="status">Browser evaluations are blocked by a retained claim. <button className="text-button" onClick={()=>setView("settings")}>Review browser claim</button></p>}

 {connectionError&&view==="settings"&&<section className="panel connection-guide" aria-label="Local monitor setup">
  <h2>Start the local monitor</h2>
  <p>For automatic startup at Windows sign-in, run this once after updating Psyche and building the monitoring checkout.</p>
  <pre><code>{'& "$env:USERPROFILE\\Desktop\\psyche\\integrations\\n8n\\autostart-monitoring.ps1"'}</code></pre>
  <p>For a temporary session, run the launcher and keep its window open.</p>
  <pre><code>{'& "$env:USERPROFILE\\Desktop\\psyche\\integrations\\n8n\\start-monitoring-bg.ps1"'}</code></pre>
  <p>The scheduled monitor reconnects when n8n is available. The PC must be awake and signed in.</p>
  <p>On GitHub Pages, open the site controls beside the address bar, then Site settings. Allow local network access if your browser offers that permission. Return here and select Retry connection.</p>
 </section>}
 {needsKey&&view==="settings"&&<section className="panel direct-connect"><div><h2>Connect your existing n8n instance</h2><p className="muted small">Paste the API key you already use for n8n. Do not generate another one. Psyche protects it with Windows DPAPI and reuses it when the local monitor restarts.</p></div><div className="direct-connect-form"><label className="direct-label">Existing n8n API key<input type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)} placeholder="Paste your existing key"/></label><button className="primary" disabled={busy||!key.trim()} onClick={()=>void perform(async()=>{const value=key.trim();setKey("");setSnapshot(await client.connect(value));setView("overview")})}>{busy?"Connecting…":"Connect to n8n"}</button></div><small className="muted">The key is protected locally. Monitoring reads bounded workflow, execution and cost summaries; GitHub Pages does not store them.</small></section>}
 {snapshot?.limited&&<p className="direct-notice">Discovery or history limit reached. Older executions may be missing; absence is not evidence that a workflow never ran.</p>}
 {view==="overview"&&<ProductOverview client={client} snapshot={snapshot} connected={connected} onOpen={choose} onIncidents={()=>setView("alerts")}/>}
 {(view==="workflows"||view==="executions"||view==="alerts")&&<nav className="product-tabs" aria-label="Operations views">{([["workflows","Workflows"],["executions","Execution history"],["alerts","Incidents"]] as const).map(([v,label])=><a key={v} className="secondary" href={operationsPath(v,window.location.pathname)} aria-current={view===v?"page":undefined} onClick={e=>{if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();setView(v)}}>{label}</a>)}</nav>}
 {view==="overview"?null:view==="executions"?<><GlobalOperations client={client} snapshot={snapshot} connected={connected} onOpen={choose}/></>:view==="evaluations"?<><BenchmarkPortfolio client={client} snapshot={snapshot} connected={connected} onRefresh={setSnapshot}/><EvaluationResults client={client} snapshot={snapshot} connected={connected} onOpen={choose}/>
 <div className="product-tabs"><button className="secondary" onClick={()=>setView("eval-tools")}>Evaluation tools</button></div></>:view==="eval-tools"?<><button className="secondary" onClick={()=>setView("evaluations")}>Back to Model Evaluation</button><EvaluationCatalog client={client}/><HumanMemoryReview client={client}/><SafetyLabelReview client={client}/></>:view==="finops"?<><FinOpsPage client={client} snapshot={snapshot} connected={connected} onOpen={choose}/></>:view==="settings"?<><BrowserClaimReview key={snapshot?.browser_lease?.run_id??"none"} snapshot={snapshot} enabled={connected&&!busy} onRecover={id=>void perform(async()=>{setSnapshot(await client.recoverBrowser(id));setNotice("Retained claim reconciled. The original run remains inconclusive.")})}/><section className="panel direct-settings"><h2>Instance settings</h2><dl className="facts"><dt>Local endpoint</dt><dd>{endpoint}</dd><dt>Live host opt-in</dt><dd>{!connected?"Unavailable":snapshot?.live_enabled?"Enabled in monitor; n8n launcher also must authorize":"Disabled"}</dd><dt>Browser admission claim</dt><dd>{snapshot?.browser_lease?.state==="claimed"?"Retained claim: "+snapshot.browser_lease.run_id:snapshot?.browser_lease?.state==="unclaimed"?"No retained claim observed (sign-in not verified)":"Unavailable"}</dd><dt>TextGenHub session lock</dt><dd>{snapshot?.browser_session_lock==="present"?"Lock present — ownership not established":snapshot?.browser_session_lock==="none_observed"?"No lock observed (sign-in not verified)":"Unavailable"}</dd><dt>Synchronization</dt><dd>Polls every 2 seconds when available</dd><dt>History</dt><dd>Local persistent history · latest 1,000 records</dd></dl><div className="actions">{connected&&<button className="secondary" disabled={busy||retrying} onClick={()=>void perform(async()=>{setSnapshot(await client.refresh())})}>Refresh now</button>}<button className="secondary" disabled={!snapshot?.connected||busy} onClick={()=>void perform(async()=>{setSnapshot(await client.disconnect());setHistory([]);setInspection(null);setSelected("");setSelectedExecution("")})}>Disconnect</button></div><hr/><h2>Install managed benchmark workflow</h2><p className="muted small">Creates a separate, versioned n8n workflow. Existing workflows are not overwritten. Use a manual trigger for offline safety or local retrieval, or authorize live provider execution here. Paid provider manual/scheduled execution remains blocked; TextGenHub requires separate browser host opt-in.</p><label className="direct-label">Workflow<select aria-label="Managed workflow type" value={installKind} onChange={e=>{setInstallKind(e.target.value as WorkflowKind);setSchedule(false);setInstallApproved(false)}}><option value="provider">Provider reliability</option><option value="safety">Safety degraded-mode</option><option value="retrieval">Local retrieval (actual embeddings)</option><option value="safety-live">Live safety (TextGenHub browser)</option>{Object.keys(MODEL_SUITES).map(s=><option key={s} value={"eval-"+s}>Model evaluation · {s}</option>)}</select></label><label className="approval"><input type="checkbox" disabled={installKind==="provider"||installKind==="eval-memory-review-4vr"} checked={schedule} onChange={e=>{setSchedule(e.target.checked);setInstallApproved(false)}}/>{installKind==="eval-memory-review-4vr"?"Historical review is on-demand only":(installKind==="safety-live"||isModelKind(installKind))?"Schedule daily TextGenHub evaluation at 03:00 (requires unattended host opt-in)":"Schedule daily offline evaluation at 03:00 (Europe/Budapest)"}</label><label className="approval"><input type="checkbox" checked={installApproved} onChange={e=>setInstallApproved(e.target.checked)}/>Create and publish this separate managed workflow in n8n.</label><button className="primary" disabled={!connected||busy||!installApproved||!!snapshot?.workflows.some(w=>w.managed&&w.kind===installKind)} onClick={()=>void perform(async()=>{const result=await client.install(installKind,schedule);setInstallApproved(false);setNotice("Managed workflow created and published.");if(typeof result.workflow_id==="string"){setSelected(result.workflow_id);setSelectedExecution("");setView("workflows")}})}>Install managed workflow</button><small className="muted">The API key needs workflow create/publish permissions for installation. Existing independently launched workflows remain read-only.</small></section></>:view==="alerts"?<><section className="panel"><div className="trace-title"><h2>Observed alerts</h2><span className="muted small">Persisted locally</span></div><p className="muted small">Acknowledgement and resolution are operator dispositions, not proof the underlying defect is fixed. Exact execution evidence remains linked.</p><label className="direct-label">Alert status<select value={alertFilter} onChange={e=>setAlertFilter(e.target.value)}>{["all","open","acknowledged","resolved","unavailable"].map(s=><option key={s}>{s}</option>)}</select></label>{!connected||!snapshot?<p className="muted direct-empty">Alert state unavailable. Reconnect to verify incident history.</p>:!snapshot.alerts.length?<p className="muted direct-empty">No observed regression or execution alerts.</p>:<div className="table-scroll"><table aria-label="Alert lifecycle"><thead><tr><th>Execution</th><th>Observed alert</th><th>Disposition</th><th>Action</th></tr></thead><tbody>{snapshot.alerts.filter(a=>alertFilter==="all"||a.alert.status===alertFilter).map(a=><tr key={a.id}><th><button className="text-button" onClick={()=>choose(a.workflow_id,a.id)}>#{a.id}</button><small>{snapshot.workflows.find(w=>w.id===a.workflow_id)?.name??a.workflow_id}</small><small>{fmt(a.started_ms)}</small></th><td><strong>{pretty(a.alert.kind)}</strong><small>{a.alert.message}</small></td><td>{pretty(a.alert.status)}<small>Acknowledged: {fmt(a.alert.acknowledged_ms)}</small><small>Resolved: {fmt(a.alert.resolved_ms)}</small></td><td>{a.alert.evidence_id&&(a.alert.status==="open"||a.alert.status==="acknowledged")?<button className="secondary" disabled={!connected||busy} onClick={()=>void perform(async()=>{setSnapshot(await client.alertAction(a.id,a.alert.evidence_id!,a.alert.status==="open"?"acknowledge":"resolve"))})}>{a.alert.status==="open"?"Acknowledge":"Resolve"}</button>:<span className="muted small">{a.alert.status==="resolved"?"Recorded":"Unavailable"}</span>}</td></tr>)}</tbody></table></div>}</section></>:<>
 {view==="workflows"&&<><BenchmarkPortfolio client={client} snapshot={snapshot} connected={connected} onRefresh={setSnapshot}/><WorkflowControlPanel client={client} snapshot={snapshot} connected={connected} onHistory={wid=>choose(wid)} runBlockReason={runReason} batchBlockReason={batchReason}
  onBatch={ids=>{if(ids.every(id=>!batchReason(id)))setBatchIds(ids)}}
  onRun={wid=>{const w=snapshot?.workflows.find(x=>x.id===wid);if(w&&w.active&&w.managed&&w.kind)setAction(w)}}/></>}
 {view==="detail"&&<button className="secondary" onClick={()=>setView(destinations[detailSection])}>Back to {detailSection}</button>}
 {view==="detail"&&workflow&&<><div className="direct-selected"><div><span className="eyebrow">WORKFLOW HISTORY</span><h2>{workflow.name}</h2><p className="muted small">ID {workflow.id} · Definition {workflow.fingerprint?.slice(0,12)??"unknown"}</p></div><div className="actions"><a className="secondary" href={editor(workflow)} target="_blank" rel="noreferrer">Open in n8n ↗</a><button className="primary" disabled={!workflowLaunchAvailable(snapshot,workflow,connected,busy||busyWorkflow||pending)||browserKind(workflow.kind)&&blockedBrowser(snapshot)&&!snapshot?.deepseek_evaluation?.ready} onClick={()=>setAction(workflow)}>Run workflow</button></div></div>{browserKind(workflow.kind)&&snapshot?.browser_lease?.state==="claimed"&&<p role="status" className="direct-notice">Browser admission blocked · retained claim <span className="ops-hash">{snapshot.browser_lease.run_id}</span>. Review the original execution in Connection &amp; settings under Browser claim review; do not retry.</p>}{browserKind(workflow.kind)&&snapshot?.browser_lease?.state==="unavailable"&&<p role="status" className="direct-notice">Browser admission unavailable. Review the local lease before another evaluation.</p>}{browserKind(workflow.kind)&&(snapshot?.browser_session_lock==="present"||snapshot?.browser_session_lock==="unavailable")&&<p role="status" className="direct-notice">TextGenHub session {snapshot.browser_session_lock==="present"?"lock present; ownership not established":"state unavailable"}. Review local browser state; do not retry.</p>}
 {((workflow.versions?.length??0)>1||!!selectedRow?.workflow_fingerprint&&!!workflow.fingerprint&&selectedRow.workflow_fingerprint!==workflow.fingerprint)&&<p className="direct-notice">Definition changed. Historical performance may differ across versions. Comparisons require matching known definitions.</p>}
 {workflow.versions?.length? <details className="panel"><summary>Observed definition versions ({workflow.versions.length})</summary><ul>{workflow.versions.map(v=><li key={v.fingerprint}><code>{v.fingerprint.slice(0,12)}</code> · First observed {fmt(v.first_seen_ms)} · Last observed {fmt(v.last_seen_ms)}{v.fingerprint===workflow.fingerprint?" · Current":""}</li>)}</ul></details>:null}
 {!workflow.managed&&<p className="direct-notice">Existing workflow is monitored read-only. Trigger it in the n8n editor; the execution will appear here automatically. Install a managed copy for dashboard execution.</p>}
 {snapshot?.launches.filter(l=>l.workflow_id===workflow.id).slice(0,1).map(l=><p className="direct-notice" key={l.created_ms}>Latest dashboard dispatch: {pretty(l.status)} · {l.mode}{l.execution_id?" · n8n execution #"+l.execution_id:" · Awaiting execution correlation"}</p>)}
 <section className="panel"><div className="trace-title"><div><h2>Execution history</h2><p className="muted small">Automatically synchronized from n8n, including independent manual and scheduled runs.</p></div><label className="select-label">Filter <select aria-label="Filter executions" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}><option value="all">All</option>{["new","running","waiting","success","error","canceled","crashed","unknown","offline_evaluation","live","unavailable"].map(x=><option key={x} value={x}>{pretty(x)}</option>)}</select></label></div>
 <div className="ops-filters"><label className="direct-label">Search executions<input value={executionSearch} onChange={e=>{setExecutionSearch(e.target.value);setPage(0)}} placeholder="ID, trigger, decision…"/></label><label className="direct-label">Time range<select value={range} onChange={e=>{setRange(e.target.value);setPage(0)}}><option value="all">All observed history</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label></div>
 {!rows.length?<p className="direct-empty muted">No matching observed executions.</p>:<div className="table-scroll direct-history"><table aria-label="Execution history"><thead><tr><th>Execution</th><th>Triggered</th><th>Status</th><th>Source</th><th>Data provenance</th><th>Definition</th><th>Output</th></tr></thead><tbody>{rows.map(e=><tr key={e.id} className={selectedRow?.id===e.id?"selected-row":""}><th><button className="text-button" aria-label={"Inspect execution "+e.id} onClick={()=>selectExecution(e.id)}>#{e.id}</button></th><td>{fmt(e.started_ms)}</td><td><Badge status={e.status}/></td><td>{pretty(e.trigger)}</td><td><Provenance kind={e.data_kind}/></td><td>{e.workflow_fingerprint?.slice(0,12)??"Unknown"}{e.workflow_fingerprint&&workflow.fingerprint&&e.workflow_fingerprint!==workflow.fingerprint?" · Older definition":""}</td><td>{e.output_available?pretty(e.decision??"available"):"—"}</td></tr>)}</tbody></table></div>}
 <div className="ops-pagination"><span className="muted small">{matching.length} matching of {history.length} retained executions · Page {pagination.current+1} of {pagination.pages}</span><div className="actions"><button className="secondary" disabled={pagination.current===0} onClick={()=>setPage(pagination.current-1)}>Previous</button><button className="secondary" disabled={pagination.current+1>=pagination.pages} onClick={()=>setPage(pagination.current+1)}>Next</button></div></div></section>
 {selectedRow&&<section className="panel direct-execution"><div className="trace-title"><div><span className="eyebrow">{selectedExecution?"HISTORICAL EXECUTION":"LATEST EXECUTION"}</span><h2>Execution #{selectedRow.id}</h2></div><div className="actions"><Badge status={selectedRow.status}/><Provenance kind={dataKind}/><a className="text-button small" href={editor(workflow,selectedRow.id)} target="_blank" rel="noreferrer">Open actual execution ↗</a>{selectedExecution&&<button className="secondary" onClick={()=>selectExecution("")}>Follow latest</button>}</div></div><div className="direct-execution-facts"><div><span className="eyebrow">TRIGGERED</span><strong>{fmt(selectedRow.started_ms)}</strong></div><div><span className="eyebrow">TRIGGER SOURCE</span><strong>{pretty(selectedRow.trigger)}</strong></div><div><span className="eyebrow">FINISHED</span><strong>{fmt(selectedRow.stopped_ms)}</strong></div><div><span className="eyebrow">OUTPUT</span><strong>{output?pretty(output.decision):"Not available"}</strong></div></div>{current?.alert&&<p className="message error">{current.alert.message}</p>}</section>}
 {current&&<TraceView key={current.id} inspection={current} stale={!connected}/>}
 {output&&"verification_scope" in output&&<p className="direct-notice">Validation set · {output.verification_scope==="reduced"?"Reduced verification (sample only)":"Full validation"}</p>}
 {output?isSafety(output)?<SafetyOutput key={output.run_id} report={output}/>:isRetrieval(output)?<RetrievalOutput key={output.run_id} report={output} checkpoint={false} client={client} history={history.filter(e=>!!selectedRow?.workflow_fingerprint&&e.workflow_fingerprint===selectedRow.workflow_fingerprint)} executionId={current!.id}/>:isLiveSafety(output)?<LiveSafetyOutput key={output.run_id} report={output} checkpoint={false}/>:isModelEvaluation(output)?<ModelEvaluationOutput key={output.run_id} report={output} checkpoint={false} client={client} history={history.filter(e=>!!selectedRow?.workflow_fingerprint&&e.workflow_fingerprint===selectedRow.workflow_fingerprint)} executionId={current!.id}/>:<><section className="panel direct-compare"><label className="direct-label">Compare with historical output<select aria-label="Compare with historical output" value={baselineId} onChange={e=>void compare(e.target.value)}><option value="">Select baseline</option>{history.filter(e=>e.id!==current?.id&&e.output_available&&e.data_kind===dataKind&&!!selectedRow?.workflow_fingerprint&&e.workflow_fingerprint===selectedRow.workflow_fingerprint).map(e=><option key={e.id} value={e.id}>#{e.id} · {fmt(e.started_ms)}</option>)}</select></label><small className="muted">Only matching definitions and compatible mode, workload and runner contracts are compared. Unknown versions are excluded.</small></section><><ProviderOutput report={output} baseline={baseline}/><RunCost ledger={output.finops??null} baselineSelected={!!baselineId} comparison={baseline?compareRunCost(output,baseline):null}/></></>:progress?<RetrievalOutput key={progress.run_id} report={progress} checkpoint={true} client={client} history={history.filter(e=>!!selectedRow?.workflow_fingerprint&&e.workflow_fingerprint===selectedRow.workflow_fingerprint)} executionId={current!.id}/>:liveProgress?<LiveSafetyOutput key={liveProgress.run_id} report={liveProgress} checkpoint={true}/>:modelProgress?<ModelEvaluationOutput key={modelProgress.run_id} report={modelProgress} checkpoint={true} client={client} history={history.filter(e=>!!selectedRow?.workflow_fingerprint&&e.workflow_fingerprint===selectedRow.workflow_fingerprint)} executionId={current!.id}/>:selectedRow&&<section className="panel"><h2>Execution output</h2><p className="muted direct-empty">{workflow.kind==="memory-experiment"?"Memory accounting is available in FinOps. Inspect quality results in n8n.":workflow.kind?"No validated output for this exact execution.":"Unrelated workflow payloads are intentionally not retrieved. Inspect the output in n8n."}</p></section>}
 {output&&<section className="panel"><details><summary>Inspect validated output JSON & provenance</summary><pre className="output-json">{JSON.stringify(output,null,2)}</pre></details></section>}</>}
 </>}
 {view==="settings"&&<DailyProviderSetup enabled={!!snapshot?.live_enabled&&connected&&!busy} installed={!!snapshot?.workflows.some(w=>w.kind==="provider-daily")} onInstall={()=>void perform(async()=>{await client.install("provider-daily",true);setNotice("Daily provider workflow created and published.");})}/>}
 <footer>PSYCHE · Local execution evidence · Not clinical validation</footer></main>
 {batchIds&&<WorkflowBatchDialog liveEnabled={!!snapshot?.live_enabled} client={client} workflows={(snapshot?.workflows??[]).filter(w=>batchIds.includes(w.id))} deepseekStatus={snapshot?.deepseek_evaluation} onClose={()=>setBatchIds(null)} onFinished={()=>void checkRef.current()}/>}
 {action&&<RunDialog workflow={action} deepseekStatus={snapshot?.deepseek_evaluation} liveEnabled={!!snapshot?.live_enabled} dispatchAvailable={workflowLaunchAvailable(snapshot,action,connected,busy||busyWorkflow||pending)} browserBlocked={browserKind(action.kind)&&blockedBrowser(snapshot)} busy={busy} onClose={()=>setAction(null)} onRun={plan=>{if(!workflowLaunchAvailable(snapshot,action,connected,busy||busyWorkflow||pending)||browserKind(action.kind)&&!("model_selection" in plan&&plan.model_selection&&"provider" in plan.model_selection)&&blockedBrowser(snapshot))return;void perform(async()=>{await client.launch(action.id,plan);setAction(null);setSelectedExecution("");setNotice("Dispatch accepted. Waiting for the exact n8n execution to appear.");})}}/>}
 </div>;
}
