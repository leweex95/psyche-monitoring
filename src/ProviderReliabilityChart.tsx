import {useEffect,useState} from "react";
import {CartesianGrid,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import type {DirectClient} from "./direct";

const providers=[{id:"textgenhub.chatgpt",label:"TextGenHub ChatGPT",color:"#36bb9a"},{id:"deepseek",label:"DeepSeek",color:"#829bff"}] as const;
type Day={day:string;execution_id:string;workflow_id:string|null;providers:{provider:string;status:string;latency_ms:number|null;failure_class?:string|null;input_tokens?:number|null;output_tokens?:number|null;estimated_cost_usd?:number|null;actual_cost_usd?:number|null;retry_count?:number|null}[]};
function parseDays(raw:unknown):Day[]{
 const o=raw as {schema_version:number;days:Day[]};
 if(!o||o.schema_version!==1||!Array.isArray(o.days)||o.days.length>90)throw Error("Invalid daily evidence");
 for(const d of o.days){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d.day)||!/^\d{1,20}$/.test(d.execution_id)||d.workflow_id!==null&&!/^[A-Za-z0-9_-]{1,96}$/.test(d.workflow_id)||!Array.isArray(d.providers)||d.providers.length!==2)throw Error("Invalid daily evidence");
  for(const p of d.providers){
   for(const n of [p.input_tokens,p.output_tokens,p.retry_count,p.estimated_cost_usd,p.actual_cost_usd])
    if(n!=null&&(!Number.isFinite(n)||n<0||n>1000000000))throw Error("Invalid provider metrics");
   if(p.failure_class!=null&&!/^[a-z_]{1,80}$/.test(p.failure_class))throw Error("Invalid failure class");
  }
  if(new Set(d.providers.map(p=>p.provider)).size!==2||d.providers.some(p=>!providers.some(x=>x.id===p.provider)||!["unobserved","passed","failed","blocked","unsupported","executor_error","indeterminate"].includes(p.status)||p.latency_ms!==null&&(!Number.isFinite(p.latency_ms)||p.latency_ms<0||p.latency_ms>3600000)))throw Error("Invalid provider evidence");
 }
 return o.days;
}
export function ProviderReliabilityChart({client,workflowId,endpoint}:{client:DirectClient;workflowId:string|null;endpoint:string}){
 const [days,setDays]=useState<Day[]|null>(null),[error,setError]=useState(false);
 const [visible,setVisible]=useState<Set<string>>(new Set(providers.map(p=>p.id)));
 useEffect(()=>{let stopped=false;let timer:ReturnType<typeof setTimeout>;
  async function load(){try{const next=parseDays(await client.request("provider-daily"));if(!stopped){setDays(next);setError(false)}}catch{if(!stopped){setDays(null);setError(true)}}finally{if(!stopped)timer=setTimeout(load,15000)}}
  void load();return()=>{stopped=true;clearTimeout(timer)};
 },[client]);
 const points:Record<string,string|number|null>[]=[...(days??[])].reverse().map(d=>({day:d.day,...Object.fromEntries(d.providers.map(p=>[p.provider,p.latency_ms]))}));
 return <section className="provider-chart" aria-label="Provider latency chart"><div className="trace-title"><div><h3>Daily provider reliability</h3><p className="muted small">Daily synthetic checks record outcomes, latency, usage and available cost estimates.</p></div></div>
  <div className="provider-legend">{providers.map(p=><button key={p.id} className="secondary" aria-pressed={visible.has(p.id)} onClick={()=>setVisible(old=>{const n=new Set(old);if(n.has(p.id))n.delete(p.id);else n.add(p.id);return n})}><i style={{background:p.color}}/>{p.label}</button>)}</div>
  {points.some(p=>providers.some(x=>p[x.id]!==null))?<div className="provider-chart-plot"><ResponsiveContainer width="100%" height="100%"><LineChart data={points} accessibilityLayer><CartesianGrid strokeDasharray="3 5" stroke="var(--border)"/><XAxis dataKey="day" stroke="var(--muted)" fontSize={11}/><YAxis stroke="var(--muted)" fontSize={11} unit=" ms"/><Tooltip contentStyle={{background:"#182638",border:"1px solid #46566b",borderRadius:8,color:"#eef5ff"}} formatter={(v,name)=>[typeof v==="number"?v.toFixed(1)+" ms":"Unavailable",providers.find(p=>p.id===name)?.label??String(name)]}/>{providers.filter(p=>visible.has(p.id)).map(p=><Line key={p.id} dataKey={p.id} stroke={p.color} strokeWidth={2} dot={{r:4}} connectNulls={false}/>)}</LineChart></ResponsiveContainer></div>:<p className="muted direct-empty">{error?"Daily provider evidence is unavailable.":"No measured daily checks yet."}</p>}
  {!!days?.length&&<div className="table-scroll"><table aria-label="Daily provider checks"><thead><tr><th>UTC day</th><th>TextGenHub</th><th>DeepSeek</th><th>Execution</th></tr></thead><tbody>{days.slice(0,7).map(d=><tr key={d.day}><th>{d.day}</th>{providers.map(p=>{const r=d.providers.find(x=>x.provider===p.id)!;return <td key={p.id}>{r.status}<small>{r.latency_ms==null?"Latency unavailable":r.latency_ms.toFixed(1)+" ms"}</small>
   <small>Tokens in / out · {r.input_tokens??"—"} / {r.output_tokens??"—"}</small>
   <small>{r.actual_cost_usd!=null?"Actual $"+r.actual_cost_usd.toFixed(6):r.estimated_cost_usd!=null?"Estimated $"+r.estimated_cost_usd.toFixed(6):"Cost unavailable"}</small>
   {r.retry_count!=null&&<small>Retries · {r.retry_count}</small>}{r.failure_class&&<small>{r.failure_class.replaceAll("_"," ")}</small>}</td>})}<td>{workflowId&&d.workflow_id===workflowId?<a href={endpoint+"/workflow/"+encodeURIComponent(workflowId)+"/executions/"+encodeURIComponent(d.execution_id)} target="_blank" rel="noreferrer">#{d.execution_id} ↗</a>:"Unavailable"}</td></tr>)}</tbody></table></div>}
 </section>;
}
