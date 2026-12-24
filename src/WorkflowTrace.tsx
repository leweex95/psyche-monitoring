import {useRef,useState} from "react";
import type {Trace,TraceNode} from "./telemetry";
import type {NodeIterations} from "./direct";
const labels:Record<string,string>={unobserved:"Not observed",running:"Running",finished:"Finished",failed:"Failed",passed:"Passed",completed:"Completed",unsupported:"Unsupported",blocked:"Blocked",executor_error:"Executor error",indeterminate:"Indeterminate"};
const format=(ms:number|null)=>ms===null?"—":new Date(ms).toLocaleTimeString();
function duration(node:TraceNode){return node.started_ms!==null&&node.finished_ms!==null&&node.finished_ms>=node.started_ms?((node.finished_ms-node.started_ms)/1000).toFixed(2)+" s":"—"}
export function WorkflowTrace({trace,stale,active,directSource,iterations}:{trace:Trace|null;stale:boolean;active:boolean;directSource?:string;iterations?:NodeIterations[]}){
 const [selected,setSelected]=useState("");
 const [filter,setFilter]=useState("all");
 const canvas=useRef<HTMLDivElement>(null);
 if(!trace)return <section className="trace-panel"><h3>Native n8n workflow</h3><p className="muted small">No native events received for this experiment. Waiting for the actual execution graph.</p></section>;
 const current=trace.nodes.find(n=>n.status==="running");
 const detail=trace.nodes.find(n=>n.id===selected)??current??[...trace.nodes].reverse().find(n=>n.status!=="unobserved")??trace.nodes[0];
 const tasks=iterations?.find(n=>n.node_id===detail?.id);
 // Use actual edges to derive topological layers. Keep branches vertically separated.
 const levels=new Map(trace.nodes.map(n=>[n.id,0]));
 for(let i=0;i<trace.nodes.length-1;i++){let changed=false;for(const e of trace.edges){const l=(levels.get(e.from)??0)+1;if(l>(levels.get(e.to)??0)&&l<trace.nodes.length){levels.set(e.to,l);changed=true}}if(!changed)break}
 const positions=new Map<string,{x:number;y:number}>();
 const perLevel=new Map<number,number>();
 const colWidth=178,nodeWidth=154,nodeHeight=72;
 for(const n of trace.nodes){const level=levels.get(n.id)??0;const slot=perLevel.get(level)??0;perLevel.set(level,slot+1);positions.set(n.id,{x:12+colWidth*level,y:12+slot*92})}
 const width=24+(Math.max(...levels.values())+1)*colWidth;
 const height=24+Math.max(...perLevel.values())*92;
 const filtered=trace.probes.filter(p=>filter==="all"||p.status===filter);
 return <section className="trace-panel" aria-label="Native n8n workflow">
  <div className="trace-title"><div><h3>Native n8n workflow</h3><p className="muted small">{directSource==="n8n_saved_execution"?"Saved execution evidence":directSource==="n8n_metadata_only"?"Discovered graph — no node events":"Actual node lifecycle events"} · execution {trace.execution_id??"not observed"} · {trace.state}</p></div><span className={"trace-status "+(stale?"failed":trace.available?"finished":"unobserved")}>{stale?"Stale connection":!trace.available?"Node evidence unavailable":active?"Live observations":"Last observed execution"}</span></div>
  <div className="trace-summary"><span><strong>{trace.nodes.filter(n=>n.status==="finished").length}</strong> nodes finished</span>{trace.probes.length>0&&<span><strong>{trace.probes.filter(p=>!["running","unobserved","missing"].includes(p.status)).length}/{trace.probes.length}</strong> probes finalized</span>}<span>Last native event <strong>{format(trace.last_event_ms)}</strong></span><span>Sample <strong>{format(trace.observed_ms)}</strong></span></div>
  <div className="trace-tools"><small className="muted">Scroll the graph and select a node to inspect its observed timestamps. Finished is not provider success.</small><button className="secondary" disabled={!current} onClick={()=>{if(!current)return;setSelected(current.id);canvas.current?.scrollTo({left:Math.max(0,(positions.get(current.id)?.x??0)-80),behavior:"smooth"})}}>Follow active node</button></div>
  <div className="trace-scroll" ref={canvas}><div className="trace-canvas" style={{width,height}}>
   <svg className="trace-wires" width={width} height={height} aria-hidden="true"><defs><marker id="trace-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="#62748a"/></marker></defs>{trace.edges.map((e,i)=>{const a=positions.get(e.from)!,b=positions.get(e.to)!;const x=a.x+nodeWidth,y=a.y+nodeHeight/2,tx=b.x,ty=b.y+nodeHeight/2;return <path key={i} d={`M${x} ${y} C${x+12} ${y}, ${tx-12} ${ty}, ${tx} ${ty}`} fill="none" stroke="#62748a" strokeWidth="1.5" markerEnd="url(#trace-arrow)"/>})}</svg>
   {trace.nodes.map(n=>{const p=positions.get(n.id)!;return <button key={n.id} style={{left:p.x,top:p.y,width:nodeWidth,height:nodeHeight}} className={"trace-node "+n.status+(detail?.id===n.id?" active-node":"")} aria-pressed={detail?.id===n.id} aria-label={n.name+" · "+labels[n.status]} onClick={()=>setSelected(n.id)}><span className="node-type">{n.type}</span><strong>{n.name}</strong><span className={"node-state "+n.status}>{labels[n.status]}</span></button>})}
  </div></div>
  {detail&&<div className="trace-detail"><div><span className="eyebrow">Selected node</span><strong>{detail.name}</strong><span className={"node-state "+detail.status}>{labels[detail.status]}</span></div><dl className="facts"><dt>Started</dt><dd>{format(detail.started_ms)}</dd><dt>Finished</dt><dd>{format(detail.finished_ms)}</dd><dt>Duration</dt><dd>{duration(detail)}</dd></dl>
   {tasks&&<div><strong>Saved task iterations · {tasks.total}</strong>{tasks.truncated&&<p className="muted small">Showing {tasks.iterations.length} retained iterations.</p>}
    <div className="table-scroll"><table aria-label="Node iterations"><thead><tr><th>Iteration</th><th>Status</th><th>Started</th><th>Duration</th></tr></thead><tbody>{tasks.iterations.map(t=><tr key={t.index}><td>{t.index+1}</td><td>{labels[t.status]}</td><td>{format(t.started_ms)}</td><td>{duration({...detail,...t})}</td></tr>)}</tbody></table></div></div>}
  </div>}
  {trace.probes.length>0&&<><div className="trace-title"><div><h3>{trace.probes.some(p=>p.profile==="local-retrieval"||p.profile==="textgenhub.chatgpt"&&p.probe.startsWith("Case "))?"Individual evaluation cases":"Individual probes"}</h3><p className="muted small">Durable connector records, independent of node status.</p></div><label className="select-label">Status <select aria-label="Filter probe status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All</option>{Object.entries(labels).filter(([k])=>k!=="finished").map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
  <div className="probe-grid">{filtered.map(p=><div key={p.index} className={"probe-tile "+p.status}><span className="eyebrow">#{p.index+1} · rep {p.repetition}</span><strong>{p.profile}</strong><span>{p.probe}</span><span className={"node-state "+p.status}>{labels[p.status]??p.status}</span></div>)}</div>{!filtered.length&&<p className="muted small">No probes match this status.</p>}</>}
 </section>;
}
