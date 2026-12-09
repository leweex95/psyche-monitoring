// Validated local FinOps projections: unknown is never zero.
export type Coverage="complete"|"partial"|"unavailable";
export interface HttpAttempt {request_id:string;transport_state:"not_observed"|"admitted"|"headers_received";admitted_at_ms:number|null;http_status:number|null;headers_elapsed_ms:number|null;duration_ms:number|null}
export interface FinOpsEntry {attempt:HttpAttempt|null;pricing_method:"flat"|"cache_tiered"|null;index:number;provider:string;requested_model:string|null;served_model:string|null;probe:string;status:string;logical_calls:number|null;input_tokens:number|null;output_tokens:number|null;cached_input_tokens:number|null;uncached_input_tokens:number|null;reasoning_output_tokens:number|null;usage_source:string;retry_count:number|null;estimated_cost_usd:number|null;actual_cost_usd:null}
export interface FinOpsLedger {schema_version:1;currency:"USD";pricing_version:string|null;pricing_effective_at:string|null;estimated_cost_usd:number|null;actual_cost_usd:null;priced_attempts:number;unpriced_or_indeterminate_attempts:number;coverage:Coverage;entries:FinOpsEntry[]}
export interface FinOpsRun {data_kind:"live"|"offline_evaluation"|null;output_available:boolean;id:string;workflow_id:string;started_ms:number|null;stopped_ms:number|null;status:string;estimated_cost_usd:number|null;actual_cost_usd:null;priced_attempts:number|null;unpriced_or_indeterminate_attempts:number|null;coverage:Coverage;pricing_version:string|null}
export interface FinOpsHistory {schema_version:1;currency:"USD";connected:boolean;last_sync_ms:number|null;limited:boolean;runs:FinOpsRun[]}
const require=(ok:unknown)=>{if(!ok)throw Error("Invalid FinOps evidence")};
function object(v:unknown){require(v&&typeof v==="object"&&!Array.isArray(v));return v as Record<string,unknown>}
function array(v:unknown,max:number){require(Array.isArray(v)&&v.length<=max);return v as unknown[]}
function string(v:unknown,pattern:RegExp){require(typeof v==="string"&&pattern.test(v));return v as string}
function nullableString(v:unknown,pattern:RegExp){return v===null?null:string(v,pattern)}
function nonnegative(v:unknown,integer=false){require(typeof v==="number"&&Number.isFinite(v)&&v>=0&&(!integer||Number.isSafeInteger(v)));return v as number}
function nullable(v:unknown,integer=false){return v===null?null:nonnegative(v,integer)}
function bool(v:unknown){require(typeof v==="boolean");return v as boolean}
const hash=/^[a-f0-9]{64}$/,model=/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/,ident=/^[A-Za-z0-9_-]{1,96}$/;
function coverage(v:unknown):Coverage{require(["complete","partial","unavailable"].includes(v as string));return v as Coverage}
function expectedCoverage(priced:number,unknown:number):Coverage{return priced?unknown?"partial":"complete":"unavailable"}
function base(r:Record<string,unknown>){require(r.actual_cost_usd===null);return {estimated_cost_usd:nullable(r.estimated_cost_usd),actual_cost_usd:null,pricing_version:nullableString(r.pricing_version,hash),coverage:coverage(r.coverage)} as const}
function parseHttpAttempt(v:unknown):HttpAttempt|null{
 if(v===undefined||v===null)return null;
 const a=object(v),request_id=string(a.request_id,/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
 const transport_state=string(a.transport_state,/^(not_observed|admitted|headers_received)$/) as HttpAttempt["transport_state"];
 const admitted_at_ms=nullable(a.admitted_at_ms,true),http_status=nullable(a.http_status,true),headers_elapsed_ms=nullable(a.headers_elapsed_ms),duration_ms=nullable(a.duration_ms);
 require(Object.keys(a).length===6&&(transport_state==="not_observed"?admitted_at_ms===null:admitted_at_ms!==null&&admitted_at_ms>0));
 require(transport_state==="headers_received"?http_status!==null&&http_status>=100&&http_status<=599&&headers_elapsed_ms!==null:http_status===null&&headers_elapsed_ms===null);
 return {request_id,transport_state,admitted_at_ms,http_status,headers_elapsed_ms,duration_ms};
}
export function parseFinOpsLedger(v:unknown):FinOpsLedger{
 const o=object(v),b=base(o);require(o.schema_version===1&&o.currency==="USD");
 const effective=nullableString(o.pricing_effective_at,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);require((effective===null)===(b.pricing_version===null));
 const entries=array(o.entries,120).map(raw=>{const r=object(raw);require(r.actual_cost_usd===null);const index=nonnegative(r.index,true),calls=nullable(r.logical_calls,true),cost=nullable(r.estimated_cost_usd);require(index<120&&(calls===null||calls===1));const usage=string(r.usage_source,/^(reported|partial_reported|estimated|unknown)$/),retry=nullable(r.retry_count,true),input=nullable(r.input_tokens,true),output=nullable(r.output_tokens,true),requested=nullableString(r.requested_model,model),served=nullableString(r.served_model,model);
 const subsetKeys=["cached_input_tokens","uncached_input_tokens","reasoning_output_tokens"];const present=subsetKeys.filter(key=>Object.hasOwn(r,key));require(present.length===0||present.length===3);
 const cached=nullable(r.cached_input_tokens??null,true),uncached=nullable(r.uncached_input_tokens??null,true),reasoning=nullable(r.reasoning_output_tokens??null,true);
 require((cached===null||input!==null&&cached<=input)&&(uncached===null||input!==null&&uncached<=input)&&(reasoning===null||output!==null&&reasoning<=output));require(cached===null||uncached===null||cached+uncached===input);
 require(cost===null||(b.pricing_version!==null&&calls===1&&usage==="reported"&&retry===0&&input!==null&&output!==null&&requested!==null&&served!==null&&requested.toLowerCase()===served.toLowerCase()));
 const pricing_method=r.pricing_method===undefined?(cost===null?null:"flat"):r.pricing_method;require((cost===null?pricing_method===null:pricing_method==="flat"||pricing_method==="cache_tiered")&&(pricing_method!=="cache_tiered"||cached!==null&&uncached!==null));
 return {pricing_method,attempt:parseHttpAttempt(r.attempt),index,provider:string(r.provider,/^(deepseek|openai|vio|textgenhub\.chatgpt)$/),requested_model:requested,served_model:served,probe:string(r.probe,/^(generation|streaming|structured)$/),status:string(r.status,/^(passed|failed|unsupported|blocked|executor_error|indeterminate|missing)$/),logical_calls:calls,input_tokens:input,output_tokens:output,cached_input_tokens:cached,uncached_input_tokens:uncached,reasoning_output_tokens:reasoning,usage_source:usage,retry_count:retry,estimated_cost_usd:cost,actual_cost_usd:null} as FinOpsEntry});
 require(new Set(entries.map(e=>e.index)).size===entries.length);
 const ids=entries.flatMap(e=>e.attempt?[e.attempt.request_id]:[]);require(new Set(ids).size===ids.length);
 const priced=entries.filter(e=>e.estimated_cost_usd!==null),unknown=entries.length-priced.length;
 require(o.priced_attempts===priced.length&&o.unpriced_or_indeterminate_attempts===unknown&&b.coverage===expectedCoverage(priced.length,unknown));
 const sum=priced.reduce((a,e)=>a+(e.estimated_cost_usd??0),0);
 require(priced.length?b.estimated_cost_usd!==null&&Math.abs(b.estimated_cost_usd-sum)<=1e-9:b.estimated_cost_usd===null);
 return {...b,schema_version:1,currency:"USD",pricing_effective_at:effective,priced_attempts:priced.length,unpriced_or_indeterminate_attempts:unknown,entries};
}
export function parseFinOpsHistory(v:unknown):FinOpsHistory{
 const o=object(v);require(o.schema_version===1&&o.currency==="USD");const runs=array(o.runs,1000).map(raw=>{const r=object(raw),b=base(r);require(r.data_kind===null||r.data_kind==="live"||r.data_kind==="offline_evaluation");const output_available=bool(r.output_available);const data_kind=r.data_kind as FinOpsRun["data_kind"];require(output_available?data_kind!==null:data_kind===null);require(b.estimated_cost_usd===null||output_available&&data_kind==="live");const priced=nullable(r.priced_attempts,true),unknown=nullable(r.unpriced_or_indeterminate_attempts,true);
 require((priced===null)===(unknown===null));require(priced===null?b.coverage==="unavailable"&&b.estimated_cost_usd===null:b.coverage===expectedCoverage(priced,unknown!)&&(priced>0)===(b.estimated_cost_usd!==null));require(b.estimated_cost_usd===null||b.pricing_version!==null);
 return {...b,data_kind,output_available,id:string(r.id,/^[0-9]{1,20}$/),workflow_id:string(r.workflow_id,ident),status:string(r.status,/^(new|running|waiting|success|error|canceled|crashed|unknown)$/),started_ms:nullable(r.started_ms,true),stopped_ms:nullable(r.stopped_ms,true),priced_attempts:priced,unpriced_or_indeterminate_attempts:unknown};});
 require(new Set(runs.map(r=>r.id)).size===runs.length);
 return {schema_version:1,currency:"USD",connected:bool(o.connected),last_sync_ms:nullable(o.last_sync_ms,true),limited:bool(o.limited),runs};
}
export function summarizeCost(runs:FinOpsRun[]){
 const priced=runs.filter(r=>r.estimated_cost_usd!==null);
 return {estimated:priced.length?priced.reduce((a,r)=>a+r.estimated_cost_usd!,0):null,actual:null,complete:runs.filter(r=>r.coverage==="complete").length,partial:runs.filter(r=>r.coverage==="partial").length,unavailable:runs.filter(r=>r.coverage==="unavailable").length};
}
export function costByDay(runs:FinOpsRun[]){
 const groups=new Map<string,FinOpsRun[]>();for(const r of runs){if(r.started_ms===null||!Number.isFinite(new Date(r.started_ms).getTime()))continue;const day=new Date(r.started_ms).toISOString().slice(0,10);groups.set(day,[...(groups.get(day)??[]),r])}
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([day,rows])=>({day,...summarizeCost(rows)}));
}
