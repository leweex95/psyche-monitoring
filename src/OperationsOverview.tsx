import {useEffect,useState} from "react";
import type {DirectClient,Execution,Snapshot} from "./direct";
import {parseBudgetState,money,type BudgetState} from "./budget";
import type {FinOpsHistory} from "./finops";
import {workflowLabel} from "./workflowCatalog";

export function OperationsOverview({client,snapshot,connected,onOpen,onManage}:{client:DirectClient;snapshot:Snapshot|null;connected:boolean;onOpen:(wid:string,eid?:string)=>void;onManage:()=>void}){
 const [range,setRange]=useState<1|7>(1);
 const [data,setData]=useState<{executions:Execution[];finops:FinOpsHistory|null;budget:BudgetState|null;limited:boolean}|null>(null);
 useEffect(()=>{
  let stopped=false;let timer:ReturnType<typeof setTimeout>;
  if(!connected){setData(null);return}
  async function load(){
   const [ops,cost,budget]=await Promise.allSettled([client.operations(),client.finops(),client.request("budget").then(parseBudgetState)]);
   if(stopped)return;
   const fresh=(v:{connected:boolean;last_sync_ms:number|null})=>v.connected&&v.last_sync_ms!==null&&Date.now()-v.last_sync_ms<25000;
   setData(ops.status==="fulfilled"&&fresh(ops.value)?{executions:ops.value.executions,finops:cost.status==="fulfilled"&&fresh(cost.value)?cost.value:null,budget:budget.status==="fulfilled"?budget.value:null,limited:ops.value.discovery_limited||ops.value.history_at_capacity}:null);
   timer=setTimeout(load,10000);
  }
  void load();return()=>{stopped=true;clearTimeout(timer)};
 },[client,connected]);
 const now=Date.now(),start=now-range*86400000;
 const ids=new Set(snapshot?.workflows.map(w=>w.id)??[]);
 const runs=(data?.executions??[]).filter(e=>ids.has(e.workflow_id)&&e.started_ms!==null&&e.started_ms>=start&&e.started_ms<=now);
 const passed=runs.filter(e=>e.status==="success").length;
 const failed=runs.filter(e=>["error","crashed","canceled"].includes(e.status)).length;
 const other=runs.length-passed-failed;
 const scheduled=snapshot?.workflows.filter(w=>w.active&&w.schedule).length;
 const costs=(data?.finops?.runs??[]).filter(r=>ids.has(r.workflow_id)&&r.data_kind==="live"&&r.started_ms!==null&&r.started_ms>=start&&r.started_ms<=now&&r.estimated_cost_usd!==null);
 const spend=costs.length?costs.reduce((sum,r)=>sum+r.estimated_cost_usd!,0):null;
 const failures=runs.filter(e=>["error","crashed","canceled"].includes(e.status)).sort((a,b)=>(b.started_ms??0)-(a.started_ms??0)).slice(0,5);
 return <div className="ops-overview overview-clean">
  <div className="overview-toolbar"><div><h2>At a glance</h2><p className="muted small">Scheduled automation, recent outcomes and known spend.</p></div><div className="control-range" aria-label="Overview time range">{([1,7] as const).map(d=><button key={d} aria-pressed={range===d} onClick={()=>setRange(d)}>{d===1?"24h":"7d"}</button>)}</div></div>
  {!connected&&<p className="direct-notice">Connection unavailable or stale. Reconnect to see current activity.</p>}
  {data?.limited&&<p className="direct-notice">Local history is limited. Counts reflect retained observations.</p>}
  <div className="overview-metrics">
   <article className="metric"><span className="eyebrow">Scheduled workflows</span><strong className="metric-value">{connected?scheduled??"—":"—"}</strong><button className="text-button" onClick={onManage}>View workflows →</button></article>
   <article className="metric"><span className="eyebrow">Run outcomes</span><strong className="metric-value">{data&&connected?passed+failed:"—"}</strong><small>{data&&connected?`${passed} passed · ${failed} failed / canceled`:"History unavailable"}</small>{data&&connected&&other>0&&<small>{other} active or unknown</small>}</article>
   <article className="metric"><span className="eyebrow">Estimated spend</span><strong className="metric-value">{money(connected?spend:null)}</strong><small>{connected&&spend!==null?`${costs.length} priced runs`:"Cost evidence unavailable"}</small>{data?.budget?.configured&&<small>Daily reservation limit · {money(data.budget.policy?.max_daily_reserved_usd??null)}</small>}</article>
  </div>
  <section className="panel"><div className="trace-title"><div><h2>Recent failures</h2><p className="muted small">Latest failed or canceled runs in the selected period.</p></div></div>
   {!connected||!data?<p className="muted">Execution history unavailable.</p>:failures.length?<div className="overview-failures">{failures.map(e=>{const w=snapshot?.workflows.find(w=>w.id===e.workflow_id);return <button key={e.id} onClick={()=>onOpen(e.workflow_id,e.id)}><span><strong>{w?workflowLabel(w).name:e.workflow_id}</strong><small>#{e.id} · {new Date(e.started_ms!).toLocaleString()}</small></span><span className="control-outcome failed">{e.status}</span></button>})}</div>:<p className="muted">No failures observed in this period.</p>}
  </section>
  <section className="panel"><div className="trace-title"><div><h2>Alerts</h2><p className="muted small">Open items requiring review.</p></div></div>
   {!connected?<p className="muted">Alert state unavailable.</p>:snapshot?.alerts.some(a=>a.alert.status!=="resolved")?<div className="overview-failures">{snapshot.alerts.filter(a=>a.alert.status!=="resolved").slice(0,5).map(a=><button key={a.id} onClick={()=>onOpen(a.workflow_id,a.id)}><span><strong>{a.alert.kind.replaceAll("_"," ")}</strong><small>{a.alert.message}</small></span><span>Review →</span></button>)}</div>:<p className="muted">No open alerts observed.</p>}
  </section>
 </div>;
}
