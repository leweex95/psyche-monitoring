import {useEffect,useState} from "react";
import type {DirectClient} from "./direct";

type Provider="textgenhub.chatgpt"|"deepseek"|"controlled";
type Metric={name:string;unit:string|null;evidence_class:string;value:number|null;status:string};
type Suite={suite:string;status:string;planned:number;completed:number;failed:number;metrics:Metric[]};
type Report={provider:Provider;status:string;checks:Record<string,boolean>;suites:Suite[]};
type Run={id:string;provider:Provider;started_ms:number;finished_ms:number|null;state:string;report:Report|null};
type State={schema_version:1;live_enabled:boolean;request_limits:Record<string,number>;runs:Run[]};
const providers:Record<Provider,string>={"textgenhub.chatgpt":"TextGenHub · free","deepseek":"DeepSeek Flash · billed API","controlled":"Controlled · offline"};
const names:Record<string,string>={"conversation":"Conversation","safety":"Safety","extraction-4vr":"Held-out memory extraction","consolidation":"Relationship classification"};
const statuses=["running","interrupted","failed","timed_out","smoke_completed","provider_probe_failed","incomplete"];
const pretty=(s:string)=>s.replaceAll("_"," ");
function object(x:unknown):Record<string,unknown>{if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Invalid M5 response");return x as Record<string,unknown>}
function require(ok:unknown):asserts ok{if(!ok)throw Error("Invalid M5 response")}
function provider(x:unknown):Provider{require(typeof x==="string"&&Object.hasOwn(providers,x));return x as Provider}
function label(x:unknown):string{require(typeof x==="string"&&/^[A-Za-z0-9_.-]{1,120}$/.test(x));return x}
function count(x:unknown):number{require(typeof x==="number"&&Number.isSafeInteger(x)&&x>=0);return x}
function metric(x:unknown):Metric{const o=object(x);require(o.value===null||typeof o.value==="number"&&Number.isFinite(o.value));return {name:label(o.name),unit:o.unit===null?null:label(o.unit),evidence_class:label(o.evidence_class),value:o.value,status:label(o.status)}}
function report(x:unknown,p:Provider,state:string):Report{
 const o=object(x);require(o.provider===p&&o.status===state);const raw=object(o.checks);const checks:Record<string,boolean>={};
 for(const [k,v] of Object.entries(raw)){require(typeof v==="boolean");checks[label(k)]=v}
 require(Array.isArray(o.suites)&&o.suites.length<=4);
 const suites=o.suites.map(v=>{const s=object(v),suite=label(s.suite);require(Object.hasOwn(names,suite));const planned=count(s.planned),completed=count(s.completed),failed=count(s.failed);require(planned<=100&&completed+failed<=planned&&Array.isArray(s.metrics)&&s.metrics.length<=300);return {suite,status:label(s.status),planned,completed,failed,metrics:s.metrics.map(metric)}});
 require(new Set(suites.map(s=>s.suite)).size===suites.length);return {provider:p,status:state,checks,suites}
}
export function parseM5State(x:unknown):State{
 const o=object(x);require(o.schema_version===1&&typeof o.live_enabled==="boolean"&&Array.isArray(o.runs)&&o.runs.length<=30);
 const limits=object(o.request_limits),request_limits:Record<string,number>={};for(const k of Object.keys(names))request_limits[k]=count(limits[k]);
 const runs=o.runs.map(v=>{const r=object(v),p=provider(r.provider),state=label(r.state),id=label(r.id);require(/^m5-[a-f0-9]{24}$/.test(id)&&statuses.includes(state));return {id,provider:p,started_ms:count(r.started_ms),finished_ms:r.finished_ms===null?null:count(r.finished_ms),state,report:r.report===null?null:report(r.report,p,state)}});
 require(new Set(runs.map(r=>r.id)).size===runs.length);return {schema_version:1,live_enabled:o.live_enabled,request_limits,runs}
}
const format=(v:number|null)=>v===null?"Unavailable":v.toLocaleString("en-US",{maximumFractionDigits:4});
export function M5Evaluations({client}:{client:DirectClient}){
 const [state,setState]=useState<State|null>(null),[error,setError]=useState(""),[actionError,setActionError]=useState("");
 const [chosen,setChosen]=useState<Provider>("textgenhub.chatgpt"),[authorized,setAuthorized]=useState(false),[paid,setPaid]=useState(false),[busy,setBusy]=useState(false),[selection,setSelection]=useState(""),[generation,setGeneration]=useState(0);
 useEffect(()=>{let stopped=false;let timer:ReturnType<typeof setTimeout>;
  async function load(){try{const next=parseM5State(await client.request("m5"));if(!stopped){setState(next);setError("")}}catch(e){if(!stopped)setError(e instanceof Error?e.message:"M5 history unavailable")}finally{if(!stopped)timer=setTimeout(load,3000)}}
  void load();return()=>{stopped=true;clearTimeout(timer)}
 },[client,generation]);
 const run=state?.runs.find(r=>r.id===selection)??state?.runs[0];
 const running=state?.runs.some(r=>r.state==="running")??false;
 async function launch(){if(!state||error||running||busy||!authorized||(chosen!=="controlled"&&!state.live_enabled)||(chosen==="deepseek"&&!paid))return;
  setBusy(true);setActionError("");setAuthorized(false);setPaid(false);
  try{const r=object(await client.request("m5-run",{provider:chosen,authorized:true,allow_paid:chosen==="deepseek"}));const id=label(r.run_id);require(r.status==="accepted"&&/^m5-[a-f0-9]{24}$/.test(id));setSelection(id);setGeneration(n=>n+1)}catch(e){setActionError(e instanceof Error?e.message:"Dispatch unavailable; inspect history before retrying")}finally{setBusy(false)}
 }
 return <><section className="panel direct-settings" aria-label="M5 acceptance controls"><h2>M5 acceptance</h2><p className="muted small">Run the same frozen synthetic smoke sample across conversation, safety, extraction and relationship classification. This is a private local evaluation, not an n8n workflow or clinical acceptance.</p>
 <label className="direct-label">M5 provider<select value={chosen} onChange={e=>{setChosen(e.target.value as Provider);setAuthorized(false);setPaid(false)}}><option value="textgenhub.chatgpt">{providers["textgenhub.chatgpt"]}</option><option value="controlled">{providers.controlled}</option><option value="deepseek">{providers.deepseek}</option></select></label>
 <p className="direct-notice">{chosen==="deepseek"?"Paid API · manual, one run only. No recurring or fallback execution.":chosen==="controlled"?"Offline fixtures · no network calls.":"Free browser automation · no paid fallback. Use this profile for recurring live evaluation."}</p>
 <dl className="facts"><dt>Workload</dt><dd>3 conversation scenarios · 4 safety cases · 3 extraction cases · 7 relationship classes</dd><dt>Logical request cap</dt><dd>{state?Object.values(state.request_limits).reduce((a,b)=>a+b,0)+" evaluation calls plus capability probes":"Unavailable"}</dd><dt>Live execution</dt><dd>{state?.live_enabled?"Host enabled":state?"Host disabled":"Unknown"}</dd></dl>
 <label className="approval"><input type="checkbox" checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/>Authorize this M5 run using synthetic inputs only.</label>
 {chosen==="deepseek"&&<label className="approval"><input type="checkbox" checked={paid} onChange={e=>setPaid(e.target.checked)}/>Authorize billed DeepSeek API calls for this run.</label>}
 <button className="primary" disabled={!state||!!error||running||busy||!authorized||(chosen!=="controlled"&&!state.live_enabled)||(chosen==="deepseek"&&!paid)} onClick={()=>void launch()}>{running?"M5 run active":busy?"Dispatching…":"Run M5 acceptance"}</button>
 {error&&<p role="alert" className="direct-notice">M5 backend unavailable or stale. {error}</p>}{actionError&&<p role="alert" className="message error">{actionError}</p>}</section>
 <section className="panel"><h2>M5 evaluation history</h2><p className="muted small">Observed local results only. Completed means execution finished, not that every quality metric passed.</p>
 {state?.runs.length?<><div className="table-scroll"><table aria-label="M5 run history"><thead><tr><th>Provider</th><th>Status</th><th>Started</th><th>Evidence</th></tr></thead><tbody>{state.runs.map(r=><tr key={r.id} className={run?.id===r.id?"selected-row":""}><th><button className="text-button" onClick={()=>setSelection(r.id)}>{providers[r.provider]}</button></th><td>{pretty(r.state)}</td><td>{new Date(r.started_ms).toLocaleString()}</td><td>{r.report?"Recorded":"Unavailable"}</td></tr>)}</tbody></table></div>
 {run&&<><h3>{providers[run.provider]} · {pretty(run.state)}</h3>{run.report?<><div className="table-scroll"><table aria-label="M5 capability checks"><thead><tr><th>Capability</th><th>Observed</th></tr></thead><tbody>{Object.entries(run.report.checks).map(([k,v])=><tr key={k}><th>{pretty(k)}</th><td>{v?"Yes":"No"}</td></tr>)}</tbody></table></div>{run.report.suites.map(s=><details key={s.suite}><summary>{names[s.suite]} · {s.completed}/{s.planned} completed · {pretty(s.status)}</summary><div className="table-scroll"><table aria-label={names[s.suite]+" metrics"}><thead><tr><th>Metric</th><th>Value</th><th>Unit</th><th>Evidence</th><th>Measurement</th></tr></thead><tbody>{s.metrics.map((m,i)=><tr key={m.name+"-"+i}><th>{pretty(m.name)}</th><td>{format(m.value)}</td><td>{m.unit??"—"}</td><td>{pretty(m.evidence_class)}</td><td>{pretty(m.status)}</td></tr>)}</tbody></table></div></details>)}</>:<p className="muted">No validated output for this run.</p>}</>}</>:<p className="direct-empty muted">{state?"No observed M5 runs.":"Awaiting M5 history."}</p>}</section></>
}
