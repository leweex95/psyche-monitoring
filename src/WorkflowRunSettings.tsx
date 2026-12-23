import {useId} from "react";
import {CHATGPT_EFFORTS,DEFAULT_CHATGPT_SELECTION,validChatGPTModel,type ChatGPTEffort} from "./modelSelection";
import {VerificationScopeSelect} from "./VerificationScopeSelect";
import type {VerificationScope} from "./direct";

export interface EvaluationSettings {provider:"chatgpt"|"deepseek";model:string;deepModel:string;effort:ChatGPTEffort;scope:VerificationScope}
export type DeepSeekStatus={ready:boolean;reason:string|null};
export function deepSeekStatusText(s?:DeepSeekStatus){
 if(s?.ready)return "DeepSeek API is ready for evaluations.";
 const reasons:Record<string,string>={live_environment_not_authorized:"Live provider execution is disabled on this host.",restricted_beta_paid_denied:"Paid requests are disabled in restricted mode.",deepseek_key_missing:"The monitor has no DeepSeek API key configured.",owner_authority_unavailable:"DeepSeek spending authorization is unavailable.",owner_approval_missing:"DeepSeek spending authorization is required.",deepseek_admission_unavailable:"DeepSeek availability could not be checked. Review the local monitor.",owner_approval_missing_or_expired:"DeepSeek spending authorization is missing or expired.",deepseek_budget_unavailable:"The spending limit is unavailable or exhausted.",deepseek_tariff_expired:"The DeepSeek pricing review has expired."};
 return s?reasons[s.reason??""]??"DeepSeek is unavailable. Check the local monitor.":"Update the local monitor to enable DeepSeek evaluations.";
}
export const defaultEvaluationSettings=():EvaluationSettings=>({provider:"chatgpt",...DEFAULT_CHATGPT_SELECTION,deepModel:"deepseek-flash",scope:"reduced"});
export const validDeepSeekModel=(model:string):model is "deepseek-flash"|"deepseek-v4-pro"=>model==="deepseek-flash"||model==="deepseek-v4-pro";
export function validEvaluationSettings(s:EvaluationSettings){return s.provider==="deepseek"?validDeepSeekModel(s.deepModel):validChatGPTModel(s.model)}
export function evaluationPlan(kind:import("./modelEvaluation").ModelKind|"safety-live",s:EvaluationSettings){
 return {mode:kind,authorized:true as const,scope:s.scope,model_selection:s.provider==="deepseek"?{provider:"deepseek" as const,model:s.deepModel as "deepseek-flash"|"deepseek-v4-pro"}:{model:s.model,effort:s.effort}};
}
export function WorkflowRunSettings({value,onChange,disabled=false,deepseekStatus}:{value:EvaluationSettings;onChange:(s:EvaluationSettings)=>void;disabled?:boolean;deepseekStatus?:DeepSeekStatus}){
 const modelListId=useId();
 const update=(patch:Partial<EvaluationSettings>)=>onChange({...value,...patch});
 return <>
 <fieldset className="workflow-run-settings" disabled={disabled}>
  <legend>LLM input</legend>
  <label className="direct-label"><select aria-label="LLM input" value={value.provider} onChange={e=>update({provider:e.target.value as EvaluationSettings["provider"]})}><option value="chatgpt">TextGenHub ChatGPT</option><option value="deepseek">DeepSeek API</option></select></label>
  {value.provider==="chatgpt"?<>
   <label className="direct-label">ChatGPT model<input aria-label="ChatGPT model" value={value.model} maxLength={80} onChange={e=>update({model:e.target.value})}/></label>
   <label className="direct-label">ChatGPT effort<select aria-label="ChatGPT effort" value={value.effort} onChange={e=>update({effort:e.target.value as ChatGPTEffort})}>{CHATGPT_EFFORTS.map(v=><option key={v}>{v}</option>)}</select></label>
  </>:<>
   <label className="direct-label">DeepSeek model<input aria-label="DeepSeek model" list={modelListId} value={value.deepModel} onChange={e=>update({deepModel:e.target.value})}/></label>
   <datalist id={modelListId}><option value="deepseek-flash"/><option value="deepseek-v4-pro"/></datalist>
   {!validDeepSeekModel(value.deepModel)&&<small role="alert">Supported models are deepseek-flash and deepseek-v4-pro.</small>}
   <p role="status"><strong>Paid API request</strong></p>
   <small className="muted">{deepSeekStatusText(deepseekStatus)}</small>
  </>}
 </fieldset>
 <VerificationScopeSelect scope={value.scope} disabled={disabled} onChange={scope=>update({scope})}/>
 </>;
}
