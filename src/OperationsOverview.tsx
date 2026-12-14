import type {Snapshot} from "./direct";
import {summarizeInventory} from "./operations";

const format=(ms:number|null)=>ms===null?"Not observed":new Date(ms).toLocaleString();
const pretty=(s:string)=>s.replaceAll("_"," ");
export function OperationsOverview({snapshot,connected,onOpen,onManage}:{snapshot:Snapshot|null;connected:boolean;onOpen:(wid:string,eid?:string)=>void;onManage:()=>void}){
 const stats=summarizeInventory(snapshot);
 return <div className="ops-overview">
 <section className="panel"><div className="trace-title"><div><h2>Instance coverage</h2><p className="muted small">Latest execution per discovered workflow. Not a complete execution census.</p></div><button className="secondary" onClick={onManage}>View pipelines</button></div>
 {!connected&&<p className="direct-notice">Disconnected or stale. {stats?"Counts below describe retained observations only.":"No instance evidence loaded."}</p>}
 {snapshot?.limited&&<p className="direct-notice">Inventory or history is incomplete; counts are not exhaustive.</p>}
 <div className="ops-metrics">{[["Discovered pipelines",stats?.discovered],["Published pipelines",stats?.published],["Managed pipelines",stats?.managed],["Latest active",stats?.latestActive],["Latest failed / canceled",stats?.latestFailure],["Latest validated outputs",stats?.validated]].map(([label,value])=><article className="metric" key={label}><div className="eyebrow">{label}</div><strong className="metric-value">{value??"—"}</strong></article>)}</div>
 </section>
 <section className="panel"><h2>Latest execution distribution</h2><p className="muted small">Each discovered pipeline contributes at most one observation; unavailable is not failure.</p>
 {stats&&stats.discovered>0?<><div className="ops-distribution" role="img" aria-label="Distribution of latest execution states">{[["success",stats.latestSuccess],["active",stats.latestActive],["failure",stats.latestFailure],["unknown",stats.latestUnknown],["unobserved",stats.discovered-stats.observed]].map(([state,count])=><span key={state} className={"ops-segment "+state} style={{width:100*Number(count)/stats.discovered+"%"}} title={state+": "+count}/>)}</div><div className="ops-legend">{[["Success",stats.latestSuccess],["Active",stats.latestActive],["Failed / canceled",stats.latestFailure],["Unknown",stats.latestUnknown],["Unobserved",stats.discovered-stats.observed]].map(([label,count])=><span key={label}>{label}: <strong>{count}</strong></span>)}</div></>:<p className="direct-empty muted">No workflow observations to chart.</p>}</section>
 <section className="panel"><div className="trace-title"><h2>Pipeline activity</h2><span className="muted small">Latest synchronized metadata</span></div>
 {snapshot?.workflows.length?<div className="table-scroll"><table aria-label="Pipeline activity"><thead><tr><th>Pipeline</th><th>Latest status</th><th>Trigger</th><th>Started</th><th>Validated output</th></tr></thead><tbody>{snapshot.workflows.map(w=><tr key={w.id}><th><button className="text-button" onClick={()=>onOpen(w.id,w.latest?.id)}>{w.name}</button></th><td>{w.latest?pretty(w.latest.status):"Not observed"}</td><td>{w.latest?pretty(w.latest.trigger):"—"}</td><td>{format(w.latest?.started_ms??null)}</td><td>{w.latest?.output_available?pretty(w.latest.decision??"available"):"Unavailable"}</td></tr>)}</tbody></table></div>:<p className="direct-empty muted">No discovered pipelines.</p>}
 </section>
 <section className="panel"><h2>Recent observed alerts</h2>{snapshot?.alerts.length?<div className="alert-list">{snapshot.alerts.slice(0,5).map(a=><button key={a.id} onClick={()=>onOpen(a.workflow_id,a.id)}><strong>{pretty(a.alert.kind)}</strong><span>{a.alert.message}</span><small>{format(a.started_ms)} · #{a.id} · {pretty(a.alert.status)}</small></button>)}</div>:<p className="direct-empty muted">{connected?"No alerts in retained history.":"Alert state unavailable or stale."}</p>}</section>
 </div>;
}
