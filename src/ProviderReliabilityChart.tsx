import {useEffect,useState} from "react";
import {CartesianGrid,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import type {DirectClient} from "./direct";

const providers=[{id:"textgenhub.chatgpt",label:"TextGenHub ChatGPT",color:"#36bb9a"},{id:"deepseek",label:"DeepSeek",color:"#829bff"}] as const;
type Day={source?:"github_actions";day:string;started_ms?:number|null;execution_id:string;workflow_id:string|null;providers:{provider:string;status:string;latency_ms:number|null;failure_class?:string|null;input_tokens?:number|null;output_tokens?:number|null;token_source?:"estimated"|null;estimated_cost_usd?:number|null;actual_cost_usd?:number|null;retry_count?:number|null}[]};
const outcomeClass:Record<string,string>={passed:"success",failed:"failed",blocked:"attention",unsupported:"attention",executor_error:"failed",indeterminate:"inconclusive",unobserved:"no_data"};
const outcomeLabel:Record<string,string>={passed:"Passed",failed:"Failed",blocked:"Blocked",unsupported:"Unsupported",executor_error:"Executor error",indeterminate:"Inconclusive",unobserved:"No data"};
const timestamp=(d:Day)=>d.started_ms!=null?new Date(d.started_ms).toISOString().replace("T"," ").replace(/\.\d{3}Z$/," UTC"):d.day+" · time unavailable";
function parseDays(raw:unknown):Day[]{
 const o=raw as {schema_version:number;days:Day[]};
 if(!o||o.schema_version!==1||!Array.isArray(o.days)||o.days.length>90)throw Error("Invalid daily evidence");
 for(const d of o.days){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d.day)||!/^\d{1,20}$/.test(d.execution_id)||d.workflow_id!==null&&!/^[A-Za-z0-9_-]{1,96}$/.test(d.workflow_id)||!Array.isArray(d.providers)||d.providers.length!==2)throw Error("Invalid daily evidence");
  if(d.started_ms!=null&&(!Number.isSafeInteger(d.started_ms)||d.started_ms<=0||d.started_ms>253402300799999||new Date(d.started_ms).toISOString().slice(0,10)!==d.day))throw Error("Invalid timestamp");
  for(const p of d.providers){
   for(const n of [p.input_tokens,p.output_tokens,p.retry_count,p.estimated_cost_usd,p.actual_cost_usd])
    if(n!=null&&(!Number.isFinite(n)||n<0||n>1000000000))throw Error("Invalid provider metrics");
   if(p.failure_class!=null&&!/^[a-z_]{1,80}$/.test(p.failure_class))throw Error("Invalid failure class");
   if(p.token_source!=null&&p.token_source!=="estimated")throw Error("Invalid token source");
  }
  if(new Set(d.providers.map(p=>p.provider)).size!==2||d.providers.some(p=>!providers.some(x=>x.id===p.provider)||!["unobserved","passed","failed","blocked","unsupported","executor_error","indeterminate"].includes(p.status)||p.latency_ms!==null&&(!Number.isFinite(p.latency_ms)||p.latency_ms<0||p.latency_ms>3600000)))throw Error("Invalid provider evidence");
 }
 return o.days;
}
async function cloudDays():Promise<Day[]>{
 const base="https://api.github.com/repos/leweex95/psyche/contents/";
 const ref="?ref=provider-reliability-results";
 const listing=await fetch(base+"cloud-provider-evidence"+ref);
 if(listing.status===404)return [];
 if(!listing.ok)throw Error("Cloud evidence unavailable");
 const files:unknown=await listing.json();
 if(!Array.isArray(files))throw Error("Invalid cloud evidence");
 const names=files.map((f:{name?:unknown})=>f.name).filter((n):n is string=>typeof n==="string"&&/^\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().reverse().slice(0,7);
 const days=await Promise.all(names.map(async name=>{
  const response=await fetch(base+"cloud-provider-evidence/"+name+ref);
  if(!response.ok)throw Error("Cloud evidence unavailable");
  const file=await response.json() as {content?:string};
  if(typeof file.content!=="string")throw Error("Invalid cloud evidence");
  const raw=JSON.parse(atob(file.content.replace(/\s/g,""))) as {source?:string;status?:string;day?:string;execution_id?:string;providers?:Day["providers"]};
  if(raw.status==="claimed")return null;
  if(raw.source!=="github_actions"||raw.day!==name.slice(0,10))throw Error("Invalid cloud evidence");
  return parseDays({schema_version:1,days:[{...raw,workflow_id:null}]})[0];
 }));
 return days.filter((d):d is Day=>d!==null);
}
export function ProviderReliabilityChart({client,workflowId,endpoint}:{client:DirectClient;workflowId:string|null;endpoint:string}){
 const [days,setDays]=useState<Day[]|null>(null),[error,setError]=useState(false);
 const [visible,setVisible]=useState<Set<string>>(new Set(providers.map(p=>p.id)));
 useEffect(()=>{
  let stopped=false;let timer:ReturnType<typeof setTimeout>;let cloud:Day[]=[];let lastCloud=0;
  async function load(){
   const local=await client.request("provider-daily").then(parseDays).catch(()=>null);
   if(Date.now()-lastCloud>1800000){try{cloud=await cloudDays();lastCloud=Date.now()}catch{lastCloud=Date.now()}}
   if(stopped)return;
   const merged=new Map<string,Day>();for(const day of local??[])merged.set(day.day,day);
   for(const day of cloud)merged.set(day.day,day);
   setDays([...merged.values()].sort((a,b)=>b.day.localeCompare(a.day)).slice(0,90));
   setError(local===null&&cloud.length===0);timer=setTimeout(load,15000);
  }
  void load();return()=>{stopped=true;clearTimeout(timer)};
 },[client]);
 const points:Record<string,string|number|null>[]=[...(days??[])].reverse().map(d=>({day:d.day,...Object.fromEntries(d.providers.map(p=>[p.provider,p.latency_ms]))}));
 return <section className="provider-chart" aria-label="Provider latency chart"><div className="trace-title"><div><h3>Daily provider reliability</h3><p className="muted small">Daily synthetic checks record outcomes, latency, usage and available cost estimates.</p></div></div>
  <div className="provider-legend">{providers.map(p=><button key={p.id} className="secondary" aria-pressed={visible.has(p.id)} onClick={()=>setVisible(old=>{const n=new Set(old);if(n.has(p.id))n.delete(p.id);else n.add(p.id);return n})}><i style={{background:p.color}}/>{p.label}</button>)}</div>
  {points.some(p=>providers.some(x=>p[x.id]!==null))?<div className="provider-chart-plot"><ResponsiveContainer width="100%" height="100%"><LineChart data={points} accessibilityLayer><CartesianGrid strokeDasharray="3 5" stroke="var(--border)"/><XAxis dataKey="day" stroke="var(--muted)" fontSize={11}/><YAxis stroke="var(--muted)" fontSize={11} unit=" ms"/><Tooltip contentStyle={{background:"#182638",border:"1px solid #46566b",borderRadius:8,color:"#eef5ff"}} formatter={(v,name)=>[typeof v==="number"?v.toFixed(1)+" ms":"Unavailable",providers.find(p=>p.id===name)?.label??String(name)]}/>{providers.filter(p=>visible.has(p.id)).map(p=><Line key={p.id} dataKey={p.id} stroke={p.color} strokeWidth={2} dot={{r:4}} connectNulls={false}/>)}</LineChart></ResponsiveContainer></div>:<p className="muted direct-empty">{error?"Daily provider evidence is unavailable.":"No measured daily checks yet."}</p>}
  {!!days?.length&&<div className="table-scroll"><table className="provider-results" aria-label="Daily provider checks"><thead><tr>{["Timestamp (UTC)","Provider","Outcome","Latency","Tokens in","Tokens out","Retries","Cost (USD)","Reason","Execution"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
   {days.slice(0,7).map(d=><tbody key={d.day}>{providers.map((p,index)=>{const r=d.providers.find(x=>x.provider===p.id)!;return <tr key={d.day+p.id} className={index===0?"provider-day-start":""}>
    {index===0&&<th scope="rowgroup" rowSpan={providers.length}>{timestamp(d)}</th>}<th scope="row">{p.label}</th>
    <td><span className={"control-outcome "+outcomeClass[r.status]}>{outcomeLabel[r.status]}</span></td>
    <td>{r.latency_ms==null?"—":r.latency_ms.toFixed(1)+" ms"}</td>
    <td>{r.input_tokens??"—"}{r.token_source==="estimated"&&r.input_tokens!=null&&<small>Estimated</small>}</td>
    <td>{r.output_tokens??"—"}{r.token_source==="estimated"&&r.output_tokens!=null&&<small>Estimated</small>}</td>
    <td>{r.retry_count??"—"}</td>
    <td>{r.actual_cost_usd!=null?"$"+r.actual_cost_usd.toFixed(6):r.estimated_cost_usd!=null?"$"+r.estimated_cost_usd.toFixed(6)+" est.":"—"}</td>
    <td>{r.failure_class?.replaceAll("_"," ")??"—"}</td>
    {index===0&&<td rowSpan={providers.length}>{d.source==="github_actions"?<a href={"https://github.com/leweex95/psyche/actions/runs/"+encodeURIComponent(d.execution_id)} target="_blank" rel="noreferrer">Actions #{d.execution_id} ↗</a>:workflowId&&d.workflow_id===workflowId?<a href={endpoint+"/workflow/"+encodeURIComponent(workflowId)+"/executions/"+encodeURIComponent(d.execution_id)} target="_blank" rel="noreferrer">#{d.execution_id} ↗</a>:"Unavailable"}</td>}
   </tr>})}</tbody>)}</table></div>}
 </section>;
}
