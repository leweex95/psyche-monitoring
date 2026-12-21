import {lazy,Suspense,useEffect,useMemo,useState} from "react";
import type {DirectClient,Execution,Snapshot} from "./direct";
import type {FinOpsHistory} from "./finops";
import {buildWorkflowControlRows,type TriggerKind,type Outcome} from "./workflowControl";
import {WorkflowControlTable} from "./WorkflowControlTable";
import {WorkflowInspectorDrawer} from "./WorkflowInspectorDrawer";
import {n8nEditorOrigin} from "./origin";
const ProviderReliabilityChart=lazy(()=>import("./ProviderReliabilityChart").then(m=>({default:m.ProviderReliabilityChart})));

export type ControlFilter="all"|Outcome;
const DAY=86400000;
export function WorkflowControlPanel({client,snapshot,connected,onHistory,onRun,onBatch,runBlockReason,batchBlockReason}:{
 client:DirectClient;snapshot:Snapshot|null;connected:boolean;onHistory:(id:string)=>void;onRun:(id:string)=>void;
 onBatch:(ids:string[])=>void;runBlockReason:(id:string)=>string|null;batchBlockReason:(id:string)=>string|null;
}){
 const [executions,setExecutions]=useState<Execution[]|null>(null);
 const [finops,setFinops]=useState<FinOpsHistory|null>(null);
 const [issues,setIssues]=useState<string[]>([]);
 const [filter,setFilter]=useState<ControlFilter>("all"),[trigger,setTrigger]=useState<TriggerKind|"all">("all");
 const [query,setQuery]=useState(""),[range,setRange]=useState<1|7>(7);
 const [inspected,setInspected]=useState<string|null>(null);
 const [checked,setChecked]=useState<Set<string>>(new Set());
 useEffect(()=>{
  let stopped=false;let timer:ReturnType<typeof setTimeout>;
  if(!connected){setExecutions(null);setFinops(null);setIssues([]);return}
  async function load(){
   const [ops,cost]=await Promise.allSettled([client.operations(),client.finops()]);
   if(stopped)return;
   const now=Date.now(),fresh=(ms:number|null)=>ms!==null&&now-ms<25000;
   const errors:string[]=[];
   if(ops.status==="fulfilled"&&ops.value.connected&&fresh(ops.value.last_sync_ms))setExecutions(ops.value.executions);
   else {setExecutions(null);errors.push("Execution history unavailable or stale");}
   if(cost.status==="fulfilled"&&cost.value.connected&&fresh(cost.value.last_sync_ms))setFinops(cost.value);
   else {setFinops(null);errors.push("Cost history unavailable or stale");}
   setIssues(errors);timer=setTimeout(load,10000);
  }
  void load();return()=>{stopped=true;clearTimeout(timer)};
 },[client,connected]);
 const now=Date.now();
 const rows=useMemo(()=>buildWorkflowControlRows(connected?(snapshot?.workflows??[]):(snapshot?.workflows??[]).map(w=>({...w,latest:null})),executions??[],finops,Date.now(),range*DAY),[snapshot,connected,executions,finops,range]);
 const hasProvider=rows.some(r=>r.kind==="provider"&&!r.readOnly);
 const archived=hasProvider?(snapshot?.workflows??[]).filter(w=>!w.managed&&!w.active&&/\bProvider Reliability Benchmark v2\b/i.test(w.name)):[];
 const archivedIds=new Set(archived.map(w=>w.id));
 const matching=rows.filter(r=>!archivedIds.has(r.id)).filter(r=>(filter==="all"||r.health.latest===filter)&&(trigger==="all"||r.schedule.triggerKind===trigger)
  &&[r.displayName,r.name,r.purpose,r.definitionHash??""].some(s=>s.toLowerCase().includes(query.trim().toLowerCase())));
 const selected=rows.find(r=>r.id===inspected);
 function toggle(id:string){setChecked(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next})}
 function toggleAll(ids:string[]){setChecked(old=>{const next=new Set(old),remove=ids.every(id=>old.has(id));for(const id of ids)if(remove)next.delete(id);else next.add(id);return next})}
 const selectedIds=rows.filter(r=>checked.has(r.id)).map(r=>r.id);
 const endpoint=n8nEditorOrigin(snapshot?.endpoint??"http://127.0.0.1:5678");
 return <section className="workflow-control">
  {!!issues.length&&connected&&<p className="muted small" role="status">{issues.join(" · ")}</p>}
  <div className="panel control-panel">
   <div className="trace-title"><div><h2>Workflow control panel</h2><p className="muted small">Browse evaluations by purpose and inspect their recent runs.</p></div></div>
   <div className="control-filters">
    <div className="control-pills" aria-label="Workflow status">{([["all","All"],["failed","Failed"],["success","Success"],["inconclusive","Inconclusive"],["attention","Attention"],["no_data","No Data"]] as const).map(([k,label])=><button key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)}>{label}</button>)}</div>
    <label className="direct-label">Search<input aria-label="Search workflows" placeholder="Search workflows" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <label className="direct-label">Trigger<select aria-label="Trigger filter" value={trigger} onChange={e=>setTrigger(e.target.value as TriggerKind|"all")}><option value="all">All triggers</option>{(["schedule","webhook","manual","none"] as const).map(t=><option key={t} value={t}>{t==="none"?"Unknown":t}</option>)}</select></label>
   </div>
   {!!selectedIds.length&&<div className="batch-toolbar" role="status"><strong>{selectedIds.length} selected</strong><button className="secondary" onClick={()=>setChecked(new Set())}>Clear</button><button className="primary" disabled={selectedIds.some(id=>!!batchBlockReason(id))} title={selectedIds.map(id=>batchBlockReason(id)).find(Boolean)??undefined} onClick={()=>onBatch(selectedIds)}>Run selected</button>{selectedIds.some(id=>!!batchBlockReason(id))&&<span className="muted small">{selectedIds.map(id=>batchBlockReason(id)).find(Boolean)}</span>}</div>}
   {matching.length?<WorkflowControlTable rows={matching} selectedId={inspected} checked={checked} onOpen={r=>setInspected(r.id)} onRun={onRun} onToggle={toggle} onToggleAll={toggleAll} runBlockReason={runBlockReason} batchBlockReason={batchBlockReason} canConfigure={id=>!!snapshot?.workflows.some(w=>w.id===id&&w.active&&w.managed&&w.kind)}/>:<p className="direct-empty muted">{connected?"No workflows match.":"Workflow discovery is unavailable."}</p>}
   {!!archived.length&&<details className="legacy-workflows"><summary>Archived provider benchmark references ({archived.length})</summary><p className="muted small">Inactive legacy definitions remain available for historical review.</p>{archived.map(w=><p key={w.id}><a className="text-button" href={endpoint+"/workflow/"+encodeURIComponent(w.id)} target="_blank" rel="noreferrer">{w.name} ↗</a></p>)}</details>}
   {connected&&matching.some(r=>r.category==="Providers")&&<Suspense fallback={<p className="muted">Loading provider chart…</p>}><ProviderReliabilityChart client={client} workflowId={snapshot?.workflows.find(w=>w.kind==="provider-daily")?.id??null} endpoint={endpoint}/></Suspense>}
   <p className="muted small">{matching.length} of {rows.length} workflows · Select all applies to available workflows in the current view.</p>
  </div>
  {selected&&<WorkflowInspectorDrawer key={selected.id} row={selected} endpoint={endpoint} costRuns={(finops?.runs??[]).filter(r=>r.workflow_id===selected.id&&r.data_kind==="live"&&r.started_ms!==null&&r.started_ms>=now-range*DAY&&r.started_ms<=now)} onClose={()=>setInspected(null)} onHistory={()=>{setInspected(null);onHistory(selected.id)}}/>}
 </section>;
}
