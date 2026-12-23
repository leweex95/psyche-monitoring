import {useId,useState} from "react";
import type {DirectClient,VerificationScope,LaunchPlan} from "./direct";
import {parseQuote,quoteReason,money} from "./budget";
import {validDeepSeekModel} from "./WorkflowRunSettings";
type DeepSeekModel="deepseek-flash"|"deepseek-v4-pro";

export function ProviderReservation({client,scope,enabled,onChange,onFinops}:{client:DirectClient;scope:VerificationScope;enabled:boolean;onChange:(model:DeepSeekModel|null,approved:boolean)=>void;onFinops?:()=>void}){
 const listId=useId();
 const [model,setModel]=useState("deepseek-flash"),[quote,setQuote]=useState<ReturnType<typeof parseQuote>|null>(null);
 const [approved,setApproved]=useState(false),[checking,setChecking]=useState(false),[error,setError]=useState("");
 const valid=validDeepSeekModel(model);
 const plan:LaunchPlan|null=valid?{mode:scope==="reduced"?"deepseek-pilot":"deepseek-full",authorized:true,model}:null;
 async function check(){
  if(!plan)return;
  setChecking(true);setQuote(null);setApproved(false);setError("");onChange(validDeepSeekModel(model)?model:null,false);
  try{const q=parseQuote(await client.request("budget-quote",plan));setQuote(q)}
  catch(e){setError(e instanceof Error?e.message:"Reservation unavailable")}
  finally{setChecking(false)}
 }
 return <fieldset><legend>DeepSeek API configuration</legend>
  <p><strong>Paid API request</strong></p>
  <label className="direct-label">DeepSeek model<input aria-label="DeepSeek model" list={listId} value={model} disabled={checking} onChange={e=>{const next=e.target.value;setModel(next);setQuote(null);setApproved(false);setError("");onChange(validDeepSeekModel(next)?next:null,false)}}/></label>
  <datalist id={listId}><option value="deepseek-flash"/><option value="deepseek-v4-pro"/></datalist>
  {!valid&&<p className="direct-notice">Supported models are deepseek-flash and deepseek-v4-pro.</p>}
  <button className="secondary" disabled={!enabled||!valid||checking} onClick={()=>void check()}>{checking?"Checking…":"Check monetary reservation"}</button>
  {error&&<p role="alert" className="direct-notice">{error}</p>}
  {quote&&<p role="status" className="direct-notice">{quote.allowed?"Conservative reservation · "+money(quote.reservation_usd):quoteReason(quote.reason)}</p>}
  {quote&&!quote.allowed&&onFinops&&<button className="text-button" onClick={onFinops}>Open FinOps</button>}
  <label className="approval"><input type="checkbox" disabled={!enabled||!quote?.allowed||checking} checked={approved} onChange={e=>{setApproved(e.target.checked);onChange(validDeepSeekModel(model)?model:null,e.target.checked)}}/>{scope==="reduced"?"I authorize one paid DeepSeek diagnostic call.":"I authorize the three paid DeepSeek benchmark probes."}</label>
 </fieldset>;
}
