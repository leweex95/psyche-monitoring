import {useEffect,useRef} from "react";
import type {WorkflowControlRow} from "./workflowControl";
import {categories,categoryDescriptions} from "./workflowCatalog";
import {GroupHelp} from "./GroupHelp";

export function WorkflowControlTable({rows,endpoint,selectedId,checked,onOpen,onRun,onToggle,onToggleAll,runBlockReason,batchBlockReason,canConfigure}:{
 rows:WorkflowControlRow[];endpoint:string;selectedId:string|null;checked:Set<string>;
 onOpen:(r:WorkflowControlRow)=>void;onRun:(id:string)=>void;onToggle:(id:string)=>void;
 onToggleAll:(ids:string[])=>void;runBlockReason:(id:string)=>string|null;batchBlockReason:(id:string)=>string|null;canConfigure:(id:string)=>boolean;
}){
 const eligible=rows.filter(r=>canConfigure(r.id)).map(r=>r.id);
 const all=eligible.length>0&&eligible.every(id=>checked.has(id));
 const some=eligible.some(id=>checked.has(id));
 const checkbox=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(checkbox.current)checkbox.current.indeterminate=some&&!all},[some,all]);
 const sections=categories.map(label=>({label,rows:rows.filter(r=>r.category===label).sort((a,b)=>label==="Safety"?(a.displayName==="Safety evaluation"?-1:b.displayName==="Safety evaluation"?1:0):0)})).filter(s=>s.rows.length);
 return <div className="table-scroll control-table-wrap"><table className="control-table" aria-label="Workflow control table">
  <thead><tr><th className="select-cell"><label className="select-all"><input ref={checkbox} type="checkbox" aria-label="Select all available workflows in view" checked={all} disabled={!eligible.length} onChange={()=>onToggleAll(eligible)}/>All</label></th><th>Workflow</th><th>Availability</th><th>Recent outcomes</th><th>Last run</th><th>Actions</th><th>n8n</th></tr></thead>
  {sections.map(s=>{const ids=s.rows.filter(r=>canConfigure(r.id)).map(r=>r.id);const groupAll=ids.length>0&&ids.every(id=>checked.has(id));return <tbody key={s.label}>{s.label&&<tr className="control-group"><th colSpan={7}><div className="group-heading"><strong>{s.label}</strong><span className="group-count">{s.rows.length}</span><GroupHelp text={categoryDescriptions[s.label]}/><label className="group-select"><input type="checkbox" aria-label={"Select all available "+s.label+" workflows"} disabled={!ids.length} checked={groupAll} onChange={()=>onToggleAll(ids)}/> Select group</label></div></th></tr>}{s.rows.map(r=>{
   const reason=runBlockReason(r.id);
   return <tr key={r.id} className={selectedId===r.id||checked.has(r.id)?"selected-row":""} onClick={()=>onOpen(r)}>
    <td className="select-cell" onClick={e=>e.stopPropagation()}><input type="checkbox" aria-label={"Select "+r.displayName} checked={checked.has(r.id)} disabled={!eligible.includes(r.id)&&!checked.has(r.id)} title={batchBlockReason(r.id)??undefined} onChange={()=>onToggle(r.id)}/></td>
    <th scope="row"><button className="text-button control-name" onClick={e=>{e.stopPropagation();onOpen(r)}}>{r.displayName}</button><small className="workflow-purpose">{r.purpose}</small></th>
    <td><span className={"availability "+(reason?"blocked":"ready")}><i/>{reason?"Unavailable":"Ready"}</span>{reason&&<small>{reason}</small>}</td>
    <td><span className={"control-outcome "+r.health.latest}>{r.health.latest==="no_data"?"No data":r.health.latest}</span>
     <div className="control-strip" aria-label="Recent outcomes">{r.health.recent.slice(0,12).reverse().map(run=><span key={run.id} className={run.outcome} title={"#"+run.id+" · "+run.status}/>)}</div>
     <small>{r.health.recent.length?r.health.successCount+" passed · "+r.health.failedCount+" failed":"Outcome evidence unavailable"}</small></td>
    <td className="last-run">{r.schedule.lastRunAt?<><strong>{new Date(r.schedule.lastRunAt).toLocaleDateString()}</strong><small>{new Date(r.schedule.lastRunAt).toLocaleTimeString()}</small></>:"—"}</td>
    <td className="row-actions" onClick={e=>e.stopPropagation()}><button className="secondary control-run" onClick={()=>onOpen(r)}>Inspect</button><button className="secondary control-run" disabled={!canConfigure(r.id)} title={reason??undefined} onClick={()=>onRun(r.id)}>Run</button></td>
    <td className="row-n8n"><a className="secondary control-run" href={endpoint+"/workflow/"+encodeURIComponent(r.id)} target="_blank" rel="noreferrer" aria-label={"Open "+r.displayName+" in n8n (new tab)"} onClick={e=>e.stopPropagation()}>Open ↗</a></td>
   </tr>
  })}</tbody>})}
 </table></div>;
}
