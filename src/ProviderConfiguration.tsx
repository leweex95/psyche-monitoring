import {useId,useState} from "react";
import type {VerificationScope} from "./direct";
import {validDeepSeekModel,type DeepSeekModel} from "./modelSelection";

export function ProviderConfiguration({scope,enabled,onChange}:{scope:VerificationScope;enabled:boolean;onChange:(model:DeepSeekModel|null,approved:boolean)=>void}){
 const listId=useId();
 const [model,setModel]=useState("deepseek-flash"),[approved,setApproved]=useState(false);
 const valid=validDeepSeekModel(model);
 return <fieldset><legend>DeepSeek API configuration</legend>
  <p><strong>Paid API request</strong></p>
  <label className="direct-label">DeepSeek model<input aria-label="DeepSeek model" list={listId} value={model} disabled={!enabled} onChange={e=>{const next=e.target.value;setModel(next);setApproved(false);onChange(validDeepSeekModel(next)?next:null,false)}}/></label>
  <datalist id={listId}><option value="deepseek-flash"/><option value="deepseek-v4-pro"/></datalist>
  {!valid&&<p className="direct-notice">Supported models are deepseek-flash and deepseek-v4-pro.</p>}
  <label className="approval"><input type="checkbox" disabled={!enabled||!valid} checked={approved} onChange={e=>{setApproved(e.target.checked);onChange(validDeepSeekModel(model)?model:null,e.target.checked)}}/>{scope==="reduced"?"I authorize one paid DeepSeek diagnostic call.":"I authorize the three paid DeepSeek benchmark probes."}</label>
 </fieldset>;
}
